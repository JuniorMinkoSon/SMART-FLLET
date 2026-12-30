import type { Driver, Expense, FuelEntry, Mission, ReadingInput, Vehicle } from '@/types'

/** Saisie de l'opérateur gardée sur le téléphone, en attente du réseau. */
export interface PendingEntry {
  id: string
  /** Ce qui attend, en clair : « Départ MS-0002 ». */
  label: string
  path: string
  body: Record<string, unknown>
  /** Date de la saisie. */
  at: string
  /** Départ ou retour : l'écran l'affiche comme fait en attendant l'envoi. */
  reading?: { kind: 'depart' | 'retour'; missionId: string; values: ReadingInput }
  /** Refus du serveur : l'opérateur doit décider. */
  error?: string
  /** Le refus signale un doublon, que l'opérateur peut confirmer. */
  duplicate?: boolean
}

/** Dernières données reçues, pour ouvrir l'application sans réseau. */
export interface DriverSnapshot {
  vehicles: Vehicle[]
  drivers: Driver[]
  missions: Mission[]
  fuelEntries: FuelEntry[]
  expenses: Expense[]
}

const queueKey = (userId: string) => `smartfleet.offline.queue.${userId}`
const snapshotKey = (userId: string) => `smartfleet.offline.data.${userId}`

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export const readQueue = (userId: string): PendingEntry[] => read<PendingEntry[]>(queueKey(userId)) ?? []

/** Lève si le téléphone refuse d'écrire : la saisie serait perdue en silence. */
export function writeQueue(userId: string, entries: PendingEntry[]) {
  if (entries.length === 0) localStorage.removeItem(queueKey(userId))
  else localStorage.setItem(queueKey(userId), JSON.stringify(entries))
}

export const readSnapshot = (userId: string) => read<DriverSnapshot>(snapshotKey(userId))

export function writeSnapshot(userId: string, data: DriverSnapshot) {
  try {
    localStorage.setItem(snapshotKey(userId), JSON.stringify(data))
  } catch {
    /* mémoire pleine ou bloquée : seule la consultation hors connexion manquera */
  }
}

export function clearSnapshot(userId: string) {
  try {
    localStorage.removeItem(snapshotKey(userId))
  } catch {
    /* stockage indisponible */
  }
}

/** Même saisie déjà en attente : un second appui ne doit pas l'envoyer deux fois. */
export function alreadyPending(queue: PendingEntry[], path: string, body: unknown): boolean {
  const key = JSON.stringify(body)
  return queue.some((e) => e.path === path && JSON.stringify(e.body) === key)
}

/**
 * Données du serveur complétées des départs et retours en attente. Sans cela,
 * un départ saisi sans réseau n'ouvrirait pas la saisie du retour.
 */
export function withPending<T extends { missions: Mission[]; vehicles: Vehicle[] }>(data: T, queue: PendingEntry[]): T {
  let { missions, vehicles } = data
  for (const { reading, at, error } of queue) {
    if (!reading || error) continue
    const { kind, missionId, values } = reading
    const mission = missions.find((m) => m.id === missionId)
    if (!mission || mission.status !== (kind === 'depart' ? 'affectee' : 'en_cours')) continue
    const saved = { ...values, time: at }
    const done: Mission = {
      ...mission,
      ...(kind === 'depart' ? { status: 'en_cours', departure: saved } : { status: 'controle', arrival: saved }),
      timeline: [
        ...mission.timeline,
        { label: `${kind === 'depart' ? 'Départ' : 'Retour'} saisi, en attente d’envoi`, time: at },
      ],
    }
    missions = missions.map((m) => (m.id === missionId ? done : m))
    vehicles = vehicles.map((v) =>
      v.id === mission.vehicleId
        ? { ...v, km: values.km, engineHours: values.engineHours, fuelLevel: values.fuelLevel }
        : v,
    )
  }
  return { ...data, missions, vehicles }
}

/**
 * Le relevé en attente est déjà sur le serveur : la réponse s'était perdue en
 * route. Le renvoyer donnerait un refus incompréhensible.
 */
export function alreadyRecorded(entry: PendingEntry, missions: Mission[]): boolean {
  if (!entry.reading) return false
  const { kind, missionId, values } = entry.reading
  const mission = missions.find((m) => m.id === missionId)
  const saved = kind === 'depart' ? mission?.departure : mission?.arrival
  return saved !== undefined && saved.km === values.km && saved.engineHours === values.engineHours
}
