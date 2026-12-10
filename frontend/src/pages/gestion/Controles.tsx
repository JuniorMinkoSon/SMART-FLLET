import { useState } from 'react'
import { AlertCircle, AlertTriangle, ClipboardCheck } from 'lucide-react'
import { useFleetStore } from '@/store/fleetStore'
import { useMissionWorkflow } from '@/hooks/useMissionWorkflow'
import { Drawer, EmptyState, MissionBadge, Modal, Pill } from '@/components/ui'
import type { PillTone } from '@/components/ui'
import { ChecklistSummary } from '@/components/fleet/ChecklistField'
import { InspectionForm } from '@/components/fleet/InspectionForm'
import { formatDateTime, formatNumber } from '@/utils/format'
import { RESULT_LABELS, faultsOf } from '@/utils/checklist'
import type { CounterReading, Inspection, InspectionResult, Mission } from '@/types'

const INSPECTION_TYPE_LABELS: Record<string, string> = {
  AVANT_DEPART: 'Avant départ',
  APRES_MISSION: 'Retour de mission',
  QUOTIDIEN: 'Contrôle quotidien',
  PERIODIQUE: 'Contrôle périodique',
}

/**
 * Ton du verdict. Typé plutôt qu'écrit en chaîne : une valeur hors de
 * PillTone est refusée à la compilation.
 */
const RESULT_TONE: Record<InspectionResult, PillTone> = {
  OK: 'success',
  ATTENTION: 'warning',
  CRITIQUE: 'danger',
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : 'Opération impossible.'
}

