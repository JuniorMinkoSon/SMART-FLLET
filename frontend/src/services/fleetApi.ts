import { api } from './apiClient'

export interface ApiAuditEvent {
  id: string
  eventType: string
  /** Libelle deja traduit par le serveur. */
  label: string
  entityType: string
  entityId: string | null
  missionId: string | null
  details: string | null
  createdAt: string
}

export const auditApi = {
  mine: (limit?: number) =>
    api.get<ApiAuditEvent[]>(`/audit/me${limit ? `?limit=${limit}` : ''}`),
}
