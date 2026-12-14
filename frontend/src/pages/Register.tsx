import { FormEvent, useMemo, useState } from 'react'
import { VEHICLE_TYPES } from '@/data/vehicleTypes'
import { Link, useNavigate } from 'react-router-dom'
import { useApiStore } from '@/store/apiStore'
import { useAuthStore } from '@/store/authStore'
import type { UserRole } from '@/types'
import { homeFor } from '@/utils/roles'
import { useAuthOptions } from '@/hooks/useAuthOptions'
import { AlertCircle, CheckCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function Register() {
  const { fetch, setToken } = useApiStore()
  const { setUser } = useAuthStore()
  const navigate = useNavigate()
  const { registrationOpen, loaded } = useAuthOptions()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [license, setLicense] = useState('C')
  // Engins conduits : sans habilitation, le compte existe mais n'est proposé
  // sur aucune affectation.
  const [categories, setCategories] = useState<string[]>([])
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState({ name: false, email: false, password: false })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  const nameError = !name ? 'Nom requis' : name.length < 2 ? 'Au moins 2 caractères' : ''
  const emailError = !email ? 'Email requis' : !EMAIL_RE.test(email) ? 'Email invalide' : ''
  const passwordError = !password
    ? 'Mot de passe requis'
    : password.length < 8
      ? 'Au moins 8 caractères'
      : ''
  const isValid = useMemo(
    () => !nameError && !emailError && !passwordError,
    [nameError, emailError, passwordError]
  )

  const complete = (user: { id: string; name: string; email: string; role: UserRole }) => {
    setSuccess(true)
    setUser(user)
    setTimeout(() => navigate(homeFor(user.role)), 500)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched({ name: true, email: true, password: true })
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
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email: email.trim(),
          password,
          phone,
          licenseType: license,
          vehicleCategories: categories,
        }),
      })
      if (res?.token) {
        setToken(String(res.token))
        complete({
          id: String(res.id),
          name: res.name,
          email: res.email,
          role: String(res.role).toLowerCase() as UserRole,
        })
      } else {
        setError("Le compte n'a pas pu être créé. Réessayez.")
      }
    } catch (err) {
      // Aucune session de secours : ouvrir l'application sans compte réel
      // donnerait accès à des écrans vides, et le compte n'existerait nulle
      // part — ni pour recevoir une mission, ni pour se reconnecter.
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Le serveur est injoignable. Réessayez dans un instant.'
      )
    } finally {
      setLoading(false)
    }
  }

  if (loaded && !registrationOpen) {
    return (
      <div className="login-page">
        <div className="login-card">
          <Link to="/" className="back-home">
            <ArrowLeft size={15} />
            Retour au site
          </Link>
          <div className="login-logo">
            <img src="/logo-smartfleet.png" alt="Smart Fleet" />
          </div>
          <p style={{ margin: '8px 0 16px', textAlign: 'center' }}>
            L’inscription en ligne est fermée.
          </p>
          <p className="muted" style={{ marginBottom: 24, textAlign: 'center' }}>
            Votre compte est créé par votre administrateur ou, pour un opérateur, par votre chef de
            projet. Il vous communique votre identifiant et un mot de passe provisoire.
          </p>
          <Link to="/login" className="btn btn-primary btn-block">
            Se connecter
          </Link>
        </div>
      </div>
    )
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
          Créer un compte
        </p>

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="reg-name">Nom</label>
            <input
              id="reg-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              placeholder="Votre nom"
              className={touched.name ? (nameError ? 'input-err' : 'input-ok') : ''}
              aria-invalid={touched.name && !!nameError}
            />
            {touched.name && nameError && <p className="error-text">{nameError}</p>}
          </div>

          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              placeholder="vous@smartfleet.com"
              className={touched.email ? (emailError ? 'input-err' : 'input-ok') : ''}
              aria-invalid={touched.email && !!emailError}
            />
            {touched.email && emailError && <p className="error-text">{emailError}</p>}
          </div>

          <div className="field">
            <label htmlFor="reg-password">Mot de passe</label>
            <div className="input-wrap">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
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

          {/* L'inscription en libre-service crée toujours un compte opérateur :
              le serveur ignore tout autre rôle. Les comptes chef de projet,
              direction et administrateur sont créés par l'administrateur. */}
          <p className="muted small">
            Ce formulaire crée un compte <strong>opérateur</strong>. Les comptes chef de projet,
            direction générale et administrateur sont créés par l'administrateur.
          </p>

          {/* L'opérateur déclare ce qu'il conduit : c'est cette information qui
              permettra au chef de projet de le proposer sur une mission. */}
          <div className="field">
            <label htmlFor="reg-phone">Téléphone</label>
            <input
              id="reg-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+225 07 00 00 00"
            />
          </div>

          <div className="field">
            <label htmlFor="reg-license">Permis</label>
            <select
              id="reg-license"
              value={license}
              onChange={(e) => setLicense(e.target.value)}
            >
              {['B', 'C', 'CE', 'D'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Engins que vous conduisez</label>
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
                Sélectionnez au moins un engin : sans cela, aucune mission
                ne pourra vous être affectée.
              </p>
            )}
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
              <span>Compte créé, redirection…</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-block btn-lg"
            style={{ marginTop: 12 }}
            disabled={!isValid || loading || categories.length === 0}
          >
            {loading ? 'Création…' : "S'inscrire"}
          </button>
        </form>

        <p className="muted small" style={{ marginTop: 20, textAlign: 'center' }}>
          Déjà un compte ? <Link to="/login" className="link">Se connecter</Link>
        </p>
      </div>
    </div>
  )
}
