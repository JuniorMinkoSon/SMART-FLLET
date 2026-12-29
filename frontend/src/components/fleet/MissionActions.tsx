import { useState } from 'react'
import { Modal } from '@/components/ui'
import { useAvailability } from '@/hooks/useAvailability'
import { useFleetStore } from '@/store/fleetStore'
import { dayOf, isFreeFor, isQualified } from '@/utils/booking'
import { AlertCircle, Ban, Replace } from 'lucide-react'
import type { Mission } from '@/types'

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : "L'enregistrement a échoué."
}

function Refusal({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="form-feedback is-error" role="alert" style={{ marginTop: 12 }}>
      <AlertCircle size={18} />
      <span>{message}</span>
    </div>
  )
}

function ReassignDialog({ mission, onClose }: { mission: Mission; onClose: () => void }) {
  const reassign = useFleetStore((s) => s.reassignMission)
  const { data, loading, error, reload } = useAvailability(dayOf(mission.startDate), dayOf(mission.endDate))
  const [vehicleId, setVehicleId] = useState(mission.vehicleId)
  const [driverId, setDriverId] = useState(mission.driverId)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const vehicles = data?.vehicles ?? []
  const drivers = data?.drivers ?? []
  const vehicle = vehicles.find((v) => v.id === vehicleId)
  const driver = drivers.find((d) => d.id === driverId)

  // L'engin actuel reste dans la liste même immobilisé : c'est souvent la
  // raison du changement, et le choix de départ doit rester lisible.
  const vehicleChoices = vehicles.filter((v) => v.id === mission.vehicleId || isFreeFor(v, mission.id))
  const driverChoices = drivers.filter(
    (d) => isFreeFor(d, mission.id) && isQualified(d.vehicleCategories, vehicle?.type),
  )
  const driverOk = driverChoices.some((d) => d.id === driverId)
  const changed = vehicleId !== mission.vehicleId || driverId !== mission.driverId

  const submit = async () => {
    setBusy(true)
    setRefusal(null)
    try {
      await reassign(mission.id, {
        vehicleId: vehicleId !== mission.vehicleId ? vehicleId : undefined,
        driverId: driverId !== mission.driverId ? driverId : undefined,
      })
      onClose()
    } catch (err) {
      setRefusal(messageOf(err))
      reload()
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`Changer l'engin ou l'opérateur — ${mission.code}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Fermer
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={busy || !changed || !driverOk}>
            {busy ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </>
      }
    >
      {loading && !data ? (
        <p className="muted">Recherche des disponibilités…</p>
      ) : error ? (
        <Refusal message={error} />
      ) : (
        <>
          <div className="field">
            <label htmlFor="ra-vehicle">Engin</label>
            <select id="ra-vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              {vehicleChoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.code} — {v.type}
                  {v.id === mission.vehicleId ? ' (actuel)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ra-driver">Opérateur</label>
            <select
              id="ra-driver"
              value={driverOk ? driverId : ''}
              onChange={(e) => setDriverId(e.target.value)}
              aria-describedby="ra-driver-hint"
            >
              {!driverOk && <option value="">Choisir un opérateur…</option>}
              {driverChoices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.id === mission.driverId ? ' (actuel)' : ''}
                </option>
              ))}
            </select>
            <span className="muted small" id="ra-driver-hint">
              {!driverOk && driver && vehicle
                ? `${driver.name} n'est pas disponible ou pas habilité pour ce type d'engin (${vehicle.type}) : choisissez un autre opérateur.`
                : `Seuls les opérateurs libres et habilités${vehicle ? ` (${vehicle.type})` : ''} sont proposés.`}
            </span>
          </div>
        </>
      )}
      <Refusal message={refusal} />
    </Modal>
  )
}

function CancelDialog({ mission, onClose }: { mission: Mission; onClose: () => void }) {
  const cancel = useFleetStore((s) => s.cancelMission)
  const [reason, setReason] = useState('')
  const [refusal, setRefusal] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setRefusal(null)
    try {
      await cancel(mission.id, reason)
      onClose()
    } catch (err) {
      setRefusal(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`Annuler la mission ${mission.code} ?`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Garder la mission
          </button>
          <button className="btn btn-danger" onClick={submit} disabled={busy || !reason.trim()}>
            {busy ? 'Annulation…' : 'Annuler la mission'}
          </button>
        </>
      }
    >
      <p>
        L'engin et l'opérateur redeviennent libres sur la période. La mission reste dans l'historique et ne
        pourra pas être rétablie.
      </p>
      <div className="field" style={{ marginTop: 12 }}>
        <label htmlFor="mc-reason">Motif</label>
        <textarea
          id="mc-reason"
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Chantier reporté, erreur de saisie…"
        />
      </div>
      <Refusal message={refusal} />
    </Modal>
  )
}

/** Actions du chef de projet sur une mission qui n'est pas encore partie. */
export function MissionActions({ mission }: { mission: Mission }) {
  const [open, setOpen] = useState<'reassign' | 'cancel' | null>(null)
  if (mission.status !== 'affectee') return null
  const close = () => setOpen(null)
  return (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <button className="btn btn-secondary" onClick={() => setOpen('reassign')}>
        <Replace size={16} />
        Changer engin / opérateur
      </button>
      <button className="btn btn-danger" onClick={() => setOpen('cancel')}>
        <Ban size={16} />
        Annuler la mission
      </button>
      {open === 'reassign' && <ReassignDialog mission={mission} onClose={close} />}
      {open === 'cancel' && <CancelDialog mission={mission} onClose={close} />}
    </div>
  )
}
