import { ReactNode, useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { useApiStore } from '@/store/apiStore'
import { useFleetStore } from '@/store/fleetStore'
import { roleLabel } from '@/utils/roles'
import { SmartFleetLogo } from '@/components/SmartFleetLogo'
import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  Truck,
  Users,
  ClipboardList,
  Fuel,
  ClipboardCheck,
  Wrench,
  BarChart3,
  Bell,
  FileText,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  KeyRound,
  MapPin,
} from 'lucide-react'

/** Le choix de repli suit l'utilisateur d'une session à l'autre. */
const COLLAPSE_KEY = 'smartfleet.sidebar.collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    // Navigation privée ou stockage bloqué : on repart déplié.
    return false
  }
}

interface NavItem {
  to: string
  label: string
  Icon: LucideIcon
}

interface NavSection {
  title: string
  items: NavItem[]
}

const BASE_NAV: NavSection[] = [
  {
    title: 'Pilotage',
    items: [
      { to: '/dashboard', label: 'Tableau de bord', Icon: LayoutDashboard },
      { to: '/alertes', label: 'Alertes', Icon: Bell },
      { to: '/rapports', label: 'Rapports', Icon: FileText },
    ],
  },
  {
    title: 'Exploitation',
    items: [
      { to: '/missions', label: 'Missions', Icon: ClipboardList },
      { to: '/planning', label: 'Planning', Icon: CalendarDays },
      { to: '/flotte', label: 'Flotte', Icon: Truck },
      { to: '/gps', label: 'Suivi GPS', Icon: MapPin },
      { to: '/controles', label: 'Départs & retours', Icon: ClipboardCheck },
      { to: '/atelier', label: 'Atelier', Icon: Wrench },
    ],
  },
  {
    title: 'Ressources',
    items: [
      { to: '/conducteurs', label: 'Opérateurs', Icon: Users },
      { to: '/carburant', label: 'Carburant', Icon: Fuel },
      { to: '/depenses', label: 'Dépenses', Icon: BarChart3 },
      { to: '/locations', label: 'Locations', Icon: KeyRound },
    ],
  },
]

const ADMIN_SECTION: NavSection = {
  title: 'Administration',
  items: [
    { to: '/utilisateurs', label: 'Utilisateurs', Icon: Users },
    { to: '/parametres', label: 'Paramètres', Icon: Settings },
  ],
}

const GESTION_SECTION: NavSection = {
  title: 'Administration',
  items: [{ to: '/parametres', label: 'Paramètres', Icon: Settings }],
}

/**
 * Direction générale : la vue de synthèse du CDC (§5.6) et la consultation de
 * la flotte, des missions et des coûts. Les écrans d'exploitation (départs et
 * retours, atelier, opérateurs) restent aux profils qui agissent.
 */
const DG_NAV: NavSection[] = [
  BASE_NAV[0],
  {
    title: 'Consultation',
    items: [
      { to: '/missions', label: 'Missions', Icon: ClipboardList },
      { to: '/planning', label: 'Planning', Icon: CalendarDays },
      { to: '/flotte', label: 'Flotte', Icon: Truck },
      { to: '/gps', label: 'Suivi GPS', Icon: MapPin },
      { to: '/carburant', label: 'Carburant', Icon: Fuel },
      { to: '/depenses', label: 'Dépenses', Icon: BarChart3 },
      { to: '/locations', label: 'Locations', Icon: KeyRound },
    ],
  },
  GESTION_SECTION,
]

function navForRole(role: string | undefined): NavSection[] {
  if (role === 'admin') return [...BASE_NAV, ADMIN_SECTION]
  if (role === 'dg') return DG_NAV
  return [...BASE_NAV, GESTION_SECTION]
}

