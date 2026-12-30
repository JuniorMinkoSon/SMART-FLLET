import type {
  Vehicle, Driver, Mission, FleetAlert, FuelEntry,
  VehicleStatus, MissionStatus, CounterReading, TimelineEvent, ChecklistState,
  ChargeBearer, VehicleInput, Inspection, ReadingInput,
  Expense, ExpenseCategory, ExpenseInput, FuelInput,
} from '@/types'

/**
 * Traduction des réponses du serveur vers les types de l'interface.
 *
 * Les deux côtés nomment les mêmes choses différemment : le serveur écrit les
 * énumérations en capitales (`EN_MISSION`), l'interface en minuscules
 * (`en_mission`). Cette traduction est faite ici, en un seul endroit, plutôt que
 * dans chaque écran — sinon un statut oublié quelque part produit une carte
 * vide sans erreur visible.
 *
 * Les valeurs inconnues ne sont jamais rejetées : un véhicule dont le statut
 * n'est pas reconnu reste affiché avec un état par défaut, plutôt que de
 * disparaître de la flotte sur une valeur inattendue.
 */

// ---------------------------------------------------------------------------
// Énumérations
// ---------------------------------------------------------------------------

const VEHICLE_STATUS: Record<string, VehicleStatus> = {
  DISPONIBLE: 'disponible',
  RESERVE: 'reserve',
  EN_MISSION: 'en_mission',
  CONTROLE: 'controle',
  MAINTENANCE: 'maintenance',
  HORS_SERVICE: 'hors_service',
}

export const MISSION_STATUS: Record<string, MissionStatus> = {
  AFFECTEE: 'affectee',
  EN_COURS: 'en_cours',
  CONTROLE: 'controle',
  CLOTUREE: 'cloturee',
  ANNULEE: 'annulee',
}

const DRIVER_STATUS: Record<string, Driver['status']> = {
  DISPONIBLE: 'disponible',
  RESERVE: 'reserve',
  EN_MISSION: 'en_mission',
  INDISPONIBLE: 'indisponible',
}

/** Conversion inverse, pour les valeurs envoyées au serveur. */
export function toServerVehicleStatus(status: VehicleStatus): string {
  return status.toUpperCase()
}

// ---------------------------------------------------------------------------
// Véhicule
// ---------------------------------------------------------------------------

interface VehicleDto {
  id: string
  code: string
  type: string
  name?: string | null
  plate: string
  status: string
  initialKm?: number
  km?: number
  engineHours?: number
  fuelLevel?: number
  condition?: string | null
  site?: string | null
  ownership?: string | null
  ownerCompany?: string | null
  contractEndDate?: string | null
  driverId?: string | null
  driverName?: string | null
  brand?: string | null
  model?: string | null
  manufactureYear?: number | null
  initialEngineHours?: number | null
  contractReference?: string | null
  contractStartDate?: string | null
  rentalRate?: number | null
  rentalRateUnit?: string | null
  fuelPaidBy?: string | null
  maintenancePaidBy?: string | null
  exitKm?: number | null
  exitEngineHours?: number | null
  archived?: boolean | null
  archivedAt?: string | null
  archiveReason?: string | null
}

