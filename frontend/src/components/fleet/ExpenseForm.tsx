import { FormEvent, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Info } from 'lucide-react'
import type { Expense, ExpenseCategory, ExpenseInput, Mission, Vehicle } from '@/types'
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from '@/types'
import { isPossibleDuplicate } from '@/utils/duplicates'
import { todayIso, validateExpense } from '@/utils/expenses'

/**
 * Saisie d'une dépense. Choisir une mission fixe l'engin : une dépense de
 * mission est toujours imputée à l'engin de cette mission.
 */
export function ExpenseForm({
  vehicles,
  missions,
  onSubmit,
  onCancel,
  field = false,
  initialMissionId = '',
}: {
  vehicles: Vehicle[]
  missions: Mission[]
  onSubmit: (input: ExpenseInput) => Promise<Expense>
  onCancel: () => void
  /** Saisie par l'opérateur : toujours sur sa mission, sans la location d'engin. */
  field?: boolean
  initialMissionId?: string
}) {
  const today = todayIso()
  const [form, setForm] = useState<ExpenseInput>({
    vehicleId: '',
    missionId: initialMissionId,
    category: '',
    label: '',
    amount: '',
    date: today,
    reference: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Doublon signalé par le serveur : le prochain envoi le confirme. */
  const [duplicate, setDuplicate] = useState(false)

  const set = <K extends keyof ExpenseInput>(key: K, value: ExpenseInput[K]) => {
    setError(null)
    setDuplicate(false)
    setForm((f) => ({ ...f, [key]: value }))
  }

  // Les missions récentes d'abord : c'est presque toujours l'une d'elles.
  const sortedMissions = useMemo(
    () => missions.filter((m) => m.status !== 'annulee').sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [missions],
  )
  const sortedVehicles = useMemo(
    () => [...vehicles].sort((a, b) => a.code.localeCompare(b.code)),
    [vehicles],
  )
  const mission = missions.find((m) => m.id === form.missionId)

  const pickMission = (id: string) => {
    const m = missions.find((x) => x.id === id)
    setError(null)
    setDuplicate(false)
    setForm((f) => ({ ...f, missionId: id, vehicleId: m ? m.vehicleId : f.vehicleId }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validateExpense(form, today)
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
        <label htmlFor="exp-mission">Mission</label>
        <select id="exp-mission" value={form.missionId} onChange={(e) => pickMission(e.target.value)}>
          <option value="">{field ? 'Choisir une mission…' : 'Hors mission'}</option>
          {sortedMissions.map((m) => {
            const v = vehicles.find((x) => x.id === m.vehicleId)
            return (
              <option key={m.id} value={m.id}>
                {m.code} — {m.site}
                {v ? ` (${v.code})` : ''}
              </option>
            )
          })}
        </select>
        <span className="muted small">
          Rattachée à une mission, la dépense entre dans son coût réel, comparé au budget.
        </span>
      </div>

      {!field && (
      <div className="field">
        <label htmlFor="exp-vehicle">Engin *</label>
        <select
          id="exp-vehicle"
          value={form.vehicleId}
          onChange={(e) => set('vehicleId', e.target.value)}
          disabled={Boolean(mission)}
        >
          <option value="">Choisir un engin…</option>
          {sortedVehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.code} — {v.type}
            </option>
          ))}
        </select>
        {mission && <span className="muted small">Engin de la mission {mission.code}.</span>}
      </div>
      )}

      <div className="form-row">
        <div className="field">
          <label htmlFor="exp-category">Type *</label>
          <select
            id="exp-category"
            value={form.category}
            onChange={(e) => set('category', e.target.value as ExpenseCategory | '')}
          >
            <option value="">Choisir…</option>
            {EXPENSE_CATEGORIES.filter((c) => !field || c !== 'LOCATION').map((c) => (
              <option key={c} value={c}>
                {EXPENSE_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="exp-date">Date *</label>
          <input
            id="exp-date"
            type="date"
            max={today}
            value={form.date}
            onChange={(e) => set('date', e.target.value)}
          />
        </div>
      </div>

      {!field && form.category === 'REPARATION' && (
        <div className="notice is-info" role="note">
          <Info size={18} aria-hidden="true" />
          <span>
            Réparation faite à l’atelier ? Son coût se saisit à la clôture de l’intervention, dans
            l’<Link to="/atelier">Atelier</Link>, et il est déjà compté. Ne le ressaisissez pas ici.
          </span>
        </div>
      )}

      {!field && form.category === 'LOCATION' && (
        <div className="notice is-info" role="note">
          <Info size={18} aria-hidden="true" />
          <span>
            Le loyer d’un engin externe se calcule sur son usage dans <Link to="/locations">Locations</Link>, qui
            crée la dépense. Ne saisissez ici qu’une location ponctuelle.
          </span>
        </div>
      )}

      <div className="field">
        <label htmlFor="exp-label">Libellé *</label>
        <input
          id="exp-label"
          value={form.label}
          onChange={(e) => set('label', e.target.value)}
          placeholder="Péage autoroute du Nord, lavage haute pression…"
          maxLength={255}
        />
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor="exp-amount">Montant (FCFA) *</label>
          <input
            id="exp-amount"
            inputMode="numeric"
            value={form.amount}
            onChange={(e) => set('amount', e.target.value.replace(/[\s\u202f\u00a0]/g, ''))}
            placeholder="2500"
          />
        </div>
        <div className="field">
          <label htmlFor="exp-reference">N° de facture ou reçu</label>
          <input
            id="exp-reference"
            value={form.reference}
            onChange={(e) => set('reference', e.target.value)}
            maxLength={100}
          />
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
          {saving ? 'Enregistrement…' : duplicate ? 'Enregistrer quand même' : 'Enregistrer la dépense'}
        </button>
      </div>
    </form>
  )
}
