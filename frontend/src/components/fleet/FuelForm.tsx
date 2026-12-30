import { FormEvent, useMemo, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import type { FuelInput, Mission, Vehicle } from '@/types'
import { isPossibleDuplicate } from '@/utils/duplicates'
import { todayIso } from '@/utils/expenses'
import { validateFuel } from '@/utils/fuel'

/**
 * Saisie d'un ravitaillement (CDC §5.5). Il se rattache à une mission, qui
 * porte l'engin : c'est ce qui permet d'en calculer la consommation.
 */
export function FuelForm({
  missions,
  vehicles,
  initialMissionId = '',
  onSubmit,
  onCancel,
}: {
  missions: Mission[]
  vehicles: Vehicle[]
  initialMissionId?: string
  onSubmit: (input: FuelInput) => Promise<void>
  onCancel: () => void
}) {
  const today = todayIso()
  const [form, setForm] = useState<FuelInput>({
    missionId: initialMissionId, liters: '', amount: '', station: '', km: '', date: today,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Doublon signalé par le serveur : le prochain envoi le confirme. */
  const [duplicate, setDuplicate] = useState(false)

  const set = (key: keyof FuelInput, value: string) => {
    setError(null)
    setDuplicate(false)
    setForm((f) => ({ ...f, [key]: value }))
  }

  const sorted = useMemo(
    () => missions.filter((m) => m.status !== 'annulee').sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [missions],
  )

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validateFuel(form, today)
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSubmit({ ...form, confirmDuplicate: duplicate })
    } catch (err) {
      setDuplicate(isPossibleDuplicate(err))
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="fuel-mission">Mission *</label>
        <select id="fuel-mission" value={form.missionId} onChange={(e) => set('missionId', e.target.value)}>
          <option value="">Choisir une mission…</option>
          {sorted.map((m) => {
            const v = vehicles.find((x) => x.id === m.vehicleId)
            return (
              <option key={m.id} value={m.id}>
                {m.code} — {m.site}
                {v ? ` (${v.code})` : ''}
              </option>
            )
          })}
        </select>
        <span className="muted small">Le plein est imputé à l'engin de cette mission.</span>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="fuel-liters">Volume (litres) *</label>
          <input id="fuel-liters" inputMode="decimal" value={form.liters} onChange={(e) => set('liters', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="fuel-amount">Montant (FCFA) *</label>
          <input
            id="fuel-amount"
            inputMode="numeric"
            value={form.amount}
            onChange={(e) => set('amount', e.target.value.replace(/[\s\u202f\u00a0]/g, ''))}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="fuel-station">Station *</label>
        <input
          id="fuel-station"
          value={form.station}
          onChange={(e) => set('station', e.target.value)}
          placeholder="Total Marcory"
          maxLength={255}
        />
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="fuel-date">Date *</label>
          <input id="fuel-date" type="date" max={today} value={form.date} onChange={(e) => set('date', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="fuel-km">Compteur (km)</label>
          <input id="fuel-km" inputMode="numeric" value={form.km} onChange={(e) => set('km', e.target.value)} />
        </div>
      </div>
      {error && (
        <div className="form-feedback is-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>
          Annuler
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Enregistrement…' : duplicate ? 'Enregistrer quand même' : 'Enregistrer le plein'}
        </button>
      </div>
    </form>
  )
}