function Sidebar({
  isOpen,
  onClose,
  collapsed,
  onToggleCollapse,
}: {
  isOpen: boolean
  onClose: () => void
  collapsed: boolean
  onToggleCollapse: () => void
}) {
  const user = useAuthStore((s) => s.user)
  const signOut = useApiStore((s) => s.signOut)
  const navigate = useNavigate()
  const sections = navForRole(user?.role)

  const handleLogout = () => {
    signOut()
    navigate('/login')
  }

  return (
    <>
      {isOpen && <div className="sidebar-overlay is-visible" onClick={onClose} />}
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="logo-area" style={{ color: 'var(--accent)' }}>
            <SmartFleetLogo size={30} />
            <div className="logo-text">
              <div className="logo-title">SMART FLEET</div>
              <div className="logo-subtitle">Gestion de flotte</div>
            </div>
          </div>
          {/* Repli : grand écran seulement. Sur mobile la sidebar est un
              tiroir, elle se ferme au lieu de se replier. */}
          <button
            className="sidebar-collapse"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}
            title={collapsed ? 'Déplier le menu' : 'Replier le menu'}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
          <button className="sidebar-close" onClick={onClose} aria-label="Fermer le menu">
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {sections.map((section) => (
            <div key={section.title} className="nav-section">
              <div className="nav-section-title">{section.title}</div>
              <div className="nav-items">
                {section.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                    onClick={onClose}
                    /* Replié, l'icône est seule : l'infobulle native redonne
                       le libellé sans réimplémenter un tooltip. */
                    title={collapsed ? item.label : undefined}
                  >
                    <item.Icon size={18} className="nav-icon" />
                    <span className="nav-label">{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="avatar">{user?.name?.charAt(0).toUpperCase()}</div>
            <div className="sidebar-user-meta">
              <div className="name">{user?.name}</div>
              <div className="role">{roleLabel(user?.role)}</div>
            </div>
          </div>
          <button
            className="sidebar-logout"
            onClick={handleLogout}
            title={collapsed ? 'Déconnexion' : undefined}
          >
            <LogOut size={16} />
            <span className="sidebar-logout-label">Déconnexion</span>
          </button>
        </div>
      </aside>
    </>
  )
}

function Header({ title, onMenuClick }: { title: string; onMenuClick: () => void }) {
  const navigate = useNavigate()
  const unread = useFleetStore((s) => s.alerts.filter((a) => !a.read).length)

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="menu-btn" onClick={onMenuClick} aria-label="Ouvrir le menu">
          <Menu size={22} />
        </button>
        <span className="topbar-title">{title}</span>
      </div>

      <div className="topbar-right">
        <button
          className="notification-btn"
          title="Alertes"
          aria-label={`Alertes${unread ? ` (${unread} non lues)` : ''}`}
          onClick={() => navigate('/alertes')}
        >
          <Bell size={20} />
          {unread > 0 && <span className="topbar-count">{unread}</span>}
        </button>
      </div>
    </header>
  )
}

export function ProfessionalLayout({ children, title }: { children: ReactNode; title: string }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const location = useLocation()

  const toggleCollapse = () => {
    setCollapsed((v) => {
      const next = !v
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0')
      } catch {
        // Le repli reste valable pour la session même si on ne peut l'écrire.
      }
      return next
    })
  }

  const loadFleet = useFleetStore((s) => s.load)
  const fleetLoaded = useFleetStore((s) => s.loaded)
  const fleetError = useFleetStore((s) => s.error)

  // Ferme le tiroir mobile à chaque changement de page
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  /**
   * Chargement de la flotte à l'entrée dans l'espace connecté.
   *
   * Une seule fois : les écrans partagent le même magasin, et recharger à chaque
   * changement de page rejouerait quatre appels pour des données déjà en main.
   * Les écritures déclenchent leur propre rafraîchissement.
   */
  useEffect(() => {
    if (!fleetLoaded) {
      void loadFleet()
    }
  }, [fleetLoaded, loadFleet])

  return (
    <div className={`professional-layout ${collapsed ? 'is-collapsed' : ''}`}>
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
      />
      <div className="layout-main">
        <Header title={title} onMenuClick={() => setSidebarOpen((v) => !v)} />
        <main className="page-content">
          <div className="page-body">
            {/* Une panne de chargement est annoncée une fois, en tête, plutôt
                que répétée dans chaque écran vide de la page. */}
            {fleetError && (
              <div className="fleet-load-error" role="status">
                <strong>Données indisponibles.</strong> {fleetError}
                <button type="button" onClick={() => void loadFleet()}>Réessayer</button>
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
