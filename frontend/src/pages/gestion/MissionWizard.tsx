import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMissionWorkflow } from '@/hooks/useMissionWorkflow'
import { Suggestions } from '@/components/fleet/Suggestions'
import { useAvailability } from '@/hooks/useAvailability'
import { ApiError } from '@/services/apiClient'
import type { AlternativeVehicle } from '@/services/apiClient'
import { formatAmount, formatPeriod, formatPeriodDuration } from '@/utils/format'
import { conflictLabel, isQualified } from '@/utils/booking'
import { AlertCircle, Check } from 'lucide-react'
import type { BookingConflict, DriverSlot, VehicleSlot } from '@/types'

const STEPS = ['Mission', 'Engin', 'Opérateur', 'Validation']

/** Refus du serveur, avec les missions en cause et les engins qu'il propose à la place. */
interface Refusal {
  message: string
  conflicts: BookingConflict[]
  alternatives: AlternativeVehicle[]
}

/** Un opérateur est proposable s'il est habilité pour l'engin choisi et libre sur la période. */
function driverChoice(d: DriverSlot, vehicle?: VehicleSlot): { ok: boolean; label: string } {
  if (d.vehicleCategories.length === 0) return { ok: false, label: 'Habilitations à renseigner' }
  if (vehicle && !isQualified(d.vehicleCategories, vehicle.type)) {
    return { ok: false, label: `Non habilité ${vehicle.type}` }
  }
  if (!d.free) return { ok: false, label: d.reason ?? 'Indisponible' }
  return { ok: true, label: vehicle ? `Habilité ${vehicle.type}, libre` : 'Libre' }
}

function ConflictList({ conflicts }: { conflicts: BookingConflict[] }) {
  if (conflicts.length === 0) return null
  return (
    <span className="option-detail">
      {conflicts.map((c) => (
        <span key={c.missionId} className="nowrap">
          {conflictLabel(c)}
        </span>
      ))}
    </span>
  )
}

