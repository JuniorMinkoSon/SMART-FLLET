import { FormEvent, useMemo, useState } from 'react'
import { useCanManage } from '@/hooks/useCanManage'
import { useFleetStore } from '@/store/fleetStore'
import { useMissionWorkflow } from '@/hooks/useMissionWorkflow'
import {
  Blank,
  Cell,
  Drawer,
  Identity,
  ListTable,
  Panel,
  Row,
  SearchField,
  Tile,
  TileGrid,
  Toolbar,
} from '@/components/ui'
import { formatDate, formatFCFA, formatNumber } from '@/utils/format'
import { monthKey, monthLabel, todayIso } from '@/utils/expenses'
import { AlertTriangle, Coins, Fuel, Gauge, Plus, Truck } from 'lucide-react'

const COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'vehicle', label: 'Engin' },
  { key: 'mission', label: 'Mission' },
  { key: 'station', label: 'Station' },
  { key: 'km', label: 'Compteur', numeric: true },
  { key: 'liters', label: 'Volume', numeric: true },
  { key: 'amount', label: 'Montant', numeric: true },
]

/** Engins de chantier : leur consommation se mesure à l'heure moteur. */
const MACHINE_TYPES = ['Pelle', 'Bulldozer', 'Grue', 'Compacteur', 'Niveleuse']