export function toVehicle(dto: VehicleDto): Vehicle {
  return {
    id: dto.id,
    code: dto.code,
    type: dto.type,
    // Le nom d'usage n'est pas toujours saisi : le code d'inventaire prend le
    // relais pour que la ligne reste identifiable.
    name: dto.name?.trim() || dto.code,
    plate: dto.plate,
    status: VEHICLE_STATUS[dto.status] ?? 'disponible',
    km: dto.km ?? 0,
    engineHours: dto.engineHours ?? 0,
    fuelLevel: dto.fuelLevel ?? 0,
    condition: toCondition(dto.condition),
    site: dto.site ?? undefined,
    // Sans provenance déclarée, l'engin est rattaché au parc propre : c'est le
    // cas majoritaire, et le supposer externe le sortirait à tort du bilan.
    ownership: dto.ownership === 'EXTERNE' ? 'EXTERNE' : 'INTERNE',
    ownerCompany: dto.ownerCompany ?? undefined,
    contractEndDate: dto.contractEndDate ?? undefined,
    driverId: dto.driverId ?? undefined,
    brand: dto.brand ?? undefined,
    model: dto.model ?? undefined,
    manufactureYear: dto.manufactureYear ?? undefined,
    initialKm: dto.initialKm ?? 0,
    initialEngineHours: dto.initialEngineHours ?? undefined,
    contractReference: dto.contractReference ?? undefined,
    contractStartDate: dto.contractStartDate ?? undefined,
    rentalRate: dto.rentalRate ?? undefined,
    rentalRateUnit: dto.rentalRateUnit === 'HEURE' ? 'HEURE' : dto.rentalRateUnit === 'JOUR' ? 'JOUR' : undefined,
    fuelPaidBy: toChargeBearer(dto.fuelPaidBy),
    maintenancePaidBy: toChargeBearer(dto.maintenancePaidBy),
    archived: dto.archived === true,
    archivedAt: dto.archivedAt ?? undefined,
    archiveReason: dto.archiveReason ?? undefined,
    exitKm: dto.exitKm ?? undefined,
    exitEngineHours: dto.exitEngineHours ?? undefined,
  }
}

function toChargeBearer(value?: string | null): ChargeBearer | undefined {
  return value === 'ENTREPRISE' || value === 'PRESTATAIRE' ? value : undefined
}

/** Fiche vierge, pour le formulaire de création. */
export function emptyVehicleInput(): VehicleInput {
  return {
    code: '', type: 'Pelle', name: '', plate: '',
    brand: '', model: '', manufactureYear: '', condition: 'BON', site: '',
    ownership: 'INTERNE', ownerCompany: '', contractReference: '',
    contractStartDate: '', contractEndDate: '',
    rentalRate: '', rentalRateUnit: 'JOUR', fuelPaidBy: '', maintenancePaidBy: '',
    initialKm: '0', initialEngineHours: '0', fuelLevel: '100',
  }
}

/** Fiche existante remise sous forme de formulaire, pour l'édition. */
export function vehicleToInput(v: Vehicle): VehicleInput {
  return {
    code: v.code,
    type: v.type,
    // Le nom affiché retombe sur le code quand il manque : ne pas le
    // renvoyer tel quel, sinon l'édition inventerait une désignation.
    name: v.name === v.code ? '' : v.name,
    plate: v.plate,
    brand: v.brand ?? '',
    model: v.model ?? '',
    manufactureYear: v.manufactureYear != null ? String(v.manufactureYear) : '',
    condition: v.condition === 'Mauvais' ? 'MAUVAIS' : v.condition === 'Moyen' ? 'MOYEN' : 'BON',
    site: v.site ?? '',
    ownership: v.ownership,
    ownerCompany: v.ownerCompany ?? '',
    contractReference: v.contractReference ?? '',
    contractStartDate: v.contractStartDate ?? '',
    contractEndDate: v.contractEndDate ?? '',
    rentalRate: v.rentalRate != null ? String(v.rentalRate) : '',
    rentalRateUnit: v.rentalRateUnit ?? 'JOUR',
    fuelPaidBy: v.fuelPaidBy ?? '',
    maintenancePaidBy: v.maintenancePaidBy ?? '',
    initialKm: String(v.initialKm),
    initialEngineHours: String(v.initialEngineHours ?? 0),
    fuelLevel: String(v.fuelLevel),
  }
}

/** Champ texte vide -> absent : le serveur distingue « non renseigné » de « vide ». */
function text(value: string): string | null {
  const t = value.trim()
  return t === '' ? null : t
}

