import { dayOf, isOpen } from '@/utils/booking'
import { Link } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { useFleetStore } from '@/store/fleetStore'
import { KPICard, MissionBadge } from '@/components/ui'
import { FleetChart } from '@/components/FleetChart'
import { formatFCFA } from '@/utils/format'
import { monthKey, monthLabel, periodCosts, todayIso } from '@/utils/expenses'
import { isRentalEndingSoon } from '@/utils/contracts'
import { UserRole, VEHICLE_STATUS_LABELS, VehicleStatus } from '@/types'
import { useCanManage } from '@/hooks/useCanManage'
import { AlertCircle, Wrench, Clock } from 'lucide-react'

const DASHBOARD_VIEW: Record<UserRole, string> = {
  admin: 'Vue administrateur',
  gestionnaire: 'Vue chef de projet',
  dg: 'Vue direction générale',
  conducteur: 'Vue opérateur',
}

export function Dashboard() {
  const user = useAuthStore((s) => s.user)
  const canAct = useCanManage()
  const { vehicles, missions, expenses, fuelEntries, maintenances } = useFleetStore()

  const count = (status: VehicleStatus) => vehicles.filter((v) => v.status === status).length
  const disponibles = count('disponible')
  const enMission = count('en_mission')
  const maintenance = count('maintenance') + count('hors_service')
  const retoursAControler = missions.filter((m) => m.status === 'controle').length
  const enginsAction = count('maintenance') + count('hors_service') + count('controle')
  // Le décompte testait un champ que le serveur ne renseignait jamais : il
  // affichait toujours zéro, y compris avec des locations échues.
  const contratsExpirant = vehicles.filter((v) => isRentalEndingSoon(v)).length

  // Coûts du mois en cours : pleins, dépenses saisies et clôtures d'atelier.
  // Le bloc additionnait auparavant tous les pleins depuis l'origine sous
  // l'étiquette du mois, et présentait la somme des budgets comme un coût.
  const month = monthKey(todayIso())
  const monthCosts = periodCosts({ expenses, fuelEntries, maintenances }, month)

  const today = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  // Celles qui roulent, attendent un contrôle ou devaient être parties : pas
  // les réservations à venir, qui sont au planning.
  const dayMissions = missions.filter((m) => isOpen(m) && dayOf(m.startDate) <= todayIso()).slice(0, 5)

  const parcStatuses: VehicleStatus[] = ['disponible', 'reserve', 'en_mission', 'controle', 'maintenance', 'hors_service']

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Bonjour, {user?.name}</h1>
          <p className="page-subtitle">
            {DASHBOARD_VIEW[user?.role ?? 'gestionnaire']} · état de la flotte
            au {today}
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        <KPICard value={vehicles.length} label="Engins" />
        <KPICard value={disponibles} label="Disponibles" />
        <KPICard value={enMission} label="En mission" />
        <KPICard value={maintenance} label="Maintenance / Panne" />
      </div>

      <div className="card section">
        <div className="card-title">Actions à traiter</div>
        <div className="stat-row">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={20} color="var(--red)" /> <strong>{retoursAControler}</strong> retour(s) à contrôler
          </span>
          {canAct && (
            <Link to="/controles" className="link-btn">
              Traiter
            </Link>
          )}
        </div>
        <div className="stat-row">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Wrench size={20} color="var(--orange)" /> <strong>{enginsAction}</strong> engin(s) nécessitent une action
          </span>
          <Link to="/flotte" className="link-btn">
            Voir
          </Link>
        </div>
        <div className="stat-row">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={20} color="var(--yellow)" /> <strong>{contratsExpirant}</strong> contrat(s) externe(s) arrivent à échéance
          </span>
          <Link to="/flotte" className="link-btn">
            Voir
          </Link>
        </div>
      </div>

      <div className="card section">
        <div className="card-title">État du parc (Graphique)</div>
        <FleetChart data={parcStatuses.map(s => ({ status: VEHICLE_STATUS_LABELS[s], count: count(s) }))} />
      </div>

      <div className="grid-2 section">
        <div className="card">
          <div className="card-title">État du parc (Détail)</div>
          {parcStatuses.map((s) => (
            <div className="stat-row" key={s}>
              <span>{VEHICLE_STATUS_LABELS[s]}</span>
              <strong>{count(s)}</strong>
            </div>
          ))}
        </div>
        <div className="card">
          <div className="card-title">Missions du jour</div>
          {dayMissions.length === 0 && <p className="muted">Aucune mission aujourd'hui.</p>}
          {dayMissions.map((m) => (
            <div className="stat-row" key={m.id}>
              <span>
                <strong>{m.site.replace('Chantier ', '')}</strong>{' '}
                <span className="muted small">{m.code}</span>
              </span>
              <MissionBadge status={m.status} />
            </div>
          ))}
          <div style={{ marginTop: 12 }}>
            <Link to="/missions" className="link-btn">
              Voir missions →
            </Link>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Coûts — {monthLabel(month)}</div>
        <div className="kpi-grid" style={{ marginBottom: 0 }}>
          <div>
            <div className="kpi-value" style={{ fontSize: 20 }}>{formatFCFA(monthCosts.fuel)}</div>
            <div className="kpi-label">Carburant</div>
          </div>
          <div>
            <div className="kpi-value" style={{ fontSize: 20 }}>{formatFCFA(monthCosts.expenses)}</div>
            <div className="kpi-label">Dépenses</div>
          </div>
          <div>
            <div className="kpi-value" style={{ fontSize: 20 }}>{formatFCFA(monthCosts.workshop)}</div>
            <div className="kpi-label">Atelier</div>
          </div>
          <div>
            <div className="kpi-value" style={{ fontSize: 20 }}>{formatFCFA(monthCosts.total)}</div>
            <div className="kpi-label">Coût d’exploitation</div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <Link to="/depenses" className="link-btn">
            Détail des coûts →
          </Link>
        </div>
      </div>
    </div>
  )
}
