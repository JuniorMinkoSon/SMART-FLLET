import { FormEvent, useCallback, useEffect, useState } from 'react'
import { AlertCircle, Plus, Trash2 } from 'lucide-react'
import { Drawer, EmptyState, ErrorState, Loader, Modal, Pill } from '@/components/ui'
import type { PillTone } from '@/components/ui'
import { api } from '@/services/apiClient'
import { useFleetStore } from '@/store/fleetStore'
import { planInterval, planRemaining, toPlanPayload, validatePlan } from '@/utils/maintenancePlans'
import type { MaintenancePlan, PlanInput } from '@/utils/maintenancePlans'
import { formatNumber } from '@/utils/format'

const STATE: Record<MaintenancePlan['state'], { label: string; tone: PillTone }> = {
  OK: { label: 'À jour', tone: 'success' },
  BIENTOT: { label: 'Bientôt', tone: 'warning' },
  ECHU: { label: 'À faire', tone: 'danger' },
}
const EMPTY: PlanInput = { vehicleId: '', label: '', everyKm: '', everyHours: '', lastKm: '', lastHours: '' }
const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Opération impossible.')

/** Entretiens à refaire selon les compteurs : l'intervention s'ouvre seule à l'échéance. */
export function MaintenancePlans() {
  const vehicles = useFleetStore((s) => s.vehicles)
  const maintenances = useFleetStore((s) => s.maintenances)
  const refresh = useFleetStore((s) => s.refresh)
  const [plans, setPlans] = useState<MaintenancePlan[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<PlanInput | null>(null)
  const [toDelete, setToDelete] = useState<MaintenancePlan | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      setPlans(await api.get<MaintenancePlan[]>('/maintenance-plans'))
    } catch (err) {
      setLoadError(messageOf(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, maintenances])

  const act = async (send: () => Promise<unknown>, done: () => void) => {
    setBusy(true)
    setError(null)
    try {
      await send()
      done()
      await refresh()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!form) return
    const invalid = validatePlan(form)
    if (invalid) return setError(invalid)
    void act(() => api.post('/maintenance-plans', toPlanPayload(form)), () => setForm(null))
  }
  const field = (key: keyof PlanInput, label: string, placeholder = '', numeric = true) => (
    <div className="field">
      <label htmlFor={`plan-${key}`}>{label}</label>
      <input
        id={`plan-${key}`}
        inputMode={numeric ? 'numeric' : undefined}
        maxLength={numeric ? 9 : 100}
        placeholder={placeholder}
        value={form?.[key] ?? ''}
        onChange={(e) => {
          setError(null)
          setForm((f) => f && { ...f, [key]: numeric ? e.target.value.replace(/\s/g, '') : e.target.value })
        }}
      />
    </div>
  )

  if (loadError) return <ErrorState message={loadError} onRetry={load} />
  if (!plans) return <Loader label="Chargement des entretiens programmés…" />

  const vehicle = vehicles.find((v) => v.id === form?.vehicleId)
  const errorNotice = error && (
    <div className="form-feedback is-error" role="alert">
      <AlertCircle size={18} />
      <span>{error}</span>
    </div>
  )

  return (
    <div className="section">
      <div className="page-header" style={{ marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>Entretiens programmés ({plans.length})</h3>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setError(null)
            setForm(EMPTY)
          }}
        >
          <Plus size={16} /> Programmer un entretien
        </button>
      </div>

      {plans.length === 0 ? (
        <div className="card">
          <EmptyState message="Programmez les vidanges et révisions : l'intervention s'ouvre seule quand le compteur atteint l'échéance." />
        </div>
      ) : (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Engin</th><th>Entretien</th><th>Tous les</th><th>Échéance</th><th>Situation</th><th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td className="strong">{p.vehicleCode}</td>
                  <td>{p.label}</td>
                  <td>{planInterval(p)}</td>
                  <td>{planRemaining(p)}</td>
                  <td>
                    <Pill tone={STATE[p.state].tone}>{STATE[p.state].label}</Pill>
                    {p.open && <div className="muted small">Intervention ouverte</div>}
                  </td>
                  <td>
                    <button
                      className="btn btn-ghost btn-sm"
                      aria-label={`Supprimer ${p.label} de ${p.vehicleCode}`}
                      onClick={() => {
                        setError(null)
                        setToDelete(p)
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer open={form !== null} title="Programmer un entretien" onClose={() => setForm(null)}>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="plan-vehicle">Engin *</label>
            <select
              id="plan-vehicle"
              value={form?.vehicleId ?? ''}
              onChange={(e) => {
                setError(null)
                setForm((f) => f && { ...f, vehicleId: e.target.value })
              }}
            >
              <option value="">Choisir un engin…</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.code} — {v.type}</option>)}
            </select>
            {vehicle && (
              <span className="muted small">
                Compteurs actuels : {formatNumber(vehicle.km)} km, {formatNumber(vehicle.engineHours)} h
              </span>
            )}
          </div>
          {field('label', 'Entretien *', 'Vidange moteur', false)}
          <div className="form-row">
            {field('everyKm', 'Tous les (km)', '10000')}
            {field('everyHours', 'Tous les (heures moteur)', '250')}
          </div>
          <div className="form-row">
            {field('lastKm', 'Fait la dernière fois à (km)')}
            {field('lastHours', 'Fait la dernière fois à (h)')}
          </div>
          <p className="muted small">
            Le premier compteur atteint déclenche l’entretien. Sans dernier relevé, le cycle part des compteurs actuels.
          </p>
          {errorNotice}
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setForm(null)} disabled={busy}>Annuler</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Enregistrement…' : 'Programmer'}
            </button>
          </div>
        </form>
      </Drawer>

      <Modal
        open={toDelete !== null}
        title={`Ne plus programmer « ${toDelete?.label ?? ''} » ?`}
        onClose={() => setToDelete(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setToDelete(null)} disabled={busy}>Annuler</button>
            <button
              className="btn btn-danger"
              disabled={busy}
              onClick={() => toDelete && act(() => api.del(`/maintenance-plans/${toDelete.id}`), () => setToDelete(null))}
            >
              Supprimer
            </button>
          </>
        }
      >
        <p className="muted">
          L’intervention planifiée qui n’a pas commencé sera annulée. Les entretiens déjà faits restent dans l’historique.
        </p>
        {errorNotice}
      </Modal>
    </div>
  )
}
