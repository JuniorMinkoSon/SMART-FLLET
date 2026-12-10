import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, AlertTriangle } from 'lucide-react'
import { ChecklistField } from './ChecklistField'
import {
  RESULT_LABELS, SEVERITY, emptyAnswers, expectedResult, faultsOf, toChecklist, validateInspection,
} from '@/utils/checklist'
import type { ChecklistAnswers } from '@/utils/checklist'
import type { InspectionResult, InspectionType, Vehicle } from '@/types'

export interface InspectionFormValue {
  vehicleId: string
  type: InspectionType
  tyresOk: boolean
  brakesOk: boolean
  lightsOk: boolean
  bodyworkOk: boolean
  result?: InspectionResult
  anomaly?: string
  kmReading?: number
}

/** Contrôle quotidien ou périodique d'un engin, saisi par le chef de projet. */
export function InspectionForm({
  vehicles,
  onSubmit,
  onCancel,
}: {
  vehicles: Vehicle[]
  onSubmit: (value: InspectionFormValue) => Promise<void>
  onCancel: () => void
}) {
  const [vehicleId, setVehicleId] = useState('')
  const [type, setType] = useState<InspectionType>('QUOTIDIEN')
  const [km, setKm] = useState('')
  const [answers, setAnswers] = useState<ChecklistAnswers>(emptyAnswers)
  const [declared, setDeclared] = useState<InspectionResult | ''>('')
  const [anomaly, setAnomaly] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const sorted = useMemo(() => [...vehicles].sort((a, b) => a.code.localeCompare(b.code)), [vehicles])
  const computed = expectedResult(answers)
  const verdict: InspectionResult =
    declared !== '' && SEVERITY.indexOf(declared) > SEVERITY.indexOf(computed) ? declared : computed

  const pickVehicle = (id: string) => {
    setVehicleId(id)
    const v = vehicles.find((x) => x.id === id)
    setKm(v ? String(v.km) : '')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validateInspection({ vehicleId, answers, declared, anomaly, km })
    if (invalid) {
      setError(invalid)
      return
    }
    const c = toChecklist(answers)
    setSaving(true)
    setError(null)
    try {
      await onSubmit({
        vehicleId,
        type,
        tyresOk: c.pneus,
        brakesOk: c.freins,
        lightsOk: c.eclairage,
        bodyworkOk: c.carrosserie,
        result: declared || undefined,
        anomaly: anomaly.trim() || undefined,
        kmReading: km.trim() === '' ? undefined : Number(km),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="form-row">
        <div className="field">
          <label htmlFor="insp-vehicle">Engin *</label>
          <select id="insp-vehicle" value={vehicleId} onChange={(e) => pickVehicle(e.target.value)}>
            <option value="">Choisir un engin…</option>
            {sorted.map((v) => (
              <option key={v.id} value={v.id}>
                {v.code} — {v.type}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="insp-type">Contrôle</label>
          <select id="insp-type" value={type} onChange={(e) => setType(e.target.value as InspectionType)}>
            <option value="QUOTIDIEN">Quotidien</option>
            <option value="PERIODIQUE">Périodique</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="insp-km">Kilométrage relevé</label>
        <input id="insp-km" type="number" inputMode="numeric" min={0} value={km} onChange={(e) => setKm(e.target.value)} />
      </div>

      <div className="field">
        <label>Checklist d'état *</label>
        <ChecklistField value={answers} onChange={setAnswers} disabled={saving} />
      </div>

      <div className="field">
        <label htmlFor="insp-verdict">Verdict</label>
        <select
          id="insp-verdict"
          value={declared}
          onChange={(e) => setDeclared(e.target.value as InspectionResult | '')}
        >
          <option value="">Selon la checklist ({RESULT_LABELS[computed]})</option>
          {SEVERITY.filter((r) => SEVERITY.indexOf(r) > SEVERITY.indexOf(computed)).map((r) => (
            <option key={r} value={r}>
              {RESULT_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      {verdict === 'CRITIQUE' && (
        <div className="notice is-danger" role="status">
          <AlertTriangle size={16} />
          <span>Verdict bloquant : l'engin sera immobilisé et une intervention ouverte à l'atelier.</span>
        </div>
      )}

      <div className="field">
        <label htmlFor="insp-anomaly">
          {faultsOf(answers).length > 0 || verdict !== computed ? 'Défaut constaté *' : 'Observation'}
        </label>
        <textarea id="insp-anomaly" rows={3} value={anomaly} onChange={(e) => setAnomaly(e.target.value)} />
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
          {saving ? 'Enregistrement…' : 'Enregistrer le contrôle'}
        </button>
      </div>
    </form>
  )
}
