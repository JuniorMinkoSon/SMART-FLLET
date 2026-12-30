import { FormEvent, useState } from 'react'
import { AlertCircle, CheckCircle } from 'lucide-react'
import { useApiStore } from '@/store/apiStore'
import { validatePasswordChange } from '@/utils/accounts'

/**
 * Changement de son propre mot de passe, pour tous les profils.
 *
 * Aucun écran ne le permettait : un mot de passe provisoire communiqué par
 * l'administrateur, ou celui d'un compte de démonstration, restait en place.
 * Le serveur ferme les autres sessions du compte ; celle-ci reste ouverte.
 */
export function PasswordChangeForm() {
  const apiFetch = useApiStore((s) => s.fetch)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validatePasswordChange({ current, next, confirm })
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError(null)
    setDone(false)
    try {
      await apiFetch<void>('/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      setCurrent('')
      setNext('')
      setConfirm('')
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Changement impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="pw-current">Mot de passe actuel</label>
        <input
          id="pw-current"
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
        />
      </div>
      <div className="field">
        <label htmlFor="pw-next">Nouveau mot de passe</label>
        <input
          id="pw-next"
          type="password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          autoComplete="new-password"
        />
        <span className="muted small">8 caractères minimum.</span>
      </div>
      <div className="field">
        <label htmlFor="pw-confirm">Nouveau mot de passe, une seconde fois</label>
        <input
          id="pw-confirm"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
        />
      </div>

      {error && (
        <div className="form-feedback is-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}
      {done && (
        <div className="form-feedback is-success" role="status">
          <CheckCircle size={18} />
          <span>Mot de passe changé. Vos autres sessions ont été fermées.</span>
        </div>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Enregistrement…' : 'Changer le mot de passe'}
        </button>
      </div>
    </form>
  )
}
