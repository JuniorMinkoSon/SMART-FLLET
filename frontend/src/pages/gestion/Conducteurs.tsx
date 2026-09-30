import { FormEvent, useMemo, useState } from 'react'
import { VEHICLE_TYPES } from '@/data/vehicleTypes'
import { useFleetStore } from '@/store/fleetStore'
import { Blank, Chips, Drawer, Modal, Panel, SearchField, Toolbar } from '@/components/ui'
import { Plus, Users } from 'lucide-react'
import type { Driver } from '@/types'
import './Conducteurs.css'

/**
 * Apparence d'un statut.
 *
 * Chaque statut porte sa couleur : le liseré et la pastille se lisent de loin,
 * ce que sept colonnes de texte noir ne permettaient pas.
 */
const STATUS_STYLE: Record<
  Driver['status'],
  { label: string; accent: string; ink: string; soft: string; wash: string }
> = {
  disponible:   { label: 'Disponible',   accent: 'var(--green)',   ink: 'var(--green-dark)',   soft: 'var(--green-light)',   wash: 'rgba(22, 163, 74, 0.06)' },
  reserve:      { label: 'Réservé',      accent: 'var(--blue)',    ink: 'var(--blue-dark)',    soft: 'var(--blue-light)',    wash: 'rgba(37, 99, 235, 0.06)' },
  en_mission:   { label: 'En mission',   accent: 'var(--accent)',  ink: 'var(--accent-dark)',  soft: 'var(--accent-light)',  wash: 'rgba(204, 71, 3, 0.06)' },
  indisponible: { label: 'Indisponible', accent: 'var(--neutral-dark)', ink: 'var(--neutral-dark)', soft: 'var(--neutral-light)', wash: 'rgba(86, 101, 124, 0.06)' },
}

/**
 * Palette des pastilles : teintes de chantier, jamais de gris pâle.
 * Elle reste en valeurs littérales — ce sont des couleurs d'identité, pas des
 * couleurs de sens : elles ne doivent pas suivre un changement de thème.
 */
const AVATAR_COLORS = ['#0f2742', '#b45309', '#155e75', '#7c2d12', '#3f6212', '#5b21b6', '#9f1239']

/**
 * Couleur stable pour une personne.
 *
 * Dérivée du nom plutôt que de l'index : la pastille de quelqu'un ne change
 * pas quand un collègue est ajouté au-dessus dans la liste.
 */
function avatarColor(name: string): string {
  let sum = 0
  for (let i = 0; i < name.length; i += 1) sum = (sum * 31 + name.charCodeAt(i)) % 100000
  return AVATAR_COLORS[sum % AVATAR_COLORS.length]
}

/** Deux lettres au plus : au-delà, la pastille devient illisible. */
function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

type Filter = 'tous' | Driver['status'] | 'sans_habilitation'

