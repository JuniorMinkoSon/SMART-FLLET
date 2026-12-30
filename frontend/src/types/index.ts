export type UserRole = 'admin' | 'gestionnaire' | 'conducteur' | 'dg'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  driverId?: string
}

export type VehicleStatus =
  | 'disponible'
  | 'reserve'
  | 'en_mission'
  | 'controle'
  | 'maintenance'
  | 'hors_service'

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  disponible: 'Disponible',
  reserve: 'Réservé',
  en_mission: 'En mission',
  controle: 'Contrôle',
  maintenance: 'Maintenance',
  hors_service: 'Hors service',
}

/** À qui appartient l'engin : au parc propre, ou à un prestataire. */
export type VehicleOwnership = 'INTERNE' | 'EXTERNE'

/** Unité du tarif de location : un tarif sans unité ne se compare à rien. */
export type RentalRateUnit = 'JOUR' | 'HEURE'

/** Qui paie une charge d'un engin loué. */
export type ChargeBearer = 'ENTREPRISE' | 'PRESTATAIRE'

export const CHARGE_BEARER_LABELS: Record<ChargeBearer, string> = {
  ENTREPRISE: "À notre charge",
  PRESTATAIRE: 'À la charge du prestataire',
}

export const RENTAL_RATE_UNIT_LABELS: Record<RentalRateUnit, string> = {
  JOUR: 'par jour',
  HEURE: 'par heure',
}

export interface Vehicle {
  id: string
  code: string
  type: string
  name: string
  plate: string
  status: VehicleStatus
  km: number
  engineHours: number
  fuelLevel: number
  condition: 'Bon' | 'Moyen' | 'Mauvais'
  site?: string
  driverId?: string
  brand?: string
  model?: string
  manufactureYear?: number
  /** Compteurs relevés à l'entrée dans le parc. */
  initialKm: number
  initialEngineHours?: number
  /** Provenance. Un engin sans provenance déclarée appartient au parc propre. */
  ownership: VehicleOwnership
  /** Prestataire propriétaire, pour un engin externe. */
  ownerCompany?: string
  contractReference?: string
  contractStartDate?: string
  /** Fin de mise à disposition d'un engin externe. */
  contractEndDate?: string
  rentalRate?: number
  rentalRateUnit?: RentalRateUnit
  fuelPaidBy?: ChargeBearer
  maintenancePaidBy?: ChargeBearer
  /** Vrai une fois l'engin retiré du parc ; son historique reste consultable. */
  archived: boolean
  archivedAt?: string
  archiveReason?: string
  /** Compteurs relevés à la sortie du parc (retour chez le prestataire). */
  exitKm?: number
  exitEngineHours?: number
}

/**
 * Fiche saisie par le gestionnaire.
 *
 * Les compteurs d'entrée ne servent qu'à la création : ensuite, ils
 * n'avancent que par les relevés de mission.
 */
export interface VehicleInput {
  code: string
  type: string
  name: string
  plate: string
  brand: string
  model: string
  manufactureYear: string
  condition: 'BON' | 'MOYEN' | 'MAUVAIS'
  site: string
  ownership: VehicleOwnership
  ownerCompany: string
  contractReference: string
  contractStartDate: string
  contractEndDate: string
  rentalRate: string
  rentalRateUnit: RentalRateUnit
  fuelPaidBy: ChargeBearer | ''
  maintenancePaidBy: ChargeBearer | ''
  initialKm: string
  initialEngineHours: string
  fuelLevel: string
}

export interface ArchiveVehicleInput {
  reason?: string
  exitKm?: number
  exitEngineHours?: number
}

export type MissionStatus = 'affectee' | 'en_cours' | 'controle' | 'cloturee' | 'annulee'

export const MISSION_STATUS_LABELS: Record<MissionStatus, string> = {
  affectee: 'Affectée',
  en_cours: 'En cours',
  controle: 'Contrôle en attente',
  cloturee: 'Clôturée',
  annulee: 'Annulée',
}

export interface ChecklistState {
  pneus: boolean
  freins: boolean
  eclairage: boolean
  carrosserie: boolean
}

