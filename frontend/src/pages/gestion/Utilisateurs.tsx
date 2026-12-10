import { FormEvent, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Plus } from 'lucide-react'
import { useApiStore } from '@/store/apiStore'
import { Drawer, Loader, EmptyState, ErrorState, Pill } from '@/components/ui'
import type { UserRole } from '@/types'
import { ACCOUNT_ROLES, ROLE_LABELS, roleLabel, validateNewAccount } from '@/utils/roles'

interface AccountRow {
  id: string
  name: string
  email: string
  role: string
}

/** Ce que chaque profil fait sur la plateforme, dans l'ordre de la fiche de mission. */
const ROLE_SCOPES: { role: UserRole; scope: string }[] = [
  { role: 'admin', scope: 'Accès complet : comptes, configuration, suppression d’engins' },
  { role: 'gestionnaire', scope: 'Crée les missions, affecte engins et opérateurs, valide les retours' },
  { role: 'conducteur', scope: 'Sur le terrain : sa mission, départ, retour, carburant, anomalies' },
  { role: 'dg', scope: 'Consultation : tableau de bord, alertes, rapports, coûts, flotte, missions' },
]

function NewAccountForm({
  onCreated,
  onCancel,
}: {
  onCreated: (row: AccountRow) => void
  onCancel: () => void
}) {
  const apiFetch = useApiStore((s) => s.fetch)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole | ''>('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validateNewAccount({ name, email, password, role })
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const created = await apiFetch<AccountRow>('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          role: role.toUpperCase(),
        }),
      })
      onCreated(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Création impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="acc-name">Nom *</label>
        <input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="acc-email">Email *</label>
        <input
          id="acc-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="field">
        <label htmlFor="acc-password">Mot de passe provisoire *</label>
        <input
          id="acc-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
        <span className="muted small">8 caractères minimum. Communiquez-le à la personne.</span>
      </div>
      <div className="field">
        <label htmlFor="acc-role">Rôle *</label>
        <select id="acc-role" value={role} onChange={(e) => setRole(e.target.value as UserRole | '')}>
          <option value="">Choisir un rôle…</option>
          {ACCOUNT_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
        <span className="muted small">
          Un opérateur se crée depuis l’écran <Link to="/conducteurs">Conducteurs</Link>, qui enregistre
          aussi sa fiche et ses habilitations.
        </span>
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
          {saving ? 'Création…' : 'Créer le compte'}
        </button>
      </div>
    </form>
  )
}

export function Utilisateurs() {
  const apiFetch = useApiStore((s) => s.fetch)
  const [users, setUsers] = useState<AccountRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [created, setCreated] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    setError(null)
    apiFetch<AccountRow[]>('/users')
      .then((rows) => setUsers(rows ?? []))
      // Seul l'administrateur lit cette ressource : un refus du serveur est
      // affiché tel quel plutôt que traduit en liste vide, qui laisserait
      // croire qu'aucun compte n'existe.
      .catch((err) => setError(err instanceof Error ? err.message : 'Chargement impossible.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [apiFetch])

  const onCreated = (row: AccountRow) => {
    setUsers((rows) => [...rows, row])
    setFormOpen(false)
    setCreated(`Compte ${roleLabel(row.role).toLowerCase()} créé pour ${row.name} (${row.email}).`)
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Utilisateurs</h1>
          <p className="page-subtitle">Comptes et rôles de la plateforme (4 profils)</p>
        </div>
        <div className="page-head-actions">
          <button
            className="btn btn-primary"
            onClick={() => {
              setCreated(null)
              setFormOpen(true)
            }}
          >
            <Plus size={16} />
            Nouveau compte
          </button>
        </div>
      </div>

      {created && (
        <div className="notice is-success" role="status">
          {created}
        </div>
      )}

      {loading && <Loader label="Chargement des comptes…" />}

      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && users.length === 0 && (
        <EmptyState
          title="Aucun compte"
          message="Aucun utilisateur n'est enregistré sur la plateforme."
        />
      )}

      {!loading && !error && users.length > 0 && (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Email</th>
                <th>Rôle</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="strong">{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    <Pill tone="info">{roleLabel(u.role)}</Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card section" style={{ marginTop: 20 }}>
        <div className="card-title">Rôles et permissions</div>
        {ROLE_SCOPES.map(({ role, scope }) => (
          <div className="stat-row" key={role}>
            <span className="strong">{ROLE_LABELS[role]}</span>
            <span className="muted">{scope}</span>
          </div>
        ))}
      </div>

      <Drawer open={formOpen} title="Nouveau compte" onClose={() => setFormOpen(false)}>
        <NewAccountForm onCreated={onCreated} onCancel={() => setFormOpen(false)} />
      </Drawer>
    </div>
  )
}