export function Conducteurs() {
  const { drivers, addDriver, resetDriverPassword } = useFleetStore()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('tous')
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState({ name: '', matricule: '', phone: '', license: 'C' })
  // Types d'engins que l'opérateur est habilité à conduire. Sans au moins une
  // habilitation, il ne pourra être affecté à aucune mission — le formulaire
  // doit donc le demander, pas le supposer.
  const [categories, setCategories] = useState<string[]>([])
  const [password, setPassword] = useState('')
  const [resetting, setResetting] = useState<string | null>(null)
  // Le mot de passe appliqué, affiché une seule fois après création : il est
  // haché côté serveur et ne pourra plus être relu.
  const [credentials, setCredentials] = useState<
    { name: string; email: string; password: string; generated: boolean } | null
  >(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const email = `${form.matricule || form.name.toLowerCase().replace(/\s+/g, '.')}@smartfleet.local`
    const result = await addDriver({
      name: form.name,
      matricule: form.matricule,
      phone: form.phone,
      license: form.license,
      skills: categories,
      vehicleCategories: categories,
      status: 'disponible',
      password: password || undefined,
    })

    if (!result) return

    setAddOpen(false)
    setCredentials({
      name: form.name,
      email,
      password: result.password,
      generated: result.generated,
    })
    setForm({ name: '', matricule: '', phone: '', license: 'C' })
    setCategories([])
    setPassword('')
  }

  /** Nombre de conducteurs par filtre, affiché sur les puces. */
  const counts = useMemo(() => ({
    tous: drivers.length,
    disponible: drivers.filter((d) => d.status === 'disponible').length,
    en_mission: drivers.filter((d) => d.status === 'en_mission').length,
    sans_habilitation: drivers.filter((d) => d.vehicleCategories.length === 0).length,
  }), [drivers])

  /**
   * Recherche sur le nom, le matricule et les habilitations : on cherche
   * autant « qui conduit une pelle » que « où est Awa ».
   */
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return drivers.filter((d) => {
      const matchesFilter =
        filter === 'tous' ? true
        : filter === 'sans_habilitation' ? d.vehicleCategories.length === 0
        : d.status === filter
      if (!matchesFilter) return false
      if (!q) return true
      return (
        d.name.toLowerCase().includes(q) ||
        d.matricule.toLowerCase().includes(q) ||
        d.vehicleCategories.some((c) => c.toLowerCase().includes(q))
      )
    })
  }, [drivers, query, filter])

  const resetPasswordFor = async (d: Driver) => {
    setResetting(d.id)
    const pwd = await resetDriverPassword(d.id)
    setResetting(null)
    if (pwd) {
      setCredentials({
        name: d.name,
        email: `${d.matricule || d.name.toLowerCase().replace(/\s+/g, '.')}@smartfleet.local`,
        password: pwd,
        generated: true,
      })
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Conducteurs</h1>
          <div className="page-head-sub">
            {drivers.length} conducteur{drivers.length > 1 ? 's' : ''}
            {counts.sans_habilitation > 0 && (
              <> · <span className="error-text">
                {counts.sans_habilitation} sans habilitation
              </span></>
            )}
          </div>
        </div>
        <div className="page-head-actions">
          <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Plus size={16} />
            Ajouter un conducteur
          </button>
        </div>
      </div>

      {drivers.length === 0 ? (
        <Panel>
          <Blank
            Icon={Users}
            title="Aucun conducteur"
            text="Ajoutez un conducteur pour commencer."
            action={
              <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
                <Plus size={16} />
                Ajouter un conducteur
              </button>
            }
          />
        </Panel>
      ) : (
        <>
          {/* Barre d'outils partagée : la page utilisait sa propre recherche et
              ses propres pastilles, qui divergeaient du reste de l'application. */}
          <Toolbar>
            <SearchField
              value={query}
              onChange={setQuery}
              label="Rechercher un conducteur"
              placeholder="Nom, matricule ou engin…"
            />
          </Toolbar>

          <Toolbar>
            <Chips
              value={filter}
              onChange={setFilter}
              label="Filtrer les conducteurs"
              options={[
                { value: 'tous', label: 'Tous', count: counts.tous },
                { value: 'disponible', label: 'Disponibles', count: counts.disponible },
                { value: 'en_mission', label: 'En mission', count: counts.en_mission },
                {
                  value: 'sans_habilitation',
                  label: 'Sans habilitation',
                  count: counts.sans_habilitation,
                },
              ]}
            />
          </Toolbar>

          {visible.length === 0 ? (
            <Panel>
              <Blank
                Icon={Users}
                title="Aucun résultat"
                text="Aucun conducteur ne correspond à cette recherche."
                action={
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      setQuery('')
                      setFilter('tous')
                    }}
                  >
                    Réinitialiser les filtres
                  </button>
                }
              />
            </Panel>
          ) : (
            <div className="crew-grid">
              {visible.map((d, i) => {
                const style = STATUS_STYLE[d.status]
                const blocked = d.vehicleCategories.length === 0
                return (
                  <article
                    key={d.id}
                    className={`crew-card${blocked ? ' is-blocked' : ''}`}
                    style={{
                      // Le retard d'entrée et les couleurs de la carte passent
                      // par des variables : le CSS reste une feuille, sans
                      // règle générée par personne.
                      ['--i' as string]: i,
                      ['--crew-accent' as string]: blocked ? 'var(--red)' : style.accent,
                      ['--crew-ink' as string]: blocked ? 'var(--red-dark)' : style.ink,
                      ['--crew-soft' as string]: blocked ? 'var(--red-light)' : style.soft,
                      ['--crew-wash' as string]: blocked ? 'rgba(220, 38, 38, 0.06)' : style.wash,
                      ['--avatar' as string]: avatarColor(d.name),
                    } as React.CSSProperties}
                  >
                    <div className="crew-head">
                      <div className="crew-avatar" aria-hidden="true">{initials(d.name)}</div>
                      <div className="crew-identity">
                        <div className="crew-name" title={d.name}>{d.name}</div>
                        <div className="crew-meta">{d.matricule || 'matricule à renseigner'}</div>
                      </div>
                      <span className="crew-status">{style.label}</span>
                    </div>

                    <div className="crew-skills">
                      {blocked ? (
                        <span className="crew-skill is-missing">
                          Aucune habilitation — non affectable
                        </span>
                      ) : (
                        d.vehicleCategories.map((c) => (
                          <span key={c} className="crew-skill">{c}</span>
                        ))
                      )}
                    </div>

                    <div className="crew-foot">
                      <span className="crew-contact">
                        {d.phone || '—'}
                        {d.license && <span className="lic">Permis {d.license}</span>}
                      </span>
                      {/* Les mots de passe sont hachés : impossible de relire
                          l'existant. Réinitialiser est le seul moyen de rendre
                          l'accès — le nouveau s'affiche une fois. */}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={resetting === d.id}
                        onClick={() => resetPasswordFor(d)}
                      >
                        {resetting === d.id ? '…' : 'Réinitialiser'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}

      <Drawer open={addOpen} title="Ajouter un conducteur" onClose={() => setAddOpen(false)}>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="drv-name">Nom</label>
            <input
              id="drv-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="drv-matricule">Matricule</label>
            <input
              id="drv-matricule"
              value={form.matricule}
              onChange={(e) => setForm({ ...form, matricule: e.target.value })}
              placeholder="GS-OP-007"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="drv-phone">Téléphone</label>
            <input
              id="drv-phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="drv-license">Permis</label>
            <select
              id="drv-license"
              value={form.license}
              onChange={(e) => setForm({ ...form, license: e.target.value })}
            >
              {['B', 'C', 'CE', 'D'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="drv-password">Mot de passe initial</label>
            <input
              id="drv-password"
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Laisser vide pour en générer un"
            />
            {/* Le mot de passe n'est lisible qu'une fois : il est haché à
                l'enregistrement. Le laisser vide en fait générer un, affiché
                juste après la création. */}
            <p className="muted small">
              Il ne sera affiché qu'une seule fois, juste après la création.
            </p>
          </div>

          <div className="field">
            <label>Engins habilités</label>
            {/* Sans habilitation, l'opérateur n'apparaît sur aucune mission :
                le champ est requis, pas optionnel. */}
            <div className="checkbox-grid">
              {VEHICLE_TYPES.map((t) => (
                <label key={t} className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={categories.includes(t)}
                    onChange={(e) =>
                      setCategories((prev) =>
                        e.target.checked ? [...prev, t] : prev.filter((c) => c !== t)
                      )
                    }
                  />
                  <span>{t}</span>
                </label>
              ))}
            </div>
            {categories.length === 0 && (
              <p className="error-text">
                Sélectionnez au moins un type d'engin : sans habilitation,
                l'opérateur ne pourra être affecté à aucune mission.
              </p>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary" disabled={categories.length === 0}>
              Créer
            </button>
          </div>
        </form>
      </Drawer>

      {/* Identifiants du compte créé.
          Affichés une seule fois : le mot de passe est haché à l'enregistrement
          et ne pourra plus être relu. La fenêtre insiste donc sur la copie. */}
      {credentials && (
        <Modal
          open
          title="Compte créé — notez le mot de passe"
          onClose={() => setCredentials(null)}
        >
          <p style={{ marginBottom: 16 }}>
            Le compte de <strong>{credentials.name}</strong> est actif. Transmettez-lui
            ces identifiants : <strong>le mot de passe ne sera plus affiché</strong>.
          </p>

          <div className="credentials-box">
            <div>
              <span className="credentials-label">Identifiant</span>
              <code>{credentials.email}</code>
            </div>
            <div>
              <span className="credentials-label">Mot de passe</span>
              <code>{credentials.password}</code>
            </div>
          </div>

          {credentials.generated && (
            <p className="muted small" style={{ marginTop: 12 }}>
              Ce mot de passe a été généré automatiquement.
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                navigator.clipboard?.writeText(
                  `Identifiant : ${credentials.email}
Mot de passe : ${credentials.password}`
                )
              }
            >
              Copier
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setCredentials(null)}>
              J'ai noté
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
