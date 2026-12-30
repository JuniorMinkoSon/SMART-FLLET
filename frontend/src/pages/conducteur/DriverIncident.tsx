import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { DriverLayout } from './DriverLayout'
import { useDriverData } from './useDriverData'
import { IncidentForm } from '@/components/fleet/IncidentForm'
import { Pill } from '@/components/ui'
import { useFleetStore } from '@/store/fleetStore'
import { useOfflineStore } from '@/store/offlineStore'
import { api } from '@/services/apiClient'
import { INCIDENT_STATUS } from '@/utils/incidents'
import type { Incident } from '@/utils/incidents'
import { formatDateTime } from '@/utils/format'

/** Panne ou accident pendant la mission : l'opérateur prévient sans attendre le retour. */
export function DriverIncident() {
  const { mission, vehicle } = useDriverData()
  const navigate = useNavigate()
  const reportIncident = useFleetStore((s) => s.reportIncident)
  const waiting = useOfflineStore((s) => s.queue.some((e) => !e.error))
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const load = useCallback(async () => {
    try {
      setIncidents(await api.get<Incident[]>('/incidents/me'))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lecture impossible.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <DriverLayout title="Signaler un incident">
      {sent && (
        <div className="form-feedback is-success" role="status">
          <CheckCircle2 size={18} />
          <span>
            {waiting
              ? 'Incident gardé sur le téléphone. En cas d’urgence, appelez votre chef de projet.'
              : 'Incident signalé : votre chef de projet est prévenu.'}
          </span>
        </div>
      )}
      {!sent && (
        <div className="card">
          {mission?.status === 'en_cours' && vehicle ? (
            <>
              <div className="card-title">{vehicle.code} — {mission.code}</div>
              <IncidentForm
                vehicles={[vehicle]}
                vehicleId={vehicle.id}
                missionId={mission.id}
                onCancel={() => navigate('/conducteur')}
                onSubmit={async (input) => {
                  await reportIncident(input)
                  setSent(true)
                  await load()
                }}
              />
            </>
          ) : (
            <p className="muted">Un incident se signale pendant une mission. En dehors, appelez votre chef de projet.</p>
          )}
        </div>
      )}
      <div className="card">
        <div className="card-title">Mes signalements</div>
        {error && <p role="alert">{error}</p>}
        {!error && incidents.length === 0 && <p className="muted">Aucun incident signalé.</p>}
        {incidents.map((i) => (
          <div className="stat-row" key={i.id}>
            <span>
              <strong>{i.vehicleCode} · {i.typeLabel}</strong>
              <span className="muted small" style={{ display: 'block' }}>{formatDateTime(i.createdAt)} · {i.description}</span>
              {i.resolution && <span className="muted small" style={{ display: 'block' }}>{i.resolution}</span>}
            </span>
            <Pill tone={INCIDENT_STATUS[i.status].tone}>{INCIDENT_STATUS[i.status].label}</Pill>
          </div>
        ))}
      </div>
    </DriverLayout>
  )
}
