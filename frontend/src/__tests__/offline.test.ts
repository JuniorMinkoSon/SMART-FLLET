import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/store/authStore'
import { useFleetStore } from '@/store/fleetStore'
import { useOfflineStore } from '@/store/offlineStore'
import { closureReport } from '@/utils/closureReport'
import { withPending } from '@/utils/offline'
import type { Mission, ReadingInput, Vehicle } from '@/types'

const ok = { pneus: true, freins: true, eclairage: true, carrosserie: true }
const reading: ReadingInput = { km: 1000, engineHours: 50, fuelLevel: 80, checklist: ok }
const vehicle = { id: 'v', code: 'P-1', type: 'Pelle', km: 900, engineHours: 40, fuelLevel: 90 } as Vehicle
const mission: Mission = {
  id: 'm', code: 'MS-1', site: 'Nord', vehicleId: 'v', driverId: 'd', startDate: '2026-12-01T00:00:00',
  endDate: '2026-12-02T00:00:00', budget: 0, status: 'affectee', timeline: [],
}
const fuel = { missionId: 'm', liters: '40', amount: '30000', station: 'Total', km: '', date: '2026-12-01' }

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
type Call = (url: string, options?: RequestInit) => Promise<Response>
const posts = (f: { mock: { calls: Parameters<Call>[] } }) =>
  f.mock.calls.filter(([, o]) => o?.method === 'POST').map(([u]) => u)
const offline = () => vi.fn<Parameters<Call>, Promise<Response>>(() => Promise.reject(new TypeError('Failed to fetch')))

