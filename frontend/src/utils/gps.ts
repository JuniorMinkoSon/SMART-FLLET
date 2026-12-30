export interface GpsTracker {
  vehicleId: string
  vehicleCode: string
  vehicleType: string
  deviceId: string
  latitude: number | null
  longitude: number | null
  /** En km/h. */
  speed: number | null
  at: string | null
  zoneLatitude: number | null
  zoneLongitude: number | null
  /** En mètres. */
  zoneRadius: number | null
  outsideZone: boolean
}

export interface GpsOverview {
  /** Faux tant que le serveur n'a pas de jeton GPS : aucune position n'est reçue. */
  enabled: boolean
  trackers: GpsTracker[]
  unknownDevices: { deviceId: string; at: string }[]
}

export interface GpsDay {
  points: { at: string; latitude: number; longitude: number; speed: number }[]
  distanceKm: number
  movingMinutes: number
  stoppedMinutes: number
}

/** Sans nouvelle depuis ce délai, la position affichée n'est plus celle de l'engin. */
export const SILENT_AFTER_MIN = 60

export type GpsState = 'attente' | 'hors_zone' | 'muet' | 'roule' | 'arret'

export const GPS_STATES: Record<GpsState, { label: string; color: string }> = {
  attente: { label: 'Aucune position reçue', color: '#64748b' },
  hors_zone: { label: 'Hors de sa zone', color: '#dc2626' },
  muet: { label: 'Sans nouvelle', color: '#64748b' },
  roule: { label: 'En déplacement', color: '#15803d' },
  arret: { label: 'À l’arrêt', color: '#1d4ed8' },
}

export function gpsState(t: GpsTracker, now: number): GpsState {
  if (!t.at) return 'attente'
  if (t.outsideZone) return 'hors_zone'
  if (now - Date.parse(t.at) > SILENT_AFTER_MIN * 60_000) return 'muet'
  return (t.speed ?? 0) >= 3 ? 'roule' : 'arret'
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, '0')}`
}