export interface CounterReading {
  km: number
  engineHours: number
  fuelLevel: number
  /**
   * Checklist du contrôle de départ ou de retour. Absente pour les missions
   * antérieures à son enregistrement : « non renseignée » n'est pas « en défaut ».
   */
  checklist?: ChecklistState
  /** Verdict du contrôle associé, s'il existe. */
  result?: InspectionResult
  anomaly?: string
  inspectorName?: string
  time: string
}

/** Relevé saisi par le conducteur au départ ou au retour (CDC §5.4). */
export interface ReadingInput {
  km: number
  engineHours: number
  fuelLevel: number
  checklist: ChecklistState
  anomaly?: string
}

export interface TimelineEvent {
  label: string
  time: string
}

export interface Mission {
  id: string
  code: string
  site: string
  client?: string
  vehicleId: string
  driverId: string
  startDate: string
  endDate: string
  budget: number
  status: MissionStatus
  /** Motif, pour une mission annulée. */
  cancelReason?: string
  departure?: CounterReading
  arrival?: CounterReading
  timeline: TimelineEvent[]
}

export interface Driver {
  id: string
  name: string
  matricule: string
  phone: string
  license: string
  /** Savoir-faire déclarés. */
  skills: string[]
  /**
   * Types d'engins que l'opérateur est habilité à conduire.
   *
   * Distinct des savoir-faire : c'est cette liste qui conditionne une
   * affectation. Vide, elle signifie « aucune habilitation déclarée » — un
   * défaut de saisie à corriger, pas une autorisation universelle.
   */
  vehicleCategories: string[]
  status: 'disponible' | 'reserve' | 'en_mission' | 'indisponible'
}

export interface FuelEntry {
  id: string
  vehicleId: string
  missionId?: string
  liters: number
  amount: number
  station?: string
  /** Compteur relevé à la pompe. */
  km?: number
  /** Date du plein (AAAA-MM-JJ), qui le range dans sa période. */
  date: string
}

/**
 * Postes de dépense du CDC (§5.5). Le carburant n'en fait pas partie : il se
 * saisit en pleins, avec les litres. Le coût d'une intervention d'atelier est
 * saisi à sa clôture : le ressaisir ici le compterait deux fois.
 */
export type ExpenseCategory = 'PEAGE' | 'LAVAGE' | 'REPARATION' | 'PIECES' | 'LOCATION' | 'AUTRE'

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'PEAGE', 'LAVAGE', 'REPARATION', 'PIECES', 'LOCATION', 'AUTRE',
]

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  PEAGE: 'Péage',
  LAVAGE: 'Lavage',
  REPARATION: 'Réparation',
  PIECES: 'Pièces',
  LOCATION: 'Location d’engin',
  AUTRE: 'Autre',
}

export interface Expense {
  id: string
  /** Toujours renseigné : une dépense est rattachée à un engin. */
  vehicleId: string
  vehicleCode?: string
  missionId?: string
  missionCode?: string
  category: ExpenseCategory
  label: string
  /** Francs CFA. */
  amount: number
  /** Date de la dépense (AAAA-MM-JJ), qui la range dans sa période. */
  date: string
  /** Numéro de facture ou de reçu. */
  reference?: string
  createdByName?: string
}

/** Saisie du formulaire, telle que tapée. */
export interface ExpenseInput {
  vehicleId: string
  missionId: string
  category: ExpenseCategory | ''
  label: string
  amount: string
  date: string
  reference: string
  /** Saisie maintenue malgré un doublon signalé. */
  confirmDuplicate?: boolean
}

/** Saisie d'un ravitaillement, telle que tapée. */
export interface FuelInput {
  missionId: string
  liters: string
  amount: string
  station: string
  km: string
  date: string
  confirmDuplicate?: boolean
}

export type AlertSeverity = 'urgent' | 'attention' | 'info'

export interface FleetAlert {
  id: string
  severity: AlertSeverity
  title: string
  detail: string
  time: string
  read: boolean
}


// ---------------------------------------------------------------------------
// Contrôles et maintenance
// ---------------------------------------------------------------------------

