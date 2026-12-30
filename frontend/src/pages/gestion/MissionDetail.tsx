import { Link, useParams } from 'react-router-dom'
import { useFleetStore } from '@/store/fleetStore'
import { MissionBadge } from '@/components/ui'
import { formatAmount, formatDate, formatNumber, formatPeriod } from '@/utils/format'
import { MissionActions } from '@/components/fleet/MissionActions'
import { useCanManage } from '@/hooks/useCanManage'
import { missionCost } from '@/utils/expenses'
import { consumption, consumptionUnit, formatConsumption } from '@/utils/fuel'
import { EXPENSE_CATEGORY_LABELS } from '@/types'
import { closureReport } from '@/utils/closureReport'
import { openPrintable } from '@/utils/print'
import { AlertTriangle, Ban, CheckCircle2, Circle, CircleDot, Printer } from 'lucide-react'

const FLOW_STEPS = [
  'Mission créée',
  'Engin affecté',
  'Départ enregistré',
  'Exploitation',
  'Retour',
  'Contrôle',
  'Clôture',
]

export function MissionDetail() {
  const { id } = useParams()
  const canAct = useCanManage()
  const { missions, vehicles, drivers, expenses, fuelEntries } = useFleetStore()
  const mission = missions.find((m) => m.id === id)

  if (!mission) {
    return (
      <div className="page">
        <p>Mission introuvable.</p>
        <Link to="/missions" className="link-btn">
          ← Retour aux missions
        </Link>
      </div>
    )
  }

  const vehicle = vehicles.find((v) => v.id === mission.vehicleId)
  const driver = drivers.find((d) => d.id === mission.driverId)

  const cancelled = mission.status === 'annulee'
  const immobilized =
    mission.status === 'affectee' && (vehicle?.status === 'maintenance' || vehicle?.status === 'hors_service')
  const progress: Record<string, number> = {
    annulee: 2,
    affectee: 2,
    en_cours: 4,
    controle: 6,
    cloturee: 7,
  }
  const done = progress[mission.status]

  const dep = mission.departure
  const arr = mission.arrival
  // Coût réel : pleins et dépenses de la mission. Seules les dépenses étaient
  // comptées, et le carburant, premier poste d'un chantier, manquait.
  const cost = missionCost(mission.id, mission.budget, expenses, fuelEntries)
  const unit = consumptionUnit(vehicle?.type ?? '')
  const consumed = consumption([mission], fuelEntries, unit)
  const missionExpenses = expenses.filter((e) => e.missionId === mission.id)
  const report = closureReport({
    mission, vehicle, driver, cost,
    consumption: consumed === null ? null : formatConsumption(consumed, unit),
  })
  // Une fois la mission rentrée, l'engin repart ailleurs : seul le relevé de
  // retour vaut. Avant le départ, il n'y a rien à comparer.
  const current = arr ?? (dep && vehicle ? { km: vehicle.km, engineHours: vehicle.engineHours, fuelLevel: vehicle.fuelLevel } : undefined)

  return (
    <div className="page">
      <Link to="/missions" className="link-btn">
        ← Retour aux missions
      </Link>
      <div className="page-header" style={{ marginTop: 12 }}>
        <div>
          <h1 className="page-title">Mission #{mission.code}</h1>
          <p className="page-subtitle" style={{ fontWeight: 700, textTransform: 'uppercase' }}>
            {mission.site}
            {mission.client && <span style={{ fontWeight: 400 }}> · {mission.client}</span>}
          </p>
          <div style={{ marginTop: 8 }}>
            <MissionBadge status={mission.status} />
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {report && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => openPrintable(report.title, report.subtitle, report.table)}
            >
              <Printer size={16} /> Rapport de clôture
            </button>
          )}
          {canAct && <MissionActions mission={mission} />}
        </div>
      </div>

      {cancelled && (
        <div className="notice" role="status" style={{ marginBottom: 16 }}>
          <Ban size={16} />
          <span>
            Mission annulée avant son départ{mission.cancelReason && <> : {mission.cancelReason}</>}
          </span>
        </div>
      )}
      {immobilized && (
        <div className="notice is-danger" role="alert" style={{ marginBottom: 16 }}>
          <AlertTriangle size={16} />
          <span>
            L'engin {vehicle?.code} est immobilisé : le départ sera refusé.
            {canAct && " Changez l'engin, ou annulez la mission."}
          </span>
        </div>
      )}

      <div className="grid-70-30">
        <div>
          <div className="grid-2 section">
            <div className="card">
              <div className="card-title">Engin</div>
              <div className="strong">
                {vehicle?.code} — {vehicle?.type}
              </div>
              {vehicle && (
                <Link to={`/flotte/${vehicle.id}`} className="link-btn small">
                  Voir la fiche →
                </Link>
              )}
            </div>
            <div className="card">
              <div className="card-title">Opérateur</div>
              <div className="strong">{driver?.name}</div>
              <div className="muted small">{driver?.phone}</div>
            </div>
          </div>

          <div className="card section">
            <div className="card-title">Compteurs</div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th></th>
                    <th>Départ</th>
                    <th>Actuel</th>
                    <th>Écart</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="muted">Kilométrage</td>
                    <td>{dep ? `${formatNumber(dep.km)} km` : '—'}</td>
                    <td>{current ? `${formatNumber(current.km)} km` : '—'}</td>
                    <td className="strong">{dep && current ? `${formatNumber(current.km - dep.km)} km` : '—'}</td>
                  </tr>
                  <tr>
                    <td className="muted">Heures moteur</td>
                    <td>{dep ? `${formatNumber(dep.engineHours)} h` : '—'}</td>
                    <td>{current ? `${formatNumber(current.engineHours)} h` : '—'}</td>
                    <td className="strong">
                      {dep && current ? `${formatNumber(current.engineHours - dep.engineHours)} h` : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="muted">Carburant</td>
                    <td>{dep ? `${dep.fuelLevel} %` : '—'}</td>
                    <td>{current ? `${current.fuelLevel} %` : '—'}</td>
                    <td className="strong">{dep && current ? `${dep.fuelLevel - current.fuelLevel} %` : '—'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {arr?.anomaly && (
            <div className="card section">
              <div className="card-title">Anomalie signalée au retour</div>
              <p style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertTriangle size={14} color="var(--orange)" /> {arr.anomaly}
              </p>
            </div>
          )}
        </div>

        <div>
          <div className="card section">
            <div className="card-title">Timeline</div>
            <ul className="timeline">
              {(cancelled ? [...FLOW_STEPS.slice(0, 2), 'Mission annulée'] : FLOW_STEPS).map((s, i) => (
                <li key={s} className={i < done ? 'done' : i === done ? 'current' : ''}>
                  <div className={i < done ? 'strong' : 'muted'} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {i < done ? <CheckCircle2 size={14} color="var(--green)" /> : i === done ? <CircleDot size={14} /> : <Circle size={14} />}
                    {s}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <div className="card-title">Informations</div>
            <div className="stat-row">
              <span className="muted">Période</span>
              <span className="small">
                {formatPeriod(mission.startDate, mission.endDate)}
              </span>
            </div>
            {mission.client && (
              <div className="stat-row">
                <span className="muted">Client</span>
                <span>{mission.client}</span>
              </div>
            )}
            <div className="stat-row">
              <span className="muted">Budget prévu</span>
              <span>{mission.budget > 0 ? formatAmount(mission.budget) : 'Non fixé'}</span>
            </div>
            <div className="stat-row">
              <span className="muted">Carburant</span>
              <span>{formatAmount(cost.fuel)}</span>
            </div>
            {consumed !== null && (
              <div className="stat-row">
                <span className="muted">Consommation</span>
                <span>{formatConsumption(consumed, unit)}</span>
              </div>
            )}
            <div className="stat-row">
              <span className="muted">Autres dépenses</span>
              <span>{formatAmount(cost.expenses)}</span>
            </div>
            <div className="stat-row">
              <span className="muted">Coût réel</span>
              <span
                className="strong"
                style={{ color: mission.budget && cost.total > mission.budget ? 'var(--red)' : 'var(--green)' }}
              >
                {formatAmount(cost.total)}
                {cost.ratio !== undefined && ` (${cost.ratio} % du budget)`}
              </span>
            </div>
            {mission.budget > 0 && cost.total > mission.budget && (
              <div className="notice is-danger" role="status" style={{ marginTop: 8 }}>
                Budget dépassé de {formatAmount(cost.total - mission.budget)}.
              </div>
            )}
            {missionExpenses.length > 0 && (
              <>
                <div className="card-title" style={{ marginTop: 16 }}>Dépenses de la mission</div>
                {missionExpenses.map((e) => (
                  <div className="stat-row" key={e.id}>
                    <span className="small">
                      {formatDate(e.date)} — {e.label}{' '}
                      <span className="muted">({EXPENSE_CATEGORY_LABELS[e.category] ?? e.category})</span>
                    </span>
                    <span>{formatAmount(e.amount)}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
