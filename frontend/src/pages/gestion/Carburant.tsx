import { useMemo, useState } from 'react'
import { useCanManage } from '@/hooks/useCanManage'
import { useFleetStore } from '@/store/fleetStore'
import { FuelForm } from '@/components/fleet/FuelForm'
import {
  Blank,
  Cell,
  Drawer,
  Identity,
  ListTable,
  Modal,
  Panel,
  Row,
  SearchField,
  Tile,
  TileGrid,
  Toolbar,
} from '@/components/ui'
import { formatDate, formatFCFA, formatNumber } from '@/utils/format'
import { monthKey, monthLabel, todayIso } from '@/utils/expenses'
import { consumption, consumptionUnit, fleetConsumption, formatConsumption } from '@/utils/fuel'
import type { FuelEntry, FuelInput } from '@/types'
import { Coins, Fuel, Gauge, Plus, Trash2, Truck } from 'lucide-react'

const COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'vehicle', label: 'Engin' },
  { key: 'mission', label: 'Mission' },
  { key: 'station', label: 'Station' },
  { key: 'km', label: 'Compteur', numeric: true },
  { key: 'liters', label: 'Volume', numeric: true },
  { key: 'amount', label: 'Montant', numeric: true },
]

export function Carburant() {
  const canAct = useCanManage()
  const { fuelEntries, vehicles, missions, addFuelEntry, deleteFuelEntry } = useFleetStore()
  const [notice, setNotice] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<FuelEntry | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  // Le mois en cours seulement : les tuiles disaient « ce mois » mais
  // additionnaient tous les pleins depuis l'origine.
  const month = monthKey(todayIso())
  const monthEntries = fuelEntries.filter((f) => f.date && monthKey(f.date) === month)
  const totalLiters = monthEntries.reduce((s, f) => s + f.liters, 0)
  const totalAmount = monthEntries.reduce((s, f) => s + f.amount, 0)

  // Consommation réelle de chaque engin, dans son unité (CDC §5.5).
  const byVehicle = useMemo(
    () =>
      vehicles
        .map((v) => {
          const unit = consumptionUnit(v.type)
          return { v, unit, value: consumption(missions.filter((m) => m.vehicleId === v.id), fuelEntries, unit) }
        })
        .filter((r) => r.value !== null)
        .sort((a, b) => a.v.code.localeCompare(b.v.code)),
    [vehicles, missions, fuelEntries],
  )

  const filtered = useMemo(() => {
    if (!search) return fuelEntries
    const q = search.toLowerCase()
    return fuelEntries.filter((f) => {
      const v = vehicles.find((x) => x.id === f.vehicleId)
      const m = missions.find((x) => x.id === f.missionId)
      return `${v?.code ?? ''} ${m?.code ?? ''} ${f.station ?? ''}`.toLowerCase().includes(q)
    })
  }, [fuelEntries, vehicles, missions, search])

  const record = async (input: FuelInput) => {
    await addFuelEntry(input)
    setAddOpen(false)
    setNotice(`Plein de ${input.liters} L enregistré.`)
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteFuelEntry(toDelete.id)
      setToDelete(null)
      setNotice('Ravitaillement supprimé.')
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Suppression impossible.')
    } finally {
      setDeleting(false)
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

      {notice && (
        <div className="form-feedback is-success" role="status" style={{ marginBottom: 16 }}>
          <span>{notice}</span>
        </div>
      )}

      <TileGrid>
        <Tile Icon={Fuel} value={`${formatNumber(totalLiters)} L`} label="Volume ce mois" />
        <Tile Icon={Coins} tone="warning" value={formatFCFA(totalAmount)} label="Coût ce mois" />
        <Tile
          Icon={Gauge}
          tone="info"
          value={formatConsumption(fleetConsumption(missions, vehicles, fuelEntries, 'L/h'), 'L/h')}
          label="Consommation engins"
          hint="Mesurée à l'heure moteur"
        />
        <Tile
          Icon={Truck}
          tone="info"
          value={formatConsumption(fleetConsumption(missions, vehicles, fuelEntries, 'L/100 km'), 'L/100 km')}
          label="Consommation véhicules"
          hint="Mesurée aux 100 km"
        />
      </TileGrid>

      {byVehicle.length > 0 && (
        <div style={{ marginBottom: 'var(--sp-5)' }}>
          <Panel title="Consommation réelle par engin">
            {byVehicle.map(({ v, unit, value }) => (
              <div className="stat-row" key={v.id}>
                <span>
                  <strong>{v.code}</strong> <span className="muted">{v.type}</span>
                </span>
                <strong>{formatConsumption(value, unit)}</strong>
              </div>
            ))}
          </Panel>
        </div>
      )}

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
          <ListTable columns={canAct ? [...COLUMNS, { key: 'actions', label: '' }] : COLUMNS}>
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
                  {canAct && (
                    <Cell label="Actions">
                      <button
                        className="btn btn-ghost btn-sm"
                        aria-label={`Supprimer le plein du ${formatDate(f.date)}`}
                        onClick={() => {
                          setDeleteError(null)
                          setToDelete(f)
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </Cell>
                  )}
                </Row>
              )
            })}
          </ListTable>
        )}
      </Panel>

      <Drawer open={addOpen} title="Nouveau ravitaillement" onClose={() => setAddOpen(false)}>
        <FuelForm missions={missions} vehicles={vehicles} onSubmit={record} onCancel={() => setAddOpen(false)} />
      </Drawer>

      <Modal
        open={Boolean(toDelete)}
        title="Supprimer ce ravitaillement ?"
        onClose={() => setToDelete(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setToDelete(null)} disabled={deleting}>
              Annuler
            </button>
            <button className="btn btn-danger" onClick={confirmDelete} disabled={deleting}>
              {deleting ? 'Suppression…' : 'Supprimer'}
            </button>
          </>
        }
      >
        {toDelete && (
          <p>
            {formatNumber(toDelete.liters)} L — <strong>{formatFCFA(toDelete.amount)}</strong>, le{' '}
            {formatDate(toDelete.date)}. La suppression est inscrite au journal.
          </p>
        )}
        {deleteError && (
          <div className="form-feedback is-error" role="alert">
            <span>{deleteError}</span>
          </div>
        )}
      </Modal>
    </div>
  )
}