export function Carburant() {
  const canAct = useCanManage()
  const { fuelEntries, vehicles, missions } = useFleetStore()
  const { recordFuel } = useMissionWorkflow()
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState({ vehicleId: '', liters: '', amount: '', station: '', km: '' })

  // Le mois en cours seulement : les tuiles disaient « ce mois » mais
  // additionnaient tous les pleins depuis l'origine.
  const month = monthKey(todayIso())
  const monthEntries = fuelEntries.filter((f) => f.date && monthKey(f.date) === month)
  const totalLiters = monthEntries.reduce((s, f) => s + f.liters, 0)
  const totalAmount = monthEntries.reduce((s, f) => s + f.amount, 0)

  const consumptionPerHour = (types: string[]) => {
    let liters = 0
    let hours = 0
    missions.forEach((m) => {
      const v = vehicles.find((x) => x.id === m.vehicleId)
      if (!v || !types.includes(v.type) || !m.departure || !m.arrival) return
      liters += fuelEntries.filter((f) => f.missionId === m.id).reduce((s, f) => s + f.liters, 0)
      hours += m.arrival.engineHours - m.departure.engineHours
    })
    return hours > 0 && liters > 0 ? `${(liters / hours).toFixed(1)} L/h` : '—'
  }

  const consumptionPer100km = (types: string[]) => {
    let liters = 0
    let km = 0
    missions.forEach((m) => {
      const v = vehicles.find((x) => x.id === m.vehicleId)
      if (!v || !types.includes(v.type) || !m.departure || !m.arrival) return
      liters += fuelEntries.filter((f) => f.missionId === m.id).reduce((s, f) => s + f.liters, 0)
      km += m.arrival.km - m.departure.km
    })
    return km > 0 && liters > 0 ? `${((liters / km) * 100).toFixed(0)} L/100 km` : '—'
  }

  const filtered = useMemo(() => {
    if (!search) return fuelEntries
    const q = search.toLowerCase()
    return fuelEntries.filter((f) => {
      const v = vehicles.find((x) => x.id === f.vehicleId)
      const m = missions.find((x) => x.id === f.missionId)
      return `${v?.code ?? ''} ${m?.code ?? ''} ${f.station ?? ''}`.toLowerCase().includes(q)
    })
  }, [fuelEntries, vehicles, missions, search])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    try {
      setError('')
      const activeMission = missions.find(
        (m) => m.vehicleId === form.vehicleId && m.status !== 'cloturee'
      )
      recordFuel({
        vehicleId: form.vehicleId,
        missionId: activeMission?.id,
        liters: Number(form.liters),
        amount: Number(form.amount),
        station: form.station || undefined,
        km: form.km ? Number(form.km) : undefined,
        date: new Date().toISOString().slice(0, 10),
      })
      setAddOpen(false)
      setForm({ vehicleId: '', liters: '', amount: '', station: '', km: '' })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Carburant</h1>
          <div className="page-head-sub">Suivi des ravitaillements — chiffres de {monthLabel(month)}</div>
        </div>
        {canAct && (
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
              <Plus size={16} />
              Ravitaillement
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="notice is-danger" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      <TileGrid>
        <Tile Icon={Fuel} value={`${formatNumber(totalLiters)} L`} label="Volume ce mois" />
        <Tile Icon={Coins} tone="warning" value={formatFCFA(totalAmount)} label="Coût ce mois" />
        <Tile
          Icon={Gauge}
          tone="info"
          value={consumptionPerHour(MACHINE_TYPES)}
          label="Consommation engins"
          hint="Mesurée à l'heure moteur"
        />
        <Tile
          Icon={Truck}
          tone="info"
          value={consumptionPer100km(['Camion'])}
          label="Consommation camions"
          hint="Mesurée aux 100 km"
        />
      </TileGrid>

      <Toolbar>
        <SearchField
          value={search}
          onChange={setSearch}
          label="Rechercher un ravitaillement"
          placeholder="Engin, mission ou station…"
        />
      </Toolbar>

      <Panel
        flush
        footer={
          filtered.length > 0 ? (
            <span>
              {filtered.length} ravitaillement{filtered.length > 1 ? 's' : ''}
              {filtered.length !== fuelEntries.length && ` sur ${fuelEntries.length}`}
            </span>
          ) : undefined
        }
      >
        {filtered.length === 0 ? (
          <Blank
            Icon={Fuel}
            title={
              fuelEntries.length === 0 ? 'Aucun ravitaillement' : 'Aucun résultat'
            }
            text={
              fuelEntries.length === 0
                ? 'Enregistrez un ravitaillement pour suivre la consommation.'
                : 'Aucun ravitaillement ne correspond à cette recherche.'
            }
            action={
              fuelEntries.length === 0 ? (
                canAct ? (
                  <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
                    <Plus size={16} />
                    Ravitaillement
                  </button>
                ) : undefined
              ) : (
                <button className="btn btn-secondary" onClick={() => setSearch('')}>
                  Effacer la recherche
                </button>
              )
            }
          />
        ) : (
          <ListTable columns={COLUMNS}>
            {filtered.map((f) => {
              const v = vehicles.find((x) => x.id === f.vehicleId)
              const m = missions.find((x) => x.id === f.missionId)
              return (
                <Row key={f.id}>
                  <Cell label="Date">
                    <Identity title={formatDate(f.date)} meta={f.station ?? undefined} />
                  </Cell>
                  <Cell label="Engin" primary>{v?.code ?? '—'}</Cell>
                  <Cell label="Mission">{m ? m.code : '—'}</Cell>
                  <Cell label="Station">{f.station ?? '—'}</Cell>
                  <Cell label="Compteur" numeric>
                    {f.km ? `${formatNumber(f.km)} km` : '—'}
                  </Cell>
                  <Cell label="Volume" numeric>{formatNumber(f.liters)} L</Cell>
                  <Cell label="Montant" numeric primary>{formatFCFA(f.amount)}</Cell>
                </Row>
              )
            })}
          </ListTable>
        )}
      </Panel>

      <Drawer open={addOpen} title="Nouveau ravitaillement" onClose={() => setAddOpen(false)}>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="fuel-vehicle">Engin</label>
            <select
              id="fuel-vehicle"
              value={form.vehicleId}
              onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
              required
            >
              <option value="">Sélectionner…</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.code} — {v.type}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="fuel-liters">Volume (litres)</label>
            <input
              id="fuel-liters"
              type="number"
              min="0"
              value={form.liters}
              onChange={(e) => setForm({ ...form, liters: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="fuel-amount">Montant (FCFA)</label>
            <input
              id="fuel-amount"
              type="number"
              min="0"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="fuel-station">Station</label>
            <input
              id="fuel-station"
              value={form.station}
              onChange={(e) => setForm({ ...form, station: e.target.value })}
              placeholder="Total Marcory"
            />
          </div>
          <div className="field">
            <label htmlFor="fuel-km">Kilométrage au ravitaillement</label>
            <input
              id="fuel-km"
              type="number"
              min="0"
              value={form.km}
              onChange={(e) => setForm({ ...form, km: e.target.value })}
            />
          </div>
          <p className="muted small">
            Le ravitaillement sera rattaché automatiquement à la mission active de l'engin.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  )
}
