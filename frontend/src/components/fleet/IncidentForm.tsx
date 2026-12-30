import { FormEvent, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { INCIDENT_TYPES } from '@/utils/incidents'
import type { IncidentInput, IncidentType } from '@/utils/incidents'
import type { Vehicle } from '@/types'

/** Signalement d'un incident, sur le terrain comme au bureau. */
export function IncidentForm({
  vehicles, vehicleId: fixedVehicle, missionId, onSubmit, onCancel,
}: {
  vehicles: Vehicle[]
  /** Engin imposé : celui de la mission de l'opérateur. */
  vehicleId?: string
  missionId?: string
  onSubmit: (input: IncidentInput) => Promise<void>
  onCancel: () => void
}) {
  const [vehicleId, setVehicleId] = useState(fixedVehicle ?? '')
  const [type, setType] = useState<IncidentType>('PANNE')
  const [description, setDescription] = useState('')
  const [immobilized, setImmobilized] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!vehicleId) return setError('Choisissez l’engin concerné.')
    if (!description.trim()) return setError('Décrivez ce qui s’est passé.')
    setSaving(true)
    setError(null)
    try {
      await onSubmit({ vehicleId, missionId, type, description: description.trim(), immobilized })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Envoi impossible.')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      {!fixedVehicle && (
        <div className="field">
          <label htmlFor="inc-vehicle">Engin *</label>
          <select id="inc-vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            <option value="">Choisir un engin…</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.code} — {v.type}</option>)}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="inc-type">Type *</label>
        <select id="inc-type" value={type} onChange={(e) => setType(e.target.value as IncidentType)}>
          {INCIDENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="inc-description">Que s’est-il passé ? *</label>
        <textarea
          id="inc-description"
          rows={4}
          maxLength={1000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Fuite d’huile au vérin, choc à l’arrière…"
        />
      </div>
      <div className="field">
        <label htmlFor="inc-immobilized" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            id="inc-immobilized"
            type="checkbox"
            style={{ width: 20, height: 20 }}
            checked={immobilized}
            onChange={(e) => setImmobilized(e.target.checked)}
          />
          L’engin ne peut plus travailler
        </label>
      </div>
      {error && (
        <div className="form-feedback is-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>Annuler</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Envoi…' : 'Signaler l’incident'}
        </button>
      </div>
    </form>
  )
}