/** État général d'un engin, distinct de sa disponibilité. */
export type VehicleCondition = 'BON' | 'MOYEN' | 'MAUVAIS'

export type InspectionType = 'AVANT_DEPART' | 'APRES_MISSION' | 'QUOTIDIEN' | 'PERIODIQUE'

/** Trois niveaux : une anomalie mineure doit pouvoir être consignée sans immobiliser. */
export type InspectionResult = 'OK' | 'ATTENTION' | 'CRITIQUE'

export interface Inspection {
  id: string
  vehicleId: string
  vehicleCode: string
  missionId?: string
  missionCode?: string
  type: InspectionType
  tyresOk: boolean
  brakesOk: boolean
  lightsOk: boolean
  bodyworkOk: boolean
  result: InspectionResult
  anomaly?: string
  kmReading?: number
  inspectorName?: string
  createdAt: string
}

export type MaintenanceType = 'PREVENTIVE' | 'CORRECTIVE' | 'REGLEMENTAIRE'
export type MaintenanceStatus = 'PLANIFIEE' | 'EN_COURS' | 'TERMINEE' | 'ANNULEE'

export interface Maintenance {
  id: string
  vehicleId: string
  vehicleCode: string
  /** Contrôle à l'origine de l'intervention, s'il y en a un. */
  inspectionId?: string
  /** Entretien programmé à l'origine de l'intervention. */
  planId?: string
  type: MaintenanceType
  status: MaintenanceStatus
  description: string
  scheduledDate?: string
  completedDate?: string
  /** Renseigné à la clôture seulement. */
  cost?: number
  provider?: string
  kmReading?: number
  notes?: string
  createdAt: string
}

// ---------------------------------------------------------------------------
// Rapports (CDC §5.6) — réponses de /api/reports et /api/reports/costs
// ---------------------------------------------------------------------------

/** Coûts d'un engin, d'un chantier ou d'un mois : pleins, dépenses, atelier. */
export interface CostLine {
  key: string
  label: string
  detail?: string | null
  fuel: number
  expenses: number
  workshop: number
  total: number
}

/** Budget d'une mission face à son coût réel complet. */
export interface MissionCost {
  id: string
  code: string
  site?: string | null
  client?: string | null
  vehicleCode?: string | null
  /** Code serveur : AFFECTEE, EN_COURS, CONTROLE, CLOTUREE, ANNULEE. */
  status?: string | null
  startDate?: string | null
  endDate?: string | null
  budget: number
  fuel: number
  expenses: number
  total: number
  budgetRatio?: number | null
}

export interface CostReport {
  from?: string | null
  to?: string | null
  generatedAt: string
  totals: CostLine
  expensesByCategory: Partial<Record<ExpenseCategory, number>>
  byVehicle: CostLine[]
  bySite: CostLine[]
  byMonth: CostLine[]
  missions: MissionCost[]
}

/** Synthèse de flotte : l'état du parc à l'instant de la demande. */
export interface FleetReport {
  generatedAt: string
  fleet: {
    total: number
    available: number
    immobilized: number
    availabilityRate: number
    withoutDriver: number
  }
  missions: { total: number; active: number; completed: number; overdue: number; totalBudget: number }
  drivers: { total: number; available: number }
  alerts: Record<string, number>
}

/** Mission qui occupe déjà un engin ou un opérateur sur la période demandée. */
export interface BookingConflict {
  missionId: string
  missionCode: string
  site: string
  startDate: string
  endDate: string
  status: string
}

/** Disponibilité d'un engin sur une période (GET /missions/availability). */
export interface VehicleSlot {
  id: string
  code: string
  type: string
  status: string
  free: boolean
  /** Raison de l'indisponibilité ; absente si l'engin est libre. */
  reason: string | null
  conflicts: BookingConflict[]
}

/** Disponibilité d'un opérateur sur une période. L'habilitation dépend de l'engin choisi. */
export interface DriverSlot {
  id: string
  name: string
  status: string
  vehicleCategories: string[]
  free: boolean
  reason: string | null
  conflicts: BookingConflict[]
}

export interface Availability {
  start: string
  end: string
  vehicles: VehicleSlot[]
  drivers: DriverSlot[]
}