describe('Saisie sans connexion', () => {
  beforeEach(() => {
    localStorage.clear()
    useAuthStore.setState({ user: null })
    useAuthStore.setState({ user: { id: 'u', name: 'Op', email: 'o@x', role: 'conducteur' } as never })
    useOfflineStore.setState({ queue: [], sending: false })
    useFleetStore.setState({ missions: [mission], vehicles: [vehicle] })
  })

  it('garde départ puis retour, et les envoie dans l’ordre', async () => {
    localStorage.setItem('smartfleet.offline.data.u', JSON.stringify({ missions: [mission], vehicles: [vehicle], drivers: [], fuelEntries: [], expenses: [] }))
    vi.stubGlobal('fetch', offline())
    await useFleetStore.getState().recordDeparture('m', reading)
    expect(useFleetStore.getState().missions[0].status).toBe('en_cours')
    await useFleetStore.getState().recordReturn('m', { ...reading, km: 1100 })
    expect(useFleetStore.getState().missions[0].status).toBe('controle')
    expect(useFleetStore.getState().vehicles[0].km).toBe(1100)

    const online = vi.fn<Parameters<Call>, Promise<Response>>(() => Promise.resolve(json(200, [])))
    vi.stubGlobal('fetch', online)
    await useFleetStore.getState().sync()
    expect(posts(online)).toEqual(['/api/missions/m/start', '/api/missions/m/return'])
    expect(useOfflineStore.getState().queue).toEqual([])
    await useFleetStore.getState().sync()
    expect(posts(online)).toHaveLength(2)
  })

  it('ne laisse pas partir un engin sans freins', async () => {
    vi.stubGlobal('fetch', offline())
    const noBrakes = { ...reading, checklist: { ...ok, freins: false } }
    await expect(useFleetStore.getState().recordDeparture('m', noBrakes)).rejects.toThrow(/ne partez pas/)
    expect(useOfflineStore.getState().queue).toEqual([])
  })

  it('ne garde pas deux fois la même saisie', async () => {
    vi.stubGlobal('fetch', offline())
    await useFleetStore.getState().addFuelEntry(fuel)
    await expect(useFleetStore.getState().addFuelEntry(fuel)).rejects.toThrow(/attend déjà/)
    expect(useOfflineStore.getState().queue).toHaveLength(1)
  })

  it('montre un refus, et confirme un doublon si l’opérateur le décide', async () => {
    vi.stubGlobal('fetch', offline())
    await useFleetStore.getState().addFuelEntry(fuel)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(409, { code: 'POSSIBLE_DUPLICATE', message: 'Déjà saisi' }))))
    await useFleetStore.getState().sync()
    const [entry] = useOfflineStore.getState().queue
    expect(entry).toMatchObject({ error: 'Déjà saisi', duplicate: true })
    useOfflineStore.getState().retry(entry.id)
    expect(useOfflineStore.getState().queue[0].body).toMatchObject({ confirmDuplicate: true })
    expect(useOfflineStore.getState().queue[0].error).toBeUndefined()
  })

  it('oublie un départ déjà reçu dont la réponse s’était perdue', async () => {
    vi.stubGlobal('fetch', offline())
    await useFleetStore.getState().recordDeparture('m', reading)
    vi.stubGlobal('fetch', vi.fn((url: string, o?: RequestInit) =>
      Promise.resolve(
        o?.method === 'POST'
          ? json(409, { code: 'INVALID_STATE', message: 'Déjà partie' })
          : json(200, url.endsWith('/missions/me')
            ? [{ id: 'm', code: 'MS-1', site: 'Nord', status: 'EN_COURS', startDate: '2026-12-01T00:00:00', endDate: '2026-12-02T00:00:00', departureKm: 1000, departureEngineHours: 50, departureFuel: 80, vehicle: { id: 'v' }, driver: { id: 'd' }, vehicleId: 'v', driverId: 'd' }]
            : []),
      )))
    await useFleetStore.getState().sync()
    expect(useOfflineStore.getState().queue).toEqual([])
  })

  it('rend la file de chacun à son propriétaire, et le bureau reste connecté', async () => {
    vi.stubGlobal('fetch', offline())
    await useFleetStore.getState().addFuelEntry(fuel)
    useAuthStore.setState({ user: { id: 'g', role: 'gestionnaire' } as never })
    expect(useOfflineStore.getState().queue).toEqual([])
    await expect(useFleetStore.getState().addFuelEntry(fuel)).rejects.toThrow(/injoignable/)
    useAuthStore.setState({ user: { id: 'u', role: 'conducteur' } as never })
    expect(useOfflineStore.getState().queue).toHaveLength(1)
  })

  it('ignore une saisie refusée dans l’affichage de la mission', () => {
    const entry = { id: '1', label: 'x', path: '', body: {}, at: '2026-12-01T08:00:00Z', error: 'non', reading: { kind: 'depart' as const, missionId: 'm', values: reading } }
    expect(withPending({ missions: [mission], vehicles: [vehicle] }, [entry]).missions[0].status).toBe('affectee')
  })
})

describe('Rapport de clôture', () => {
  const cost = { fuel: 30000, expenses: 2000, total: 32000 }
  it('n’existe qu’après le retour, avec les écarts et le coût', () => {
    expect(closureReport({ mission, vehicle, cost, consumption: null })).toBeNull()
    const back = {
      ...mission, status: 'controle' as const,
      departure: { ...reading, time: '2026-12-01T08:00:00' },
      arrival: { ...reading, km: 1137, engineHours: 57, fuelLevel: 29, checklist: { ...ok, pneus: false }, time: '2026-12-02T17:00:00' },
    }
    const { table, subtitle } = closureReport({ mission: back, vehicle, cost, consumption: null })!
    const row = (name: string) => table.rows.find((r) => r[0] === name)
    expect(row('Kilométrage')?.[3]).toBe('137 km')
    expect(row('Heures moteur')?.[3]).toBe('7 h')
    expect(row('Carburant')?.[3]).toBe('51 %')
    expect(row('Pneus')?.slice(1, 3)).toEqual(['Bon', 'Défaut'])
    expect(subtitle).toContain('À valider')
  })
})
