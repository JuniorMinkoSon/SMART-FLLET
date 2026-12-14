import { FormEvent, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { useApiStore } from '@/store/apiStore'
import type { UserRole } from '@/types'
import { homeFor } from '@/utils/roles'
import { useAuthOptions } from '@/hooks/useAuthOptions'
import { consumeSessionExpired } from '@/store/apiStore'
import { AlertCircle, CheckCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/


/**
 * Raccourcis de saisie vers les comptes du jeu de démonstration.
 *
 * Ces comptes existent réellement en base : les boutons remplissent le
 * formulaire, la vérification reste entièrement du ressort du serveur.
 * Affichés seulement quand le serveur tourne avec son jeu d'essai : en
 * service, ils publiaient des mots de passe sur l'écran de connexion.
 */
const DEMO_ACCOUNTS = [
  { id: 'admin', name: 'Administrateur', email: 'admin@smartfleet.com', password: 'admin123' },
  { id: 'gestion', name: 'Chef de projet', email: 'gestion@smartfleet.com', password: 'gestion123' },
  { id: 'conducteur', name: 'Opérateur', email: 'conducteur@smartfleet.com', password: 'conduct123' },
  { id: 'dg', name: 'Direction générale', email: 'dg@smartfleet.com', password: 'direction123' },
]

export function Login() {
  const { setUser } = useAuthStore()
  const { fetch, setToken } = useApiStore()
  const navigate = useNavigate()
  const { registrationOpen, demo } = useAuthOptions()
  // Lu une seule fois : la marque est effacée à la lecture.
  const [expired] = useState(consumeSessionExpired)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState({ email: false, password: false })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  const emailError = !email ? 'Email requis' : !EMAIL_RE.test(email) ? 'Email invalide' : ''
  const passwordError = !password
    ? 'Mot de passe requis'
    : password.length < 6
      ? 'Au moins 6 caractères'
      : ''
  const isValid = useMemo(() => !emailError && !passwordError, [emailError, passwordError])

  const completeLogin = (user: {
    id: string; name: string; email: string; role: UserRole; driverId?: string
  }) => {
    setSuccess(true)
    setUser(user)
    setTimeout(() => navigate(homeFor(user.role)), 400)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched({ email: true, password: true })
    if (!isValid) return

    setLoading(true)
    setError('')
    try {
      const res = await fetch<{
        token?: string
        id: string
        name: string
        email: string
        role: string
        driverId?: string | null
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      })
      if (res?.token) {
        setToken(String(res.token))
        completeLogin({
          id: String(res.id),
          name: res.name,
          email: res.email,
          role: String(res.role).toLowerCase() as UserRole,
          // Rattache le compte a sa fiche conducteur : c'est ce lien qui permet
          // ensuite de retrouver ses missions et son engin.
          driverId: res.driverId ?? undefined,
        })
      } else {
        setError('Identifiants incorrects.')
      }
    } catch (err) {
      // Aucune connexion de secours : un repli sur des identifiants embarqués
      // ouvrirait l'application précisément quand le serveur ne peut plus rien
      // vérifier, et donnerait accès à des écrans sans données.
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Le serveur est injoignable. Réessayez dans un instant.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className={`login-card ${success ? 'login-success' : ''}`}>
        {/* Sortie de secours : sans elle, connexion et inscription ne se
            renvoient que l'une a l'autre — on ne peut plus revenir au site. */}
        <Link to="/" className="back-home">
          <ArrowLeft size={15} />
          Retour au site
        </Link>
        <div className="login-logo">
          <img src="/logo-smartfleet.png" alt="Smart Fleet" />
        </div>
        <p className="muted" style={{ marginBottom: 24, textAlign: 'center' }}>
          Gestion de flotte — connexion
        </p>

        {expired && !error && !success && (
          <div className="form-feedback is-error" role="status" style={{ marginBottom: 16 }}>
            <AlertCircle size={18} />
            <span>Votre session a pris fin. Reconnectez-vous pour continuer.</span>
          </div>
        )}

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <div className="input-wrap">
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                placeholder="vous@smartfleet.com"
                className={touched.email ? (emailError ? 'input-err' : 'input-ok') : ''}
                aria-invalid={touched.email && !!emailError}
              />
              {touched.email && !emailError && (
                <CheckCircle size={18} className="input-affix" style={{ color: 'var(--green)' }} />
              )}
            </div>
            {touched.email && emailError && <p className="error-text">{emailError}</p>}
          </div>

          <div className="field">
            <label htmlFor="login-password">Mot de passe</label>
            <div className="input-wrap">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                placeholder="••••••••"
                className={touched.password ? (passwordError ? 'input-err' : 'input-ok') : ''}
                aria-invalid={touched.password && !!passwordError}
              />
              <button
                type="button"
                className="input-affix"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {touched.password && passwordError && <p className="error-text">{passwordError}</p>}
          </div>

          {error && (
            <div className="form-feedback is-error" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="form-feedback is-success">
              <CheckCircle size={18} />
              <span>Connexion réussie, redirection…</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-block btn-lg"
            style={{ marginTop: 12 }}
            disabled={!isValid || loading}
          >
            {loading ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

        <p className="muted small" style={{ marginTop: 20, textAlign: 'center' }}>
          {registrationOpen ? (
            <>
              Pas de compte ? <Link to="/register" className="link">S'inscrire</Link>
            </>
          ) : (
            'Pas de compte ? Demandez-le à votre administrateur.'
          )}
        </p>

        {demo && (
          <div className="demo-accounts">
            Comptes de démonstration :
            {DEMO_ACCOUNTS.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setEmail(u.email)
                  setPassword(u.password)
                  setTouched({ email: true, password: true })
                }}
              >
                <strong>{u.name}</strong> — {u.email} / {u.password}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