export function MissionWizard() {
  const { createMission } = useMissionWorkflow()
  const navigate = useNavigate()
  // Le planning ouvre l'assistant sur un engin et un jour libres.
  const [params] = useSearchParams()
  const [step, setStep] = useState(0)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [busy, setBusy] = useState(false)

  const [site, setSite] = useState('')
  const [client, setClient] = useState('')
  const [startDate, setStartDate] = useState(params.get('start') ?? '')
  const [endDate, setEndDate] = useState(params.get('end') ?? params.get('start') ?? '')
  const [budget, setBudget] = useState('')
  const [vehicleId, setVehicleId] = useState(params.get('vehicleId') ?? '')
  const [driverId, setDriverId] = useState('')

  const periodInverted = !!startDate && !!endDate && endDate < startDate
  const periodOk = !!startDate && !!endDate && !periodInverted
  const step1Valid = site.trim() && periodOk

  // La disponibilité est celle de la période saisie, pas l'état du jour : un
  // engin en mission aujourd'hui peut être libre la semaine prochaine.
  const availability = useAvailability(step > 0 ? startDate : '', step > 0 ? endDate : '')
  const vehicleSlots = availability.data?.vehicles ?? []
  const driverSlots = availability.data?.drivers ?? []
  const vehicle = vehicleSlots.find((v) => v.id === vehicleId)
  const driver = driverSlots.find((d) => d.id === driverId)
  const driverOk = driver ? driverChoice(driver, vehicle).ok : false

  const sortedVehicles = [...vehicleSlots].sort(
    (a, b) => Number(b.free) - Number(a.free) || a.code.localeCompare(b.code),
  )
  const sortedDrivers = [...driverSlots]
    .map((d) => ({ slot: d, choice: driverChoice(d, vehicle) }))
    .sort((a, b) => Number(b.choice.ok) - Number(a.choice.ok) || a.slot.name.localeCompare(b.slot.name))
  const freeVehicles = vehicleSlots.filter((v) => v.free).length
  const freeDrivers = sortedDrivers.filter((d) => d.choice.ok).length

  const chooseVehicle = (id: string) => {
    setVehicleId(id)
    setRefusal(null)
  }

  const create = async () => {
    if (!vehicle || !driver) return
    setBusy(true)
    setRefusal(null)
    try {
      const mission = await createMission({
        site: site.trim(),
        client: client.trim() || undefined,
        vehicleId: vehicle.id,
        driverId: driver.id,
        startDate,
        endDate,
        budget: Number(budget),
      })
      navigate(`/missions/${mission.id}`)
    } catch (err) {
      if (err instanceof ApiError) {
        // Une autre réservation a pu passer depuis l'affichage des listes : on
        // les recharge et on renvoie à l'étape du choix refusé.
        setRefusal({
          message: err.message,
          conflicts: err.conflicts ?? [],
          alternatives: err.alternatives ?? [],
        })
        availability.reload()
        if (err.code.startsWith('VEHICLE_')) {
          setVehicleId('')
          setStep(1)
        } else if (err.code.startsWith('DRIVER_')) {
          setDriverId('')
          setStep(2)
        }
      } else {
        setRefusal({
          message: err instanceof Error ? err.message : "La mission n'a pas pu être créée.",
          conflicts: [],
          alternatives: [],
        })
      }
    } finally {
      setBusy(false)
    }
  }

  const loadingOrError =
    availability.loading ? (
      <p className="muted">Recherche des disponibilités…</p>
    ) : availability.error ? (
      <div className="notice is-danger" role="alert">
        <AlertCircle size={16} />
        <span>
          {availability.error}{' '}
          <button type="button" className="link-btn" onClick={availability.reload}>
            Réessayer
          </button>
        </span>
      </div>
    ) : null

  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <Link to="/missions" className="link-btn">
        ← Retour aux missions
      </Link>
      <div className="page-header" style={{ marginTop: 12 }}>
        <h1 className="page-title">Créer une mission</h1>
      </div>

      {refusal && (
        <div className="notice is-danger" role="alert" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} />
          <span>
            <strong>{refusal.message}</strong>
            {refusal.conflicts.length > 0 && (
              <span className="option-detail">
                {refusal.conflicts.map((c) => (
                  <span key={c.missionId}>Déjà pris : {conflictLabel(c)}</span>
                ))}
              </span>
            )}
            {refusal.alternatives.length > 0 && (
              <span className="option-detail is-row">
                Libres sur la période :
                {refusal.alternatives.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      chooseVehicle(a.id)
                      setStep(1)
                    }}
                  >
                    {a.code}
                  </button>
                ))}
              </span>
            )}
          </span>
        </div>
      )}

      <div className="wizard-steps">
        {STEPS.map((s, i) => (
          <div key={s} style={{ display: 'contents' }}>
            <div className={`wizard-step ${i === step ? 'active' : i < step ? 'done' : ''}`}>
              <span className="num">{i < step ? <Check size={12} /> : `0${i + 1}`}</span>
              {s}
            </div>
            {i < STEPS.length - 1 && <div className="wizard-sep" />}
          </div>
        ))}
      </div>

      <div className="card">
        {step === 0 && (
          <>
            <Suggestions />
            <div className="field">
              <label htmlFor="mw-site">Chantier</label>
              <input
                id="mw-site"
                list="known-sites"
                value={site}
                onChange={(e) => setSite(e.target.value)}
                placeholder="Chantier Alpha"
              />
            </div>
            <div className="field">
              <label htmlFor="mw-client">Client (optionnel)</label>
              <input
                id="mw-client"
                list="known-clients"
                value={client}
                onChange={(e) => setClient(e.target.value)}
                placeholder="Génie Sélect"
              />
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="mw-start">Début</label>
                <input id="mw-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="mw-end">Fin</label>
                <input
                  id="mw-end"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-invalid={periodInverted || undefined}
                />
              </div>
            </div>
            {periodInverted && (
              <p className="error-text" role="alert">
                La fin précède le début : corrigez l'une des deux dates.
              </p>
            )}
            <div className="field">
              <label htmlFor="mw-budget">Budget (FCFA, optionnel)</label>
              <input
                id="mw-budget"
                type="number"
                min="0"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="1 500 000"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" disabled={!step1Valid} onClick={() => setStep(1)}>
                Continuer
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="card-title">Engins — {formatPeriod(startDate, endDate)}</div>
            {loadingOrError ?? (
              <>
                <p className="muted small" style={{ marginBottom: 12 }}>
                  {freeVehicles} engin{freeVehicles > 1 ? 's' : ''} libre{freeVehicles > 1 ? 's' : ''} sur{' '}
                  {vehicleSlots.length} pour ces {formatPeriodDuration(startDate, endDate)}.
                </p>
                {sortedVehicles.map((v) => (
                  <button
                    key={v.id}
                    className={`option-card ${vehicleId === v.id ? 'selected' : ''}`}
                    disabled={!v.free}
                    onClick={() => chooseVehicle(v.id)}
                  >
                    <span className="option-main">
                      <span>
                        <strong>{v.code}</strong> — {v.type}
                      </span>
                      <ConflictList conflicts={v.conflicts} />
                    </span>
                    <span
                      className="small strong nowrap"
                      style={{ color: v.free ? 'var(--green)' : 'var(--text-3)' }}
                    >
                      {v.free ? 'Libre' : v.reason}
                    </span>
                  </button>
                ))}
              </>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setStep(0)}>
                Retour
              </button>
              <button className="btn btn-primary" disabled={!vehicle?.free} onClick={() => setStep(2)}>
                Continuer
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="card-title">
              Opérateurs pour {vehicle?.code} — {vehicle?.type}
            </div>
            {loadingOrError ?? (
              <>
                <p className="muted small" style={{ marginBottom: 12 }}>
                  {freeDrivers} opérateur{freeDrivers > 1 ? 's' : ''} habilité{freeDrivers > 1 ? 's' : ''} et
                  libre{freeDrivers > 1 ? 's' : ''} {formatPeriod(startDate, endDate)}.
                </p>
                {sortedDrivers.map(({ slot: d, choice }) => (
                  // L'habilitation conditionne l'affectation : la raison d'un
                  // refus est dite plutôt que laissée à deviner devant un
                  // bouton grisé.
                  <button
                    key={d.id}
                    className={`option-card ${driverId === d.id ? 'selected' : ''}`}
                    disabled={!choice.ok}
                    onClick={() => {
                      setDriverId(d.id)
                      setRefusal(null)
                    }}
                  >
                    <span className="option-main">
                      <strong>{d.name}</strong>
                      <span className="muted small">
                        {d.vehicleCategories.length > 0 ? d.vehicleCategories.join(', ') : 'aucune habilitation'}
                      </span>
                      <ConflictList conflicts={d.conflicts} />
                    </span>
                    <span
                      className="small strong nowrap"
                      style={{ color: choice.ok ? 'var(--green)' : 'var(--text-3)' }}
                    >
                      {choice.label}
                    </span>
                  </button>
                ))}
              </>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setStep(1)}>
                Retour
              </button>
              <button className="btn btn-primary" disabled={!driverOk} onClick={() => setStep(3)}>
                Continuer
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="card-title">Récapitulatif</div>
            <div className="stat-row">
              <span className="muted">Chantier</span>
              <strong>{site}</strong>
            </div>
            {client && (
              <div className="stat-row">
                <span className="muted">Client</span>
                <strong>{client}</strong>
              </div>
            )}
            <div className="stat-row">
              <span className="muted">Engin</span>
              <strong>
                {vehicle?.code} — {vehicle?.type}
              </strong>
            </div>
            <div className="stat-row">
              <span className="muted">Opérateur</span>
              <strong>{driver?.name}</strong>
            </div>
            <div className="stat-row">
              <span className="muted">Période</span>
              <strong>
                {formatPeriod(startDate, endDate)} ({formatPeriodDuration(startDate, endDate)})
              </strong>
            </div>
            <div className="stat-row">
              <span className="muted">Budget</span>
              <strong>{Number(budget) > 0 ? formatAmount(Number(budget)) : 'Non fixé'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setStep(2)} disabled={busy}>
                Retour
              </button>
              <button className="btn btn-primary" onClick={create} disabled={busy || !vehicle || !driverOk}>
                {busy ? 'Création…' : 'Créer la mission'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
