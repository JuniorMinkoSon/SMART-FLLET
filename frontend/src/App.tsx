import { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { ProfessionalLayout } from '@/components/layout/ProfessionalLayout'
import { Landing } from '@/pages/Landing'
import { Login } from '@/pages/Login'
import { Register } from '@/pages/Register'
import { Dashboard } from '@/pages/gestion/Dashboard'
import { Flotte } from '@/pages/gestion/Flotte'
import { FicheEngin } from '@/pages/gestion/FicheEngin'
import { Missions } from '@/pages/gestion/Missions'
import { Planning } from '@/pages/gestion/Planning'
import { MissionWizard } from '@/pages/gestion/MissionWizard'
import { MissionDetail } from '@/pages/gestion/MissionDetail'
import { Controles } from '@/pages/gestion/Controles'
import { Maintenance } from '@/pages/gestion/Maintenance'
import { Conducteurs } from '@/pages/gestion/Conducteurs'
import { Carburant } from '@/pages/gestion/Carburant'
import { Depenses } from '@/pages/gestion/Depenses'
import { Alertes } from '@/pages/gestion/Alertes'
import { Rapports } from '@/pages/gestion/Rapports'
import { Utilisateurs } from '@/pages/gestion/Utilisateurs'
import { Parametres } from '@/pages/gestion/Parametres'
import { DriverHome } from '@/pages/conducteur/DriverHome'
import { DriverMission } from '@/pages/conducteur/DriverMission'
import { DriverFrais } from '@/pages/conducteur/DriverFrais'
import { DriverEngin } from '@/pages/conducteur/DriverEngin'
import { DriverProfil } from '@/pages/conducteur/DriverProfil'
import { DriverHistorique } from '@/pages/conducteur/DriverHistorique'
import { CounterForm } from '@/pages/conducteur/CounterForm'
import { UserRole } from '@/types'
import { homeFor, MANAGER_ROLES, OFFICE_ROLES } from '@/utils/roles'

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
      <ProfessionalLayout title={title}>{children}</ProfessionalLayout>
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
    </BrowserRouter>
  )
}