function num(value: string): number | null {
  if (value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * Corps envoyé au serveur.
 *
 * Les champs de location ne partent que pour un engin externe : le serveur
 * les effacerait de toute façon, mais les envoyer laisserait croire qu'ils
 * comptent. Les compteurs d'entrée ne partent qu'à la création.
 */
export function toVehiclePayload(input: VehicleInput, mode: 'create' | 'update'): Record<string, unknown> {
  const external = input.ownership === 'EXTERNE'
  const payload: Record<string, unknown> = {
    code: input.code.trim(),
    type: input.type,
    licensePlate: input.plate.trim(),
    name: text(input.name),
    brand: text(input.brand),
    model: text(input.model),
    manufactureYear: num(input.manufactureYear),
    condition: input.condition,
    site: text(input.site),
    ownership: input.ownership,
    ownerCompany: external ? text(input.ownerCompany) : null,
    contractReference: external ? text(input.contractReference) : null,
    contractStartDate: external ? text(input.contractStartDate) : null,
    contractEndDate: external ? text(input.contractEndDate) : null,
    rentalRate: external ? num(input.rentalRate) : null,
    rentalRateUnit: external && num(input.rentalRate) != null ? input.rentalRateUnit : null,
    fuelPaidBy: external && input.fuelPaidBy ? input.fuelPaidBy : null,
    maintenancePaidBy: external && input.maintenancePaidBy ? input.maintenancePaidBy : null,
  }
  if (mode === 'create') {
    payload.initialKm = num(input.initialKm) ?? 0
    payload.initialEngineHours = num(input.initialEngineHours) ?? 0
    payload.fuelLevel = num(input.fuelLevel) ?? 100
  }
  return payload
}

function toCondition(value?: string | null): Vehicle['condition'] {
  switch ((value ?? '').toLowerCase()) {
    case 'mauvais': return 'Mauvais'
    case 'moyen': return 'Moyen'
    default: return 'Bon'
  }
}

// ---------------------------------------------------------------------------
// Conducteur
// ---------------------------------------------------------------------------

interface DriverDto {
  id: string
  name: string
  matricule?: string | null
  phone?: string | null
  license?: string | null
  status: string
  skills?: string[] | null
  vehicleCategories?: string[] | null
}

export function toDriver(dto: DriverDto): Driver {
  return {
    id: dto.id,
    name: dto.name,
    // Un matricule non saisi est un défaut à corriger, pas une donnée à
    // inventer : le champ reste vide et l'écran peut le signaler.
    matricule: dto.matricule ?? '',
    phone: dto.phone ?? '',
    license: dto.license ?? '',
    skills: dto.skills ?? [],
    // Liste vide plutôt que valeur par défaut : une habilitation non déclarée
    // n'est pas une habilitation universelle.
    vehicleCategories: dto.vehicleCategories ?? [],
    status: DRIVER_STATUS[dto.status] ?? 'disponible',
  }
}

// ---------------------------------------------------------------------------
// Mission
// ---------------------------------------------------------------------------

interface MissionDto {
  id: string
  code: string
  site: string
  client?: string | null
  startDate: string
  endDate: string
  budget?: number | null
  status: string
  vehicleId: string
  driverId: string
  departureKm?: number | null
  departureEngineHours?: number | null
  departureFuel?: number | null
  arrivalKm?: number | null
  arrivalEngineHours?: number | null
  arrivalFuel?: number | null
  cancelReason?: string | null
  createdAt?: string
  updatedAt?: string
}

export function toMission(dto: MissionDto): Mission {
  const departure = toReading(dto.departureKm, dto.departureEngineHours, dto.departureFuel, dto.startDate)
  const arrival = toReading(dto.arrivalKm, dto.arrivalEngineHours, dto.arrivalFuel, dto.updatedAt)

  return {
    id: dto.id,
    code: dto.code,
    site: dto.site,
    client: dto.client ?? undefined,
    vehicleId: dto.vehicleId,
    driverId: dto.driverId,
    startDate: dto.startDate,
    endDate: dto.endDate,
    budget: dto.budget ?? 0,
    status: MISSION_STATUS[dto.status] ?? 'affectee',
    cancelReason: dto.cancelReason ?? undefined,
    departure,
    arrival,
    timeline: buildTimeline(dto, departure, arrival),
  }
}

/**
 * Un relevé n'existe que si le kilométrage a été saisi : c'est lui qui atteste
 * du passage. Sans lui, l'étape n'a pas eu lieu et le relevé reste absent
 * plutôt que rempli de zéros, qui se liraient comme des mesures.
 */
function toReading(
  km?: number | null,
  engineHours?: number | null,
  fuel?: number | null,
  time?: string,
): CounterReading | undefined {
  if (km == null) return undefined
  return {
    km,
    engineHours: engineHours ?? 0,
    fuelLevel: fuel ?? 0,
    // La checklist vient du contrôle enregistré avec le relevé : elle est
    // rattachée ensuite par attachChecks, quand les contrôles sont lisibles.
    time: time ?? '',
  }
}

/**
 * Chronologie reconstruite à partir des dates et du statut.
 *
 * Le serveur ne stocke pas de journal par mission : les étapes sont déduites de
 * ce qui a été saisi. Une étape n'apparaît que si sa trace existe.
 */
function buildTimeline(
  dto: MissionDto,
  departure?: CounterReading,
  arrival?: CounterReading,
): TimelineEvent[] {
  const events: TimelineEvent[] = []

  if (dto.createdAt) {
    events.push({ label: 'Mission créée', time: dto.createdAt })
  }
  if (departure) {
    events.push({ label: 'Départ enregistré', time: departure.time })
  }
  if (arrival) {
    events.push({ label: 'Retour enregistré', time: arrival.time })
  }
  if (dto.status === 'CLOTUREE' && dto.updatedAt) {
    events.push({ label: 'Mission clôturée', time: dto.updatedAt })
  }
  if (dto.status === 'ANNULEE' && dto.updatedAt) {
    events.push({ label: 'Mission annulée', time: dto.updatedAt })
  }
  return events
}

// ---------------------------------------------------------------------------
// Alerte
// ---------------------------------------------------------------------------

interface AlertDto {
  id: string
  severity: string
  title: string
  detail: string
  time: string
  read?: boolean
}

export function toAlert(dto: AlertDto): FleetAlert {
  return {
    id: dto.id,
    severity: (['urgent', 'attention', 'info'].includes(dto.severity)
      ? dto.severity
      : 'info') as FleetAlert['severity'],
    title: dto.title,
    detail: dto.detail,
    time: dto.time,
    // Les alertes sont dérivées de l'état de la flotte : rien n'est stocké
    // qu'on pourrait marquer comme lu côté serveur.
    read: dto.read ?? false,
  }
}

// ---------------------------------------------------------------------------
// Carburant
// ---------------------------------------------------------------------------

interface FuelEntryDto {
  id: string
  missionId?: string | null
  vehicleId?: string | null
  quantity?: number | null
  cost?: number | null
  station?: string | null
  date?: string | null
  km?: number | null
  createdAt?: string
}

export function toFuelEntry(dto: FuelEntryDto): FuelEntry {
  return {
    id: dto.id,
    vehicleId: dto.vehicleId ?? '',
    missionId: dto.missionId ?? undefined,
    date: dto.date ?? dto.createdAt ?? '',
    km: dto.km ?? undefined,
    liters: dto.quantity ?? 0,
    // Le serveur nomme ce champ « cost », l'interface « amount » : même montant,
    // deux vocabulaires.
    amount: dto.cost ?? 0,
    station: dto.station ?? undefined,
  }
}

/** Corps de requête d'un plein ; le compteur est facultatif. */
export function toFuelPayload(input: FuelInput): Record<string, unknown> {
  return {
    quantity: Number(input.liters.replace(',', '.')),
    cost: Number(input.amount),
    station: input.station.trim(),
    date: input.date,
    km: input.km.trim() === '' ? null : Number(input.km),
    ...(input.confirmDuplicate && { confirmDuplicate: true }),
  }
}

// ---------------------------------------------------------------------------
// Dépenses (CDC §5.5)
// ---------------------------------------------------------------------------

export interface ExpenseDto {
  id: string
  vehicleId: string
  vehicleCode?: string | null
  missionId?: string | null
  missionCode?: string | null
  category: string
  label: string
  amount: number
  date: string
  reference?: string | null
  createdByName?: string | null
}

export function toExpense(dto: ExpenseDto): Expense {
  return {
    id: dto.id,
    vehicleId: dto.vehicleId,
    vehicleCode: dto.vehicleCode ?? undefined,
    missionId: dto.missionId ?? undefined,
    missionCode: dto.missionCode ?? undefined,
    category: dto.category as ExpenseCategory,
    label: dto.label,
    amount: dto.amount,
    date: dto.date,
    reference: dto.reference ?? undefined,
    createdByName: dto.createdByName ?? undefined,
  }
}

/**
 * Corps de requête d'une dépense. Une dépense de mission n'envoie pas l'engin :
 * le serveur prend celui de la mission.
 */
export function toExpensePayload(input: ExpenseInput): Record<string, unknown> {
  const missionId = input.missionId || null
  return {
    vehicleId: missionId ? null : input.vehicleId,
    missionId,
    category: input.category,
    label: input.label.trim(),
    amount: Number(input.amount),
    date: input.date,
    reference: input.reference.trim() || null,
    ...(input.confirmDuplicate && { confirmDuplicate: true }),
  }
}

// ---------------------------------------------------------------------------
// Contrôles de départ et de retour (CDC §5.4)
// ---------------------------------------------------------------------------

/** Corps de requête du départ ou du retour. */
export function toReadingPayload(input: ReadingInput) {
  const anomaly = input.anomaly?.trim()
  return {
    km: input.km,
    engineHours: input.engineHours,
    fuel: input.fuelLevel,
    checklist: {
      tyresOk: input.checklist.pneus,
      brakesOk: input.checklist.freins,
      lightsOk: input.checklist.eclairage,
      bodyworkOk: input.checklist.carrosserie,
    },
    anomaly: anomaly ? anomaly : null,
  }
}

function toChecklistState(i: Inspection): ChecklistState {
  return {
    pneus: i.tyresOk,
    freins: i.brakesOk,
    eclairage: i.lightsOk,
    carrosserie: i.bodyworkOk,
  }
}

/**
 * Rattache à chaque relevé la checklist du contrôle enregistré avec lui.
 *
 * Le serveur enregistre un contrôle « avant départ » et un contrôle « retour
 * de mission » à chaque passage. Le plus récent l'emporte : un départ refusé
 * puis repris laisse deux contrôles avant départ, et seul le dernier a
 * autorisé le départ.
 */
export function attachChecks(missions: Mission[], inspections: Inspection[]): Mission[] {
  if (inspections.length === 0) return missions
  const latest = (missionId: string, type: Inspection['type']) =>
    inspections
      .filter((i) => i.missionId === missionId && i.type === type)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]

  const withCheck = (r: CounterReading | undefined, i: Inspection | undefined) =>
    r && i
      ? {
          ...r,
          checklist: toChecklistState(i),
          result: i.result,
          anomaly: i.anomaly ?? undefined,
          inspectorName: i.inspectorName ?? undefined,
          // Enregistré avec le relevé, le contrôle en porte l'heure réelle ; la
          // mission ne donne que des dates prévues.
          time: i.createdAt,
        }
      : r

  return missions.map((m) => {
    const departure = withCheck(m.departure, latest(m.id, 'AVANT_DEPART'))
    const arrival = withCheck(m.arrival, latest(m.id, 'APRES_MISSION'))
    return {
      ...m,
      departure,
      arrival,
      timeline: m.timeline.map((e) => {
        const reading = { 'Départ enregistré': departure, 'Retour enregistré': arrival }[e.label]
        return reading ? { ...e, time: reading.time } : e
      }),
    }
  })
}