/** Contrôle saisi par le conducteur avec un relevé de départ ou de retour. */
function ReadingCheck({ title, reading }: { title: string; reading?: CounterReading }) {
  return (
    <div className="card" style={{ margin: 0 }}>
      <div className="stat-row" style={{ marginBottom: 8 }}>
        <span className="card-title" style={{ margin: 0 }}>{title}</span>
        {reading?.result && <Pill tone={RESULT_TONE[reading.result]}>{RESULT_LABELS[reading.result]}</Pill>}
      </div>
      <ChecklistSummary checklist={reading?.checklist} />
      {reading?.anomaly && (
        <p style={{ marginTop: 10, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          <AlertTriangle size={14} color="var(--orange)" style={{ marginTop: 3, flexShrink: 0 }} />
          <span><strong>Observation :</strong> {reading.anomaly}</span>
        </p>
      )}
      {reading?.inspectorName && <p className="muted small" style={{ marginTop: 6 }}>Par {reading.inspectorName}</p>}
    </div>
  )
}

type Pending = { mission: Mission; action: 'valider' | 'maintenance' }

export function Controles() {
  const { vehicles, drivers, inspections, recordInspection } = useFleetStore()
  const { getVisibleMissions, validateReturn } = useMissionWorkflow()
  const [pending, setPending] = useState<Pending | null>(null)
  const [reason, setReason] = useState('')
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const missions = getVisibleMissions()
  const toControl = missions.filter((m) => m.status === 'controle')
  const departures = missions.filter((m) => m.status === 'affectee')

  /** Dernier contrôle avant départ bloquant d'une mission encore affectée. */
  const blockedDeparture = (missionId: string): Inspection | undefined =>
    inspections
      .filter((i) => i.missionId === missionId && i.type === 'AVANT_DEPART' && i.result === 'CRITIQUE')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]

  const open = (mission: Mission, action: Pending['action']) => {
    setPending({ mission, action })
    setReason('')
    setConfirmError(null)
  }

  const confirm = async () => {
    if (!pending) return
    setBusy(true)
    setConfirmError(null)
    try {
      await validateReturn(pending.mission.id, pending.action === 'valider', reason)
      setPending(null)
    } catch (err) {
      // Le refus du serveur (intervention ouverte, mission déjà close) reste
      // affiché dans la fenêtre, qui ne se ferme pas comme sur un succès.
      setConfirmError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  const pendingVehicle = pending ? vehicles.find((v) => v.id === pending.mission.vehicleId) : undefined

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Départs & retours</h1>
          <p className="page-subtitle">Contrôlez les retours de mission et suivez les départs planifiés</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setNotice(null); setFormOpen(true) }}>
          <ClipboardCheck size={16} /> Nouveau contrôle
        </button>
      </div>

      {notice && (
        <div className="notice is-success" role="status">
          <span>{notice}</span>
        </div>
      )}

      <div className="section">
        <h3 style={{ marginBottom: 12 }}>Retours à contrôler ({toControl.length})</h3>
        {toControl.length === 0 && <div className="card"><EmptyState message="Aucun retour à contrôler." /></div>}
        {toControl.map((m) => {
          const v = vehicles.find((x) => x.id === m.vehicleId)
          const d = drivers.find((x) => x.id === m.driverId)
          const dep = m.departure
          const arr = m.arrival
          const returnBlocking = arr?.result === 'CRITIQUE'
          return (
            <div className="card section" key={m.id}>
              <div className="page-header" style={{ marginBottom: 8 }}>
                <div>
                  <div className="strong" style={{ fontSize: 16 }}>
                    {v?.code} — {v?.type}
                  </div>
                  <div className="muted">
                    Mission {m.code} · {m.site} · Opérateur : {d?.name}
                  </div>
                </div>
                <MissionBadge status={m.status} />
              </div>

              {dep && arr && (
                <div className="table-wrap section">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th></th>
                        <th>Départ</th>
                        <th>Retour</th>
                        <th>Écart</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="muted">Kilométrage</td>
                        <td>{formatNumber(dep.km)}</td>
                        <td>{formatNumber(arr.km)}</td>
                        <td className="strong">+{formatNumber(arr.km - dep.km)} km</td>
                      </tr>
                      <tr>
                        <td className="muted">Heures moteur</td>
                        <td>{formatNumber(dep.engineHours)}</td>
                        <td>{formatNumber(arr.engineHours)}</td>
                        <td className="strong">+{formatNumber(arr.engineHours - dep.engineHours)} h</td>
                      </tr>
                      <tr>
                        <td className="muted">Carburant</td>
                        <td>{dep.fuelLevel} %</td>
                        <td>{arr.fuelLevel} %</td>
                        <td className="strong">{dep.fuelLevel - arr.fuelLevel} % consommés</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid-2 section">
                <ReadingCheck title="Contrôle au départ" reading={dep} />
                <ReadingCheck title="Contrôle au retour" reading={arr} />
              </div>

              {returnBlocking && (
                <div className="notice is-danger" role="status">
                  <AlertTriangle size={16} />
                  <span>
                    Contrôle de retour bloquant : l'engin est déjà immobilisé et une intervention est
                    ouverte à l'atelier. Envoyez-le en maintenance pour clôturer la mission.
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-success"
                  onClick={() => open(m, 'valider')}
                  disabled={returnBlocking}
                  title={returnBlocking ? 'Un contrôle bloquant interdit la remise en service.' : undefined}
                >
                  Valider le retour
                </button>
                <button className="btn btn-danger" onClick={() => open(m, 'maintenance')}>
                  Envoyer en maintenance
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <div className="section">
        <h3 style={{ marginBottom: 12 }}>Départs planifiés ({departures.length})</h3>
        {departures.length === 0 && <div className="card"><EmptyState message="Aucun départ en attente." /></div>}
        {departures.map((m) => {
          const v = vehicles.find((x) => x.id === m.vehicleId)
          const d = drivers.find((x) => x.id === m.driverId)
          const blocked = blockedDeparture(m.id)
          return (
            <div className="card section" key={m.id}>
              <div className="stat-row">
                <span>
                  <strong>
                    {v?.code} — {v?.type}
                  </strong>{' '}
                  · Mission {m.code} · {m.site} · {d?.name}
                </span>
                <span className="muted small">
                  Le départ est confirmé par le conducteur depuis son interface mobile.
                </span>
              </div>
              {blocked && (
                <div className="notice is-danger" role="status" style={{ marginTop: 10 }}>
                  <AlertTriangle size={16} />
                  <span>
                    Départ refusé le {formatDateTime(blocked.createdAt)} : contrôle bloquant (
                    {faultsOf({
                      pneus: blocked.tyresOk, freins: blocked.brakesOk,
                      eclairage: blocked.lightsOk, carrosserie: blocked.bodyworkOk,
                    }).join(', ') || 'jugé bloquant'}
                    ). L'engin est à l'atelier : réaffectez la mission ou attendez sa remise en service.
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="section">
        <h3 style={{ marginBottom: 12 }}>Contrôles enregistrés ({inspections.length})</h3>

        {inspections.length === 0 && (
          <div className="card">
            <EmptyState message="Aucun contrôle n'a encore été enregistré sur la flotte." />
          </div>
        )}

        {inspections.length > 0 && (
          <div className="card table-wrap" style={{ padding: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Engin</th>
                  <th>Moment</th>
                  <th>Points en défaut</th>
                  <th>Verdict</th>
                  <th>Observation</th>
                  <th>Contrôleur</th>
                </tr>
              </thead>
              <tbody>
                {inspections.map((i) => {
                  // Nommer les points en défaut plutôt que compter les cases :
                  // c'est ce qui dit à l'atelier quoi regarder.
                  const faults = faultsOf({
                    pneus: i.tyresOk, freins: i.brakesOk, eclairage: i.lightsOk, carrosserie: i.bodyworkOk,
                  })
                  return (
                    <tr key={i.id}>
                      <td className="small">{formatDateTime(i.createdAt)}</td>
                      <td className="strong">
                        {i.vehicleCode}
                        {i.missionCode && <div className="cell-identity-meta">{i.missionCode}</div>}
                      </td>
                      <td>{INSPECTION_TYPE_LABELS[i.type] ?? i.type}</td>
                      <td>{faults.length === 0 ? <span className="muted">Aucun</span> : faults.join(', ')}</td>
                      <td>
                        <Pill tone={RESULT_TONE[i.result] ?? 'neutral'}>
                          {RESULT_LABELS[i.result] ?? i.result}
                        </Pill>
                      </td>
                      <td>{i.anomaly || '—'}</td>
                      <td>{i.inspectorName || '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={pending !== null}
        title={pending?.action === 'valider' ? 'Valider le retour ?' : 'Envoyer en maintenance ?'}
        onClose={() => !busy && setPending(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setPending(null)} disabled={busy}>
              Annuler
            </button>
            <button
              className={`btn ${pending?.action === 'valider' ? 'btn-success' : 'btn-danger'}`}
              onClick={confirm}
              disabled={busy}
            >
              {busy ? 'Enregistrement…' : pending?.action === 'valider' ? 'Valider' : 'Confirmer'}
            </button>
          </>
        }
      >
        {pending && (
          <>
            <p className="muted">
              {pendingVehicle?.code} — Mission {pending.mission.code}
              <br />
              {pending.action === 'valider'
                ? "La mission sera clôturée et l'engin remis en disponibilité."
                : "La mission sera clôturée et une intervention ouverte à l'atelier pour cet engin."}
            </p>
            {pending.action === 'maintenance' && (
              <div className="field" style={{ marginTop: 12 }}>
                <label htmlFor="ctl-reason">Motif (repris dans l'intervention)</label>
                <textarea
                  id="ctl-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Fuite hydraulique, godet fissuré…"
                />
              </div>
            )}
            {confirmError && (
              <div className="form-feedback is-error" role="alert" style={{ marginTop: 12 }}>
                <AlertCircle size={18} />
                <span>{confirmError}</span>
              </div>
            )}
          </>
        )}
      </Modal>

      <Drawer open={formOpen} title="Nouveau contrôle" onClose={() => setFormOpen(false)}>
        {formOpen && (
          <InspectionForm
            vehicles={vehicles}
            onCancel={() => setFormOpen(false)}
            onSubmit={async (value) => {
              await recordInspection(value)
              setFormOpen(false)
              const v = vehicles.find((x) => x.id === value.vehicleId)
              setNotice(`Contrôle de ${v?.code ?? "l'engin"} enregistré.`)
            }}
          />
        )}
      </Drawer>
    </div>
  )
}
