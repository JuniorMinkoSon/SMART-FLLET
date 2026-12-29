import type { DriverSlot, Mission, VehicleSlot } from '@/types'
import type { ConflictDetail } from '@/services/apiClient'
import { formatPeriod } from './format'

/*
 * Réservations : dates de mission, habilitations, planning et mission du jour
 * de l'opérateur. Les dates de mission sont des jours de calendrier : tout est
 * calculé sur « AAAA-MM-JJ », en temps universel, pour ne jamais dépendre du
 * fuseau du téléphone ou du poste.
 */

/** Jour de calendrier d'une date serveur (« 2026-12-12T00:00:00 » → « 2026-12-12 »). */
export function dayOf(value: string): string {
  return value.slice(0, 10)
}

function utc(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Mission qui engage encore son engin et son opérateur : ni clôturée, ni annulée. */
export function isOpen(m: Pick<Mission, 'status'>): boolean {
  return m.status !== 'cloturee' && m.status !== 'annulee'
}

/**
 * Mission qui occupe l'engin maintenant : celle qui roule, sinon celle qui
 * attend son contrôle, sinon la prochaine à partir.
 */
export function activeMission(missions: readonly Mission[], vehicleId: string): Mission | undefined {
  const open = missions.filter((m) => m.vehicleId === vehicleId && isOpen(m)).sort(byStart)
  return (
    open.find((m) => m.status === 'en_cours') ??
    open.find((m) => m.status === 'controle') ??
    open[0]
  )
}

/**
 * Disponibilité d'un engin ou d'un opérateur pour une mission qui existe déjà :
 * la réservation de cette mission elle-même ne compte pas comme un conflit.
 */
export function isFreeFor(
  slot: Pick<VehicleSlot | DriverSlot, 'free' | 'status' | 'conflicts'>,
  missionId: string,
): boolean {
  if (slot.free) return true
  if (['MAINTENANCE', 'HORS_SERVICE', 'INDISPONIBLE'].includes(slot.status)) return false
  return slot.conflicts.length > 0 && slot.conflicts.every((c) => c.missionId === missionId)
}

/** Ajoute (ou retire) des jours à un jour de calendrier. */
export function addDays(day: string, n: number): string {
  return new Date(utc(day) + n * 86_400_000).toISOString().slice(0, 10)
}

/** Nombre de jours pour aller de `a` à `b` (négatif si `b` précède `a`). */
export function daysBetween(a: string, b: string): number {
  return Math.round((utc(b) - utc(a)) / 86_400_000)
}

/** Lundi de la semaine qui contient ce jour. */
export function mondayOf(day: string): string {
  const weekday = new Date(utc(day)).getUTCDay() // 0 = dimanche
  return addDays(day, -((weekday + 6) % 7))
}

/**
 * L'opérateur est habilité si le type de l'engin figure parmi ses catégories.
 * La casse et les espaces sont ignorés, comme sur le serveur qui tranche.
 */
export function isQualified(categories: readonly string[], type?: string): boolean {
  const wanted = type?.trim().toLowerCase()
  if (!wanted) return true
  return categories.some((c) => c.trim().toLowerCase() === wanted)
}

/** « MS-0003 · Chantier Nord · du 12 au 14 décembre 2026 » */
export function conflictLabel(
  c: Pick<ConflictDetail, 'missionCode' | 'site' | 'startDate' | 'endDate'>,
): string {
  return [c.missionCode, c.site, formatPeriod(c.startDate, c.endDate)].filter(Boolean).join(' · ')
}

// ---------------------------------------------------------------------------
// Mission du jour de l'opérateur
// ---------------------------------------------------------------------------

export interface DriverAgenda {
  /** Mission sur laquelle l'opérateur agit maintenant. */
  current?: Mission
  /** Missions affectées qui suivront, dans l'ordre des départs. */
  upcoming: Mission[]
  /** Retours déjà enregistrés, en attente de la validation du chef de projet. */
  awaitingControl: Mission[]
}

const byStart = (a: Mission, b: Mission) => a.startDate.localeCompare(b.startDate)

/**
 * Répartit les missions d'un opérateur. La mission courante est celle qu'il
 * conduit ; à défaut, la prochaine à partir ; à défaut, la dernière rentrée.
 *
 * L'écran prenait la première mission non clôturée de la liste, dans l'ordre
 * de création : une mission planifiée pour le mois suivant pouvait masquer
 * celle en cours, et le bouton « Démarrer » visait alors la mauvaise.
 */
export function driverAgenda(missions: readonly Mission[], driverId?: string): DriverAgenda {
  const mine = missions.filter((m) => !!driverId && m.driverId === driverId)
  const running = mine.filter((m) => m.status === 'en_cours').sort(byStart)
  const assigned = mine.filter((m) => m.status === 'affectee').sort(byStart)
  const returned = mine.filter((m) => m.status === 'controle').sort(byStart)

  const current = running[0] ?? assigned[0] ?? returned[returned.length - 1]
  return {
    current,
    upcoming: assigned.filter((m) => m !== current),
    awaitingControl: returned.filter((m) => m !== current),
  }
}

export type DepartureTiming =
  | { kind: 'due' }
  | { kind: 'early'; planned: string }
  | { kind: 'late'; ended: string }

/** Le départ a-t-il lieu dans la période prévue, avant, ou après sa fin ? */
export function departureTiming(
  mission: Pick<Mission, 'startDate' | 'endDate'>,
  today: string,
): DepartureTiming {
  const start = dayOf(mission.startDate)
  const end = dayOf(mission.endDate)
  if (today < start) return { kind: 'early', planned: start }
  if (today > end) return { kind: 'late', ended: end }
  return { kind: 'due' }
}

// ---------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------

export interface PlanningBar {
  mission: Mission
  /** Colonne du premier jour visible, à partir de 0. */
  from: number
  /** Nombre de jours visibles. */
  span: number
  /** Ligne dans la rangée de l'engin : deux barres qui se recouvrent ne se masquent pas. */
  lane: number
  startsBefore: boolean
  endsAfter: boolean
}

/**
 * Barres d'un engin sur la fenêtre de `days` jours qui commence à `first`.
 * Les missions clôturées restent affichées : le planning sert aussi à relire
 * qui a eu l'engin, et quand. Les missions annulées n'ont jamais occupé
 * l'engin : elles n'y figurent pas.
 */
export function planningBars(
  missions: readonly Mission[],
  vehicleId: string,
  first: string,
  days: number,
): PlanningBar[] {
  const last = addDays(first, days - 1)
  const laneEnds: number[] = []
  return missions
    .filter((m) => m.status !== 'annulee')
    .filter((m) => m.vehicleId === vehicleId && dayOf(m.startDate) <= last && dayOf(m.endDate) >= first)
    .sort(byStart)
    .map((mission) => {
      const start = dayOf(mission.startDate)
      const end = dayOf(mission.endDate)
      const from = daysBetween(first, start < first ? first : start)
      const to = daysBetween(first, end > last ? last : end)
      let lane = laneEnds.findIndex((lastCol) => lastCol < from)
      if (lane === -1) lane = laneEnds.length
      laneEnds[lane] = to
      return { mission, from, span: to - from + 1, lane, startsBefore: start < first, endsAfter: end > last }
    })
}

/** Vrai si une mission encore ouverte occupe l'engin ce jour-là. */
export function isBookedOn(bars: readonly PlanningBar[], column: number): boolean {
  return bars.some(
    (b) => isOpen(b.mission) && column >= b.from && column < b.from + b.span,
  )
}
