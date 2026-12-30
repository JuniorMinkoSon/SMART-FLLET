import { lazy, ReactNode, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { ProfessionalLayout } from '@/components/layout/ProfessionalLayout'
import { Landing } from '@/pages/Landing'
import { Login } from '@/pages/Login'
import { UserRole } from '@/types'
import { Loader } from '@/components/ui'
import { homeFor, MANAGER_ROLES, OFFICE_ROLES } from '@/utils/roles'

// Chaque écran est chargé à sa première ouverture : un opérateur sur réseau
// mobile n'a pas à télécharger les rapports et les graphiques du bureau.
const Register = lazy(() => import('@/pages/Register').then((m) => ({ default: m.Register })))
const Dashboard = lazy(() => import('@/pages/gestion/Dashboard').then((m) => ({ default: m.Dashboard })))
const Flotte = lazy(() => import('@/pages/gestion/Flotte').then((m) => ({ default: m.Flotte })))
const FicheEngin = lazy(() => import('@/pages/gestion/FicheEngin').then((m) => ({ default: m.FicheEngin })))
const Missions = lazy(() => import('@/pages/gestion/Missions').then((m) => ({ default: m.Missions })))
const Planning = lazy(() => import('@/pages/gestion/Planning').then((m) => ({ default: m.Planning })))
const MissionWizard = lazy(() => import('@/pages/gestion/MissionWizard').then((m) => ({ default: m.MissionWizard })))
const MissionDetail = lazy(() => import('@/pages/gestion/MissionDetail').then((m) => ({ default: m.MissionDetail })))
const Controles = lazy(() => import('@/pages/gestion/Controles').then((m) => ({ default: m.Controles })))
const Maintenance = lazy(() => import('@/pages/gestion/Maintenance').then((m) => ({ default: m.Maintenance })))
const Conducteurs = lazy(() => import('@/pages/gestion/Conducteurs').then((m) => ({ default: m.Conducteurs })))
const Carburant = lazy(() => import('@/pages/gestion/Carburant').then((m) => ({ default: m.Carburant })))
const Depenses = lazy(() => import('@/pages/gestion/Depenses').then((m) => ({ default: m.Depenses })))
const Locations = lazy(() => import('@/pages/gestion/Locations').then((m) => ({ default: m.Locations })))
const Alertes = lazy(() => import('@/pages/gestion/Alertes').then((m) => ({ default: m.Alertes })))
const Rapports = lazy(() => import('@/pages/gestion/Rapports').then((m) => ({ default: m.Rapports })))
const SuiviGps = lazy(() => import('@/pages/gestion/SuiviGps').then((m) => ({ default: m.SuiviGps })))
const Utilisateurs = lazy(() => import('@/pages/gestion/Utilisateurs').then((m) => ({ default: m.Utilisateurs })))
const Parametres = lazy(() => import('@/pages/gestion/Parametres').then((m) => ({ default: m.Parametres })))
const DriverHome = lazy(() => import('@/pages/conducteur/DriverHome').then((m) => ({ default: m.DriverHome })))
const DriverMission = lazy(() => import('@/pages/conducteur/DriverMission').then((m) => ({ default: m.DriverMission })))
const DriverFrais = lazy(() => import('@/pages/conducteur/DriverFrais').then((m) => ({ default: m.DriverFrais })))
const DriverIncident = lazy(() => import('@/pages/conducteur/DriverIncident').then((m) => ({ default: m.DriverIncident })))
const DriverEngin = lazy(() => import('@/pages/conducteur/DriverEngin').then((m) => ({ default: m.DriverEngin })))
const DriverProfil = lazy(() => import('@/pages/conducteur/DriverProfil').then((m) => ({ default: m.DriverProfil })))
const DriverHistorique = lazy(() => import('@/pages/conducteur/DriverHistorique').then((m) => ({ default: m.DriverHistorique })))
const CounterForm = lazy(() => import('@/pages/conducteur/CounterForm').then((m) => ({ default: m.CounterForm })))

function RequireRole({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const user = useAuthStore((s) => s.user)
  if (!user) return <Navigate to="/login" replace />
  if (!roles.includes(user.role)) {
    return <Navigate to={homeFor(user.role)} replace />
  }
  return <>{children}</>
}

/**
 * Écran de l'espace de gestion. Par défaut réservé aux profils qui agissent
 * (administrateur, chef de projet) ; les écrans de consultation passent
 * OFFICE_ROLES pour s'ouvrir aussi à la direction générale.
 */
function Managed({
  title,
  children,
  roles = MANAGER_ROLES,
}: {
  title: string
  children: ReactNode
  roles?: UserRole[]
}) {
  return (
    <RequireRole roles={roles}>
      <ProfessionalLayout title={title}>
        <Suspense fallback={<Loader />}>{children}</Suspense>
      </ProfessionalLayout>
    </RequireRole>
  )
}

function DriverOnly({ children }: { children: ReactNode }) {
  return <RequireRole roles={['conducteur']}>{children}</RequireRole>
}

export function App() {
  // La session est restaurée depuis localStorage à l'init du store (authStore).
  const user = useAuthStore((s) => s.user)

  return (
    <BrowserRouter>
      <Suspense fallback={<Loader />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route path="/dashboard" element={<Managed title="Tableau de bord" roles={OFFICE_ROLES}><Dashboard /></Managed>} />
          <Route path="/flotte" element={<Managed title="Flotte" roles={OFFICE_ROLES}><Flotte /></Managed>} />
          <Route path="/flotte/:id" element={<Managed title="Fiche engin" roles={OFFICE_ROLES}><FicheEngin /></Managed>} />
          <Route path="/missions" element={<Managed title="Missions" roles={OFFICE_ROLES}><Missions /></Managed>} />
          <Route path="/planning" element={<Managed title="Planning" roles={OFFICE_ROLES}><Planning /></Managed>} />
          <Route path="/missions/nouvelle" element={<Managed title="Créer une mission"><MissionWizard /></Managed>} />
          <Route path="/missions/:id" element={<Managed title="Mission" roles={OFFICE_ROLES}><MissionDetail /></Managed>} />
          <Route path="/controles" element={<Managed title="Départs & retours"><Controles /></Managed>} />
          <Route path="/atelier" element={<Managed title="Atelier"><Maintenance /></Managed>} />
          <Route path="/conducteurs" element={<Managed title="Opérateurs"><Conducteurs /></Managed>} />
          <Route path="/carburant" element={<Managed title="Carburant" roles={OFFICE_ROLES}><Carburant /></Managed>} />
          <Route path="/depenses" element={<Managed title="Dépenses" roles={OFFICE_ROLES}><Depenses /></Managed>} />
          <Route path="/locations" element={<Managed title="Locations" roles={OFFICE_ROLES}><Locations /></Managed>} />
          <Route path="/gps" element={<Managed title="Suivi GPS" roles={OFFICE_ROLES}><SuiviGps /></Managed>} />
          <Route path="/alertes" element={<Managed title="Alertes" roles={OFFICE_ROLES}><Alertes /></Managed>} />
          <Route path="/rapports" element={<Managed title="Rapports" roles={OFFICE_ROLES}><Rapports /></Managed>} />
          <Route
            path="/utilisateurs"
            element={
              <RequireRole roles={['admin']}>
                <ProfessionalLayout title="Utilisateurs">
                  <Utilisateurs />
                </ProfessionalLayout>
              </RequireRole>
            }
          />
          <Route path="/parametres" element={<Managed title="Paramètres" roles={OFFICE_ROLES}><Parametres /></Managed>} />

          <Route path="/conducteur" element={<DriverOnly><DriverHome /></DriverOnly>} />
          <Route path="/conducteur/mission" element={<DriverOnly><DriverMission /></DriverOnly>} />
          <Route path="/conducteur/frais" element={<DriverOnly><DriverFrais /></DriverOnly>} />
          <Route path="/conducteur/incident" element={<DriverOnly><DriverIncident /></DriverOnly>} />
          <Route path="/conducteur/engin" element={<DriverOnly><DriverEngin /></DriverOnly>} />
          <Route path="/conducteur/depart" element={<DriverOnly><CounterForm mode="depart" /></DriverOnly>} />
          <Route path="/conducteur/retour" element={<DriverOnly><CounterForm mode="retour" /></DriverOnly>} />
          <Route path="/conducteur/historique" element={<DriverOnly><DriverHistorique /></DriverOnly>} />
          <Route path="/conducteur/profil" element={<DriverOnly><DriverProfil /></DriverOnly>} />

          <Route
            path="*"
            element={
              <Navigate
                to={!user ? '/' : homeFor(user.role)}
                replace
              />
            }
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
