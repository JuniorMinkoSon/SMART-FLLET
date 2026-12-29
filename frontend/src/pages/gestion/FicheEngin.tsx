import { activeMission } from '@/utils/booking'
import { useEffect, useState } from 'react'
import { useCanManage } from '@/hooks/useCanManage'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, Archive, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useFleetStore } from '@/store/fleetStore'
import { useAuthStore } from '@/store/authStore'
import { Drawer, MissionBadge, Modal, StatusBadge } from '@/components/ui'
import { VehicleDocuments } from '@/components/fleet/VehicleDocuments'
import { VehicleForm } from '@/components/fleet/VehicleForm'
import { vehicleToInput } from '@/services/adapters'
import { formatAmount, formatDate, formatDateTime, formatFCFA, formatNumber, formatPeriod } from '@/utils/format'
import { CHARGE_BEARER_LABELS, EXPENSE_CATEGORY_LABELS, RENTAL_RATE_UNIT_LABELS } from '@/types'
import { periodCosts } from '@/utils/expenses'
import type { Vehicle } from '@/types'

type Tab = 'general' | 'missions' | 'documents' | 'carburant' | 'depenses' | 'historique'

const TABS: { id: Tab; label: string }[] = [
  { id: 'general', label: 'Vue générale' },
  { id: 'missions', label: 'Missions' },
  { id: 'documents', label: 'Documents' },
  { id: 'carburant', label: 'Carburant' },
  { id: 'depenses', label: 'Dépenses' },
  { id: 'historique', label: 'Historique' },
]

/** Message d'une erreur levée par le store, à afficher tel quel. */
function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : 'Opération impossible.'
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

