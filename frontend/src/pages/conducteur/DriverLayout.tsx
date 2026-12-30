import { ReactNode, useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { Home, ListChecks, Receipt, Wrench, History, User } from 'lucide-react'
import { PendingEntries } from './PendingEntries'
import { SmartFleetLogo } from '@/components/SmartFleetLogo'
import { useFleetStore } from '@/store/fleetStore'

const NAV = [
  { to: '/conducteur', label: 'Accueil', Icon: Home, end: true },
  { to: '/conducteur/mission', label: 'Mission', Icon: ListChecks, end: false },
  { to: '/conducteur/frais', label: 'Frais', Icon: Receipt, end: false },
  { to: '/conducteur/engin', label: 'Engin', Icon: Wrench, end: false },
  { to: '/conducteur/historique', label: 'Historique', Icon: History, end: false },
  { to: '/conducteur/profil', label: 'Profil', Icon: User, end: false },
]

export function DriverLayout({ children, title }: { children: ReactNode; title?: string }) {
  const loadFleet = useFleetStore((s) => s.load)
  const fleetLoaded = useFleetStore((s) => s.loaded)

  // L'espace conducteur charge ses données comme l'espace de gestion. Ce
  // chargement n'existait que dans la mise en page de gestion : l'écran du
  // conducteur restait vide, sans mission ni engin, quelle que soit sa mission.
  useEffect(() => {
    if (!fleetLoaded) {
      void loadFleet()
    }
  }, [fleetLoaded, loadFleet])

  return (
    <div className="driver-shell">
      <div className="driver-header">
        <div className="brand" style={{ display: 'flex', alignItems: 'center' }}>
          <SmartFleetLogo />
          <span>SMART FLEET</span>
        </div>
        {title && <h1>{title}</h1>}
      </div>
      <div className="driver-content">
        <PendingEntries />
        {children}
      </div>
      <nav className="driver-nav">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            {/* L'icône est enveloppée : la pastille d'état actif se pose sur le
                span, un <svg> ne prend pas correctement un fond arrondi. */}
            <span className="icon">
              <n.Icon size={20} />
            </span>
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
