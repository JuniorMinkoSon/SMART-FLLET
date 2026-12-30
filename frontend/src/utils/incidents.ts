export type IncidentType = 'PANNE' | 'ACCIDENT' | 'VOL' | 'AUTRE'
export type IncidentStatus = 'SIGNALE' | 'EN_ATELIER' | 'RESOLU'

export interface Incident {
  id: string
  vehicleId: string
  vehicleCode: string
  missionCode: string | null
  type: IncidentType
  typeLabel: string
  status: IncidentStatus
  description: string
  immobilized: boolean
  resolution: string | null
  reportedByName: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface IncidentInput {
  vehicleId: string
  missionId?: string
  type: IncidentType
  description: string
  immobilized: boolean
}

export const INCIDENT_TYPES: { value: IncidentType; label: string }[] = [
  { value: 'PANNE', label: 'Panne' },
  { value: 'ACCIDENT', label: 'Accident' },
  { value: 'VOL', label: 'Vol ou vandalisme' },
  { value: 'AUTRE', label: 'Autre' },
]

export const INCIDENT_STATUS: Record<IncidentStatus, { label: string; tone: 'danger' | 'accent' | 'success' }> = {
  SIGNALE: { label: 'À traiter', tone: 'danger' },
  EN_ATELIER: { label: 'À l’atelier', tone: 'accent' },
  RESOLU: { label: 'Réglé', tone: 'success' },
}