/** Retrait du parc : motif et compteurs de sortie. */
function ArchiveDialog({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle
  onClose: () => void
}) {
  const archiveVehicle = useFleetStore((s) => s.archiveVehicle)
  const [reason, setReason] = useState(
    vehicle.ownership === 'EXTERNE' ? 'Restitution au prestataire' : '',
  )
  const [exitKm, setExitKm] = useState(String(vehicle.km))
  const [exitHours, setExitHours] = useState(String(vehicle.engineHours))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const confirm = async () => {
    const km = Number(exitKm)
    const hours = Number(exitHours)
    // Un compteur ne recule pas : le serveur le refuse aussi, mais le dire
    // avant l'envoi évite un aller-retour pour une faute de frappe.
    if (km < vehicle.km || hours < vehicle.engineHours) {
      setError('Les compteurs de sortie ne peuvent pas être inférieurs aux compteurs actuels.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await archiveVehicle(vehicle.id, {
        reason: reason.trim() || undefined,
        exitKm: km,
        exitEngineHours: hours,
      })
      onClose()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      title={`Retirer ${vehicle.code} du parc ?`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Annuler
          </button>
          <button className="btn btn-danger" onClick={confirm} disabled={saving}>
            {saving ? 'Retrait…' : 'Retirer du parc'}
          </button>
        </>
      }
    >
      <p className="muted" style={{ marginBottom: 16 }}>
        L'engin ne pourra plus être affecté à une mission. Ses missions, contrôles et dépenses
        restent consultables, et il peut être remis au parc plus tard.
      </p>
      <div className="field">
        <label htmlFor="arch-reason">Motif</label>
        <input
          id="arch-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Réforme, cession, fin de location…"
        />
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="arch-km">
            {vehicle.ownership === 'EXTERNE' ? 'Kilométrage au retour' : 'Kilométrage de sortie'}
          </label>
          <input
            id="arch-km"
            type="number"
            inputMode="numeric"
            min={vehicle.km}
            value={exitKm}
            onChange={(e) => setExitKm(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="arch-hours">Heures moteur</label>
          <input
            id="arch-hours"
            type="number"
            inputMode="numeric"
            min={vehicle.engineHours}
            value={exitHours}
            onChange={(e) => setExitHours(e.target.value)}
          />
        </div>
      </div>
      {error && (
        <div className="form-feedback is-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}
    </Modal>
  )
}

export function FicheEngin() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    vehicles,
    archivedVehicles,
    missions,
    drivers,
    fuelEntries,
    expenses,
    inspections,
    maintenances,
    updateVehicle,
    restoreVehicle,
    deleteVehicle,
    loadArchivedVehicles,
  } = useFleetStore()
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin')
  const canAct = useCanManage()

  const [tab, setTab] = useState<Tab>('general')
  const [editOpen, setEditOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [archivedChecked, setArchivedChecked] = useState(false)

  const vehicle =
    vehicles.find((v) => v.id === id) ?? archivedVehicles.find((v) => v.id === id)

  // Un engin retiré n'est pas dans le parc courant : sa fiche reste ouverte
  // depuis un lien ou un historique, on va donc le chercher une fois.
  useEffect(() => {
    if (vehicle || archivedChecked) return
    setArchivedChecked(true)
    loadArchivedVehicles().catch(() => undefined)
  }, [vehicle, archivedChecked, loadArchivedVehicles])

  if (!vehicle) {
    return (
      <div className="page">
        <p>{archivedChecked ? 'Engin introuvable.' : 'Chargement…'}</p>
        <Link to="/flotte" className="link-btn">
          ← Retour à la flotte
        </Link>
      </div>
    )
  }

  const vMissions = missions.filter((m) => m.vehicleId === vehicle.id)
  const currentMission = activeMission(vMissions, vehicle.id)
  const driver = drivers.find((d) => d.id === vehicle.driverId)
  const vFuel = fuelEntries.filter((f) => f.vehicleId === vehicle.id)
  const vExpenses = expenses.filter((e) => e.vehicleId === vehicle.id)
  const activities = currentMission
    ? [...currentMission.timeline].reverse()
    : vMissions[0]
      ? [...vMissions[0].timeline].reverse()
      : []

  // Même règle que le serveur, qui reste juge : un engin qui a travaillé se
  // retire, il ne se supprime pas.
  const hasHistory =
    vMissions.length > 0 ||
    inspections.some((i) => i.vehicleId === vehicle.id) ||
    maintenances.some((m) => m.vehicleId === vehicle.id)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setActionError(null)
    try {
      await action()
    } catch (err) {
      setActionError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  const external = vehicle.ownership === 'EXTERNE'
  const brandModel = [vehicle.brand, vehicle.model].filter(Boolean).join(' ')

  return (
    <div className="page">
      <Link to="/flotte" className="link-btn">
        ← Retour à la flotte
      </Link>

      <div className="page-header" style={{ marginTop: 12 }}>
        <div>
          <h1 className="page-title">{vehicle.code}</h1>
          <p className="page-subtitle" style={{ textTransform: 'uppercase', fontWeight: 700 }}>
            {vehicle.name}
          </p>
          <div style={{ marginTop: 8, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {!vehicle.archived && <StatusBadge status={vehicle.status} />}
            {vehicle.site && <span className="muted">{vehicle.site}</span>}
            {driver && <span className="muted">Opérateur : {driver.name}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {currentMission && (
            <button className="btn btn-secondary" onClick={() => navigate(`/missions/${currentMission.id}`)}>
              Voir mission
            </button>
          )}
          {canAct && !vehicle.archived && (
            <>
              <button className="btn btn-secondary" onClick={() => setEditOpen(true)}>
                <Pencil size={16} /> Modifier
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setArchiveOpen(true)}
                disabled={Boolean(currentMission)}
                title={currentMission ? 'Clôturez la mission en cours avant de retirer l’engin.' : undefined}
              >
                <Archive size={16} /> Retirer du parc
              </button>
            </>
          )}
          {canAct && vehicle.archived && (
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => run(() => restoreVehicle(vehicle.id))}
            >
              <RotateCcw size={16} /> Remettre au parc
            </button>
          )}
          {isAdmin && !hasHistory && (
            <button className="btn btn-danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={16} /> Supprimer
            </button>
          )}
        </div>
      </div>

      {vehicle.archived && (
        <div className="notice is-warning" role="status">
          <Archive size={16} />
          <span>
            Retiré du parc le {formatDate(vehicle.archivedAt)}
            {vehicle.archiveReason ? ` — ${vehicle.archiveReason}` : ''}. L'engin n'est plus
            affectable ; son historique reste consultable.
          </span>
        </div>
      )}

      {actionError && (
        <div className="notice is-danger" role="alert">
          <AlertCircle size={16} />
          <span>{actionError}</span>
        </div>
      )}

      <div className="filters" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 0, gap: 0 }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            className="link-btn"
            style={{
              padding: '10px 16px',
              color: tab === t.id ? 'var(--brand)' : 'var(--text-2)',
              borderBottom: tab === t.id ? '2px solid var(--brand)' : '2px solid transparent',
            }}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <>
          <div className="kpi-grid" style={{ marginTop: 20 }}>
            <div className="card">
              <div className="kpi-value" style={{ fontSize: 22 }}>{formatNumber(vehicle.km)} km</div>
              <div className="kpi-label">Kilométrage</div>
            </div>
            <div className="card">
              <div className="kpi-value" style={{ fontSize: 22 }}>{formatNumber(vehicle.engineHours)} h</div>
              <div className="kpi-label">Heures moteur</div>
            </div>
            <div className="card">
              <div className="kpi-value" style={{ fontSize: 22 }}>{vehicle.fuelLevel} %</div>
              <div className="kpi-label">Carburant</div>
            </div>
            <div className="card">
              <div className="kpi-value" style={{ fontSize: 22 }}>{vehicle.condition}</div>
              <div className="kpi-label">État</div>
            </div>
          </div>

          <div className="grid-2 section">
            <div className="card">
              <div className="card-title">Mission actuelle</div>
              {currentMission ? (
                <>
                  <div className="stat-row">
                    <strong>{currentMission.site}</strong>
                    <MissionBadge status={currentMission.status} />
                  </div>
                  <div className="stat-row">
                    <span className="muted">Période</span>
                    <span>
                      {formatPeriod(currentMission.startDate, currentMission.endDate)}
                    </span>
                  </div>
                  <div className="stat-row">
                    <span className="muted">Budget</span>
                    <span>{formatFCFA(currentMission.budget)}</span>
                  </div>
                  <div style={{ marginTop: 12 }}>
                    <Link to={`/missions/${currentMission.id}`} className="link-btn">
                      Voir la mission →
                    </Link>
                  </div>
                </>
              ) : (
                <p className="muted">Aucune mission en cours.</p>
              )}
            </div>

            <div className="card">
              <div className="card-title">Dernières activités</div>
              {activities.length ? (
                activities.slice(0, 5).map((e, i) => (
                  <div className="stat-row" key={i}>
                    <span>{e.label}</span>
                    <span className="muted small">{formatDateTime(e.time)}</span>
                  </div>
                ))
              ) : (
                <p className="muted">Aucune activité enregistrée.</p>
              )}
            </div>
          </div>

          <div className="grid-2 section">
            <div className="card">
              <div className="card-title">Informations</div>
              <dl className="info-list">
                <Info label="Type">{vehicle.type}</Info>
                <Info label="Immatriculation">{vehicle.plate}</Info>
                <Info label="Marque / modèle">{brandModel || '—'}</Info>
                <Info label="Année">{vehicle.manufactureYear ?? '—'}</Info>
                <Info label="Chantier actuel">{vehicle.site ?? '—'}</Info>
                <Info label="Provenance">{external ? 'Externe (location)' : 'Interne'}</Info>
                <Info label="Compteurs à l'entrée">
                  {formatNumber(vehicle.initialKm)} km
                  {vehicle.initialEngineHours != null && ` · ${formatNumber(vehicle.initialEngineHours)} h`}
                </Info>
                {vehicle.archived && vehicle.exitKm != null && (
                  <Info label="Compteurs à la sortie">
                    {formatNumber(vehicle.exitKm)} km
                    {vehicle.exitEngineHours != null && ` · ${formatNumber(vehicle.exitEngineHours)} h`}
                  </Info>
                )}
              </dl>
            </div>

            {external && (
              <div className="card">
                <div className="card-title">Contrat de location</div>
                <dl className="info-list">
                  <Info label="Prestataire">{vehicle.ownerCompany ?? '—'}</Info>
                  <Info label="Référence">{vehicle.contractReference ?? '—'}</Info>
                  <Info label="Période">
                    {vehicle.contractStartDate || vehicle.contractEndDate
                      ? formatPeriod(vehicle.contractStartDate, vehicle.contractEndDate)
                      : '—'}
                  </Info>
                  <Info label="Tarif">
                    {vehicle.rentalRate != null
                      ? `${formatFCFA(vehicle.rentalRate)} ${vehicle.rentalRateUnit ? RENTAL_RATE_UNIT_LABELS[vehicle.rentalRateUnit] : ''}`
                      : '—'}
                  </Info>
                  <Info label="Carburant">
                    {vehicle.fuelPaidBy ? CHARGE_BEARER_LABELS[vehicle.fuelPaidBy] : 'Non précisé'}
                  </Info>
                  <Info label="Entretien">
                    {vehicle.maintenancePaidBy
                      ? CHARGE_BEARER_LABELS[vehicle.maintenancePaidBy]
                      : 'Non précisé'}
                  </Info>
                </dl>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'missions' && (
        <div className="card table-wrap section" style={{ padding: 0, marginTop: 20 }}>
          {vMissions.length === 0 ? (
            <p className="muted" style={{ padding: 16 }}>Aucune mission.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Chantier</th>
                  <th>Période</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {vMissions.map((m) => (
                  <tr key={m.id} className="clickable" onClick={() => navigate(`/missions/${m.id}`)}>
                    <td className="strong">{m.code}</td>
                    <td>{m.site}</td>
                    <td>
                      {formatPeriod(m.startDate, m.endDate)}
                    </td>
                    <td>
                      <MissionBadge status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'documents' && <VehicleDocuments vehicle={vehicle} />}

      {tab === 'carburant' && (
        <div className="card section" style={{ marginTop: 20 }}>
          <div className="card-title">Ravitaillements</div>
          {vFuel.length ? (
            vFuel.map((f) => (
              <div className="stat-row" key={f.id}>
                <span>
                  {formatDate(f.date)} — <strong>{f.liters} L</strong>
                </span>
                <span>{formatFCFA(f.amount)}</span>
              </div>
            ))
          ) : (
            <p className="muted">Aucun ravitaillement.</p>
          )}
        </div>
      )}

      {tab === 'depenses' && (
        <div className="card section" style={{ marginTop: 20 }}>
          <div className="card-title">Coût cumulé de l’engin</div>
          {(() => {
            const c = periodCosts({ expenses, fuelEntries, maintenances }, '', vehicle.id)
            return (
              <>
                <div className="stat-row"><span className="muted">Carburant</span><span>{formatAmount(c.fuel)}</span></div>
                <div className="stat-row"><span className="muted">Dépenses saisies</span><span>{formatAmount(c.expenses)}</span></div>
                <div className="stat-row"><span className="muted">Atelier (interventions clôturées)</span><span>{formatAmount(c.workshop)}</span></div>
                <div className="stat-row"><span className="strong">Total</span><span className="strong">{formatAmount(c.total)}</span></div>
              </>
            )
          })()}
          <div className="card-title" style={{ marginTop: 20 }}>Dépenses</div>
          {vExpenses.length ? (
            vExpenses.map((e) => (
              <div className="stat-row" key={e.id}>
                <span>
                  {formatDate(e.date)} — {e.label}{' '}
                  <span className="muted small">
                    ({EXPENSE_CATEGORY_LABELS[e.category] ?? e.category}
                    {e.missionCode ? `, ${e.missionCode}` : ''})
                  </span>
                </span>
                <span>{formatAmount(e.amount)}</span>
              </div>
            ))
          ) : (
            <p className="muted">Aucune dépense saisie.</p>
          )}
        </div>
      )}

      {tab === 'historique' && (
        <div className="card section" style={{ marginTop: 20 }}>
          <div className="card-title">Historique complet</div>
          <ul className="timeline">
            {vMissions.flatMap((m) =>
              m.timeline.map((e, i) => (
                <li className="done" key={`${m.id}-${i}`}>
                  <div className="strong">{e.label}</div>
                  <div className="muted small">
                    {m.code} — {formatDateTime(e.time)}
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      <Drawer open={editOpen} title={`Modifier ${vehicle.code}`} onClose={() => setEditOpen(false)}>
        <VehicleForm
          mode="edit"
          initial={vehicleToInput(vehicle)}
          onCancel={() => setEditOpen(false)}
          onSubmit={async (input) => {
            await updateVehicle(vehicle.id, input)
            setEditOpen(false)
          }}
        />
      </Drawer>

      {archiveOpen && <ArchiveDialog vehicle={vehicle} onClose={() => setArchiveOpen(false)} />}

      <Modal
        open={deleteOpen}
        title={`Supprimer ${vehicle.code} ?`}
        onClose={() => setDeleteOpen(false)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setDeleteOpen(false)} disabled={busy}>
              Annuler
            </button>
            <button
              className="btn btn-danger"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  // Fermée d'abord : en cas de refus, le motif s'affiche sur la
                  // fiche au lieu de rester caché derrière la fenêtre.
                  setDeleteOpen(false)
                  await deleteVehicle(vehicle.id)
                  navigate('/flotte')
                })
              }
            >
              Supprimer définitivement
            </button>
          </>
        }
      >
        <p className="muted">
          La fiche sera effacée et ne pourra pas être récupérée. Réservé aux fiches créées par
          erreur : un engin qui a déjà travaillé se retire du parc.
        </p>
      </Modal>
    </div>
  )
}
