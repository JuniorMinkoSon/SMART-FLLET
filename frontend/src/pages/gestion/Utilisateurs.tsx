import { FormEvent, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Plus } from 'lucide-react'
import { useApiStore } from '@/store/apiStore'
import { useAuthStore } from '@/store/authStore'
import { Drawer, Modal, Loader, EmptyState, ErrorState, Pill } from '@/components/ui'
import type { UserRole } from '@/types'
import { ACCOUNT_ROLES, ROLE_LABELS, roleLabel, validateNewAccount } from '@/utils/roles'
import { AccountRow, accountActions, passwordError } from '@/utils/accounts'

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
          Un opérateur se crée depuis l’écran <Link to="/conducteurs">Opérateurs</Link>, qui enregistre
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

/** Nouveau mot de passe fixé par l'administrateur, à communiquer à la personne. */
function ResetPasswordForm({
  account,
  onDone,
  onCancel,
}: {
  account: AccountRow
  onDone: (row: AccountRow) => void
  onCancel: () => void
}) {
  const apiFetch = useApiStore((s) => s.fetch)
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = passwordError(password)
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const row = await apiFetch<AccountRow>(`/users/${account.id}/password`, {
        method: 'PUT',
        body: JSON.stringify({ password }),
      })
      onDone(row)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Réinitialisation impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="muted" style={{ marginBottom: 16 }}>
        {account.name} ({account.email}) devra se reconnecter avec ce mot de passe ; ses sessions
        ouvertes sont fermées. Il pourra ensuite le changer depuis son profil.
      </p>
      <div className="field">
        <label htmlFor="reset-password">Nouveau mot de passe *</label>
        <input
          id="reset-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
        <span className="muted small">8 caractères minimum. Communiquez-le à la personne.</span>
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
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </form>
  )
}

type PendingAction = { kind: 'toggle' | 'delete'; account: AccountRow }

export function Utilisateurs() {
  const apiFetch = useApiStore((s) => s.fetch)
  const [users, setUsers] = useState<AccountRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const currentUserId = useAuthStore((s) => s.user?.id)
  const [resetting, setResetting] = useState<AccountRow | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [acting, setActing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const replace = (row: AccountRow) => setUsers((rows) => rows.map((r) => (r.id === row.id ? row : r)))

  const confirmPending = async () => {
    if (!pending) return
    const { kind, account } = pending
    setActing(true)
    setActionError(null)
    try {
      if (kind === 'delete') {
        await apiFetch<void>(`/users/${account.id}`, { method: 'DELETE' })
        setUsers((rows) => rows.filter((r) => r.id !== account.id))
        setCreated(`Compte de ${account.name} supprimé.`)
      } else {
        const row = await apiFetch<AccountRow>(`/users/${account.id}/status`, {
          method: 'PUT',
          body: JSON.stringify({ enabled: !account.enabled }),
        })
        replace(row)
        setCreated(
          row.enabled
            ? `Compte de ${row.name} réactivé.`
            : `Compte de ${row.name} désactivé : il ne peut plus se connecter.`,
        )
      }
      setPending(null)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action impossible.')
    } finally {
      setActing(false)
    }
  }

  const exposed = users.filter((u) => u.enabled && u.publicPassword)

  const load = () => {
    setLoading(true)
    setError(null)
    apiFetch<AccountRow[]>('/users')
      // Triés par nom : la base ne garantit aucun ordre, et une ligne modifiée
      // changeait de place d'un chargement à l'autre.
      .then((rows) =>
        setUsers(
          (rows ?? []).slice().sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email, 'fr')),
        ),
      )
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

      {!loading && exposed.length > 0 && (
        <div className="notice is-warning" role="status">
          {exposed.length === 1 ? 'Un compte actif garde' : `${exposed.length} comptes actifs gardent`}{' '}
          le mot de passe public du jeu de démonstration : {exposed.map((u) => u.email).join(', ')}.
          Changez ces mots de passe ou désactivez ces comptes avant d’ouvrir l’application.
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
                <th>État</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const actions = accountActions(u, currentUserId, users)
                return (
                  <tr key={u.id}>
                    <td className="strong">{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <Pill tone="info">{roleLabel(u.role)}</Pill>
                    </td>
                    <td>
                      {u.enabled ? <Pill tone="success">Actif</Pill> : <Pill tone="neutral">Désactivé</Pill>}{' '}
                      {u.enabled && u.publicPassword && <Pill tone="warning">Mot de passe public</Pill>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        {actions.canReset && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setCreated(null)
                              setResetting(u)
                            }}
                          >
                            Mot de passe
                          </button>
                        )}
                        {actions.canToggle && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setActionError(null)
                              setPending({ kind: 'toggle', account: u })
                            }}
                          >
                            {u.enabled ? 'Désactiver' : 'Réactiver'}
                          </button>
                        )}
                        {actions.canDelete && (
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => {
                              setActionError(null)
                              setPending({ kind: 'delete', account: u })
                            }}
                          >
                            Supprimer
                          </button>
                        )}
                        {actions.reason && <span className="muted small">{actions.reason}</span>}
                      </div>
                    </td>
                  </tr>
                )
              })}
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

      <Drawer open={resetting !== null} title="Nouveau mot de passe" onClose={() => setResetting(null)}>
        {resetting && (
          <ResetPasswordForm
            account={resetting}
            onCancel={() => setResetting(null)}
            onDone={(row) => {
              replace(row)
              setResetting(null)
              setCreated(`Mot de passe de ${row.name} changé. Communiquez-le à la personne.`)
            }}
          />
        )}
      </Drawer>

      <Modal
        open={pending !== null}
        title={
          pending?.kind === 'delete'
            ? 'Supprimer ce compte ?'
            : pending?.account.enabled
              ? 'Désactiver ce compte ?'
              : 'Réactiver ce compte ?'
        }
        onClose={() => !acting && setPending(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setPending(null)} disabled={acting}>
              Annuler
            </button>
            <button
              className={`btn ${pending?.kind === 'delete' ? 'btn-danger' : 'btn-primary'}`}
              onClick={confirmPending}
              disabled={acting}
            >
              {acting
                ? 'Envoi…'
                : pending?.kind === 'delete'
                  ? 'Supprimer'
                  : pending?.account.enabled
                    ? 'Désactiver'
                    : 'Réactiver'}
            </button>
          </>
        }
      >
        {pending && (
          <p className="muted">
            {pending.kind === 'delete'
              ? `Le compte de ${pending.account.name} (${pending.account.email}) sera supprimé. ` +
                'Un compte qui a déjà des missions, pleins, contrôles ou dépenses ne peut pas l’être : ' +
                'désactivez-le.'
              : pending.account.enabled
                ? `${pending.account.name} ne pourra plus se connecter et ses sessions ouvertes seront ` +
                  'fermées. Son historique est conservé.'
                : `${pending.account.name} pourra de nouveau se connecter.`}
          </p>
        )}
        {actionError && (
          <div className="form-feedback is-error" role="alert" style={{ marginTop: 12 }}>
            <AlertCircle size={18} />
            <span>{actionError}</span>
          </div>
        )}
      </Modal>
    </div>
  )
}
