import { FormEvent, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { api } from '@/services/apiClient'
import type { GpsOverview, GpsTracker } from '@/utils/gps'
import type { Vehicle } from '@/types'

/** Pose d'un boîtier sur un engin, et zone autorisée autour de sa position actuelle. */
export function GpsTrackerForm({ tracker, vehicles, unknownDevices, onSaved, onCancel }: {
  tracker?: GpsTracker
  /** Engins sans boîtier, pour une nouvelle pose. */
  vehicles: Vehicle[]
  unknownDevices: GpsOverview['unknownDevices']
  onSaved: (vehicleId: string) => void
  onCancel: () => void
}) {
  const [vehicleId, setVehicleId] = useState(tracker?.vehicleId ?? '')
  const [deviceId, setDeviceId] = useState(tracker?.deviceId ?? '')
  const [zone, setZone] = useState<'aucune' | 'gardee' | 'ici'>(tracker?.zoneRadius ? 'gardee' : 'aucune')
  const [radius, setRadius] = useState(String(tracker?.zoneRadius ?? 1000))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const located = tracker?.latitude != null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!vehicleId) return setError('Choisissez l’engin.')
    if (!deviceId.trim()) return setError('Indiquez l’identifiant du boîtier.')
    const r = Number(radius)
    if (zone !== 'aucune' && (!Number.isInteger(r) || r < 50 || r > 200_000)) {
      return setError('Le rayon va de 50 à 200 000 mètres.')
    }
    setSaving(true)
    setError(null)
    try {
      await api.put(`/gps/trackers/${vehicleId}`, {
        deviceId: deviceId.trim(),
        zoneLatitude: zone === 'aucune' ? null : zone === 'ici' ? tracker?.latitude : tracker?.zoneLatitude,
        zoneLongitude: zone === 'aucune' ? null : zone === 'ici' ? tracker?.longitude : tracker?.zoneLongitude,
        zoneRadius: zone === 'aucune' ? null : r,
      })
      onSaved(vehicleId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      {!tracker && (
        <div className="field">
          <label htmlFor="gps-vehicle">Engin *</label>
          <select id="gps-vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            <option value="">Choisir un engin…</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.code} — {v.type}</option>)}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="gps-device">Identifiant du boîtier *</label>
        <input id="gps-device" list="gps-unknown" value={deviceId} onChange={(e) => setDeviceId(e.target.value)} />
        <datalist id="gps-unknown">
          {unknownDevices.map((d) => <option key={d.deviceId} value={d.deviceId} />)}
        </datalist>
        <p className="muted small">
          Le numéro IMEI écrit sur le boîtier, ou l’identifiant affiché par l’application Traccar Client.
        </p>
      </div>
      {tracker && (
        <div className="form-row">
          <div className="field">
            <label htmlFor="gps-zone">Zone autorisée</label>
            <select id="gps-zone" value={zone} onChange={(e) => setZone(e.target.value as typeof zone)}>
              <option value="aucune">Aucune</option>
              {tracker.zoneRadius && <option value="gardee">Zone actuelle</option>}
              {located && <option value="ici">Autour de la position actuelle</option>}
            </select>
            {!located && <p className="muted small">Possible dès la première position reçue.</p>}
          </div>
          {zone !== 'aucune' && (
            <div className="field">
              <label htmlFor="gps-radius">Rayon (mètres)</label>
              <input id="gps-radius" type="number" inputMode="numeric" min={50} value={radius} onChange={(e) => setRadius(e.target.value)} />
            </div>
          )}
        </div>
      )}
      {error && (
        <div className="form-feedback is-error" role="alert"><AlertCircle size={18} /><span>{error}</span></div>
      )}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Annuler</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
    </form>
  )
}
