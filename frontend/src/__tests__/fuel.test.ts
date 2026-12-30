import { describe, expect, it } from 'vitest'
import { toFuelEntry, toFuelPayload } from '@/services/adapters'
import { consumption, consumptionUnit, fleetConsumption, formatConsumption, validateFuel } from '@/utils/fuel'
import type { FuelEntry, FuelInput, Mission, Vehicle } from '@/types'

const reading = (km: number, engineHours: number) => ({ km, engineHours, fuelLevel: 50, time: '' })
const mission = (id: string, km: number, hours: number, vehicleId = 'v1'): Mission => ({
  id, code: id, site: 'A', vehicleId, driverId: 'd1', startDate: '', endDate: '', budget: 0,
  status: 'cloturee', timeline: [], departure: reading(1000, 100), arrival: reading(1000 + km, 100 + hours),
})
const fill = (missionId: string, liters: number): FuelEntry => ({
  id: missionId + liters, vehicleId: 'v1', missionId, liters, amount: 1, date: '2026-12-01',
})
const input: FuelInput = { missionId: 'm1', liters: '40,5', amount: '30000', station: ' Total ', km: '', date: '2026-12-01' }

describe('consommation réelle', () => {
  it('se mesure aux 100 km sur route, à l’heure moteur sur chantier', () => {
    expect(consumptionUnit('Camion')).toBe('L/100 km')
    expect(consumptionUnit('Véhicule léger')).toBe('L/100 km')
    expect(consumptionUnit('Pelle')).toBe('L/h')
    expect(consumption([mission('m1', 200, 10)], [fill('m1', 60)], 'L/100 km')).toBe(30)
    expect(consumption([mission('m1', 200, 10)], [fill('m1', 60)], 'L/h')).toBe(6)
  })
  it('ignore une mission sans plein ou pas encore rentrée', () => {
    const running = { ...mission('m3', 500, 50), arrival: undefined }
    expect(consumption([mission('m1', 200, 10), mission('m2', 800, 40), running], [fill('m1', 60), fill('m3', 99)], 'L/100 km')).toBe(30)
    expect(consumption([mission('m2', 800, 40)], [], 'L/h')).toBeNull()
    expect(consumption([mission('m1', 0, 0)], [fill('m1', 60)], 'L/h')).toBeNull()
  })
  it('sépare les engins et les véhicules de la flotte', () => {
    const vehicles = [{ id: 'v1', type: 'Pelle' }, { id: 'v2', type: 'Camion' }] as Vehicle[]
    const all = [mission('m1', 10, 10, 'v1'), mission('m2', 100, 5, 'v2')]
    const fuel = [fill('m1', 120), fill('m2', 35)]
    expect(fleetConsumption(all, vehicles, fuel, 'L/h')).toBe(12)
    expect(fleetConsumption(all, vehicles, fuel, 'L/100 km')).toBe(35)
  })
  it('s’affiche avec son unité', () => {
    expect(formatConsumption(12.34, 'L/h')).toBe('12,3 L/h')
    expect(formatConsumption(null, 'L/h')).toBe('—')
  })
})

describe('saisie d’un plein', () => {
  it('accepte la virgule et envoie date et compteur', () => {
    expect(validateFuel(input, '2026-12-02')).toBeNull()
    expect(toFuelPayload(input)).toEqual({ quantity: 40.5, cost: 30000, station: 'Total', date: '2026-12-01', km: null })
    expect(toFuelPayload({ ...input, km: '1200' }).km).toBe(1200)
  })
  it('refuse une saisie incomplète ou impossible', () => {
    expect(validateFuel({ ...input, missionId: '' }, '2026-12-02')).toMatch(/mission/)
    expect(validateFuel({ ...input, liters: '0' }, '2026-12-02')).toMatch(/volume/)
    expect(validateFuel({ ...input, amount: '12.5' }, '2026-12-02')).toMatch(/montant/)
    expect(validateFuel({ ...input, station: ' ' }, '2026-12-02')).toMatch(/station/)
    expect(validateFuel({ ...input, date: '2026-12-03' }, '2026-12-02')).toMatch(/futur/)
    expect(validateFuel({ ...input, km: '12a' }, '2026-12-02')).toMatch(/compteur/)
  })
  it('range le plein à sa date, pas à celle de la saisie', () => {
    const e = toFuelEntry({ id: 'f', date: '2026-11-30', km: 900, createdAt: '2026-12-02T08:00:00' })
    expect(e.date).toBe('2026-11-30')
    expect(e.km).toBe(900)
  })
})
