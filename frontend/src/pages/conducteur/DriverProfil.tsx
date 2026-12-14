import { useNavigate } from 'react-router-dom'
import { DriverLayout } from './DriverLayout'
import { useDriverData } from './useDriverData'
import { useApiStore } from '@/store/apiStore'
import { PasswordChangeForm } from '@/components/account/PasswordChangeForm'

export function DriverProfil() {
  const { user, driver } = useDriverData()
  const signOut = useApiStore((s) => s.signOut)
  const navigate = useNavigate()

  return (
    <DriverLayout title="Profil">
      <div className="card">
        <div className="stat-row">
          <span className="muted">Nom</span>
          <strong>{driver?.name ?? user?.name}</strong>
        </div>
        <div className="stat-row">
          <span className="muted">Email</span>
          <span>{user?.email}</span>
        </div>
        <div className="stat-row">
          <span className="muted">Téléphone</span>
          <span>{driver?.phone ?? '—'}</span>
        </div>
        <div className="stat-row">
          <span className="muted">Permis</span>
          <span>{driver?.license ?? '—'}</span>
        </div>
        <div className="stat-row">
          <span className="muted">Compétences</span>
          <span>{driver?.skills.join(', ') ?? '—'}</span>
        </div>
      </div>
      <div className="card">
        <div className="card-title">Mon mot de passe</div>
        <PasswordChangeForm />
      </div>
      <button
        className="btn btn-secondary btn-block"
        onClick={() => {
          signOut()
          navigate('/login')
        }}
      >
        Déconnexion
      </button>
    </DriverLayout>
  )
}
