import { useNavigate } from 'react-router-dom'
import { DriverLayout } from './DriverLayout'
import { useDriverData } from './useDriverData'
import { DepartureNotice } from './DepartureNotice'
import { MissionBadge } from '@/components/ui'
import { useFleetStore } from '@/store/fleetStore'
import { formatNumber, formatPeriod, formatPeriodDuration } from '@/utils/format'

export function DriverHome() {
  const { driver, mission, vehicle, upcoming, awaitingControl } = useDriverData()
  const vehicles = useFleetStore((s) => s.vehicles)
  const navigate = useNavigate()
  const codeOf = (id: string) => vehicles.find((v) => v.id === id)?.code ?? '—'

  return (
    <DriverLayout title={`Bonjour ${driver?.name ?? ''}`}>
      <div className="card">
        <div className="card-title">Ma mission</div>
        {mission && vehicle ? (
          <>
            <h2 style={{ fontSize: 24 }}>{mission.site.replace('Chantier ', '').toUpperCase()}</h2>
            <p className="muted" style={{ marginTop: 4 }}>
              {mission.code} · {vehicle.type} {vehicle.code}
            </p>
            {/* Les missions se réservent à la journée : pas d'horaire inventé. */}
            <p className="muted small" style={{ marginTop: 6 }}>
              {formatPeriod(mission.startDate, mission.endDate)} · {formatPeriodDuration(mission.startDate, mission.endDate)}
            </p>
            <div style={{ margin: '14px 0' }}>
              <MissionBadge status={mission.status} />
            </div>
            {mission.status === 'affectee' && (
              <>
                <DepartureNotice mission={mission} />
                <button
                  className="btn btn-primary btn-block btn-lg"
                  style={{ marginTop: 12 }}
                  onClick={() => navigate('/conducteur/depart')}
                >
                  DÉMARRER
                </button>
              </>
            )}
            {mission.status === 'en_cours' && (
              <>
              <button className="btn btn-primary btn-block btn-lg" onClick={() => navigate('/conducteur/retour')}>
                ENREGISTRER LE RETOUR
              </button>
              <button
                className="btn btn-secondary btn-block btn-lg"
                style={{ marginTop: 12 }}
                onClick={() => navigate('/conducteur/incident')}
              >
                SIGNALER UN INCIDENT
              </button>
            </>
            )}
            {mission.status === 'controle' && (
              <p className="muted">Retour enregistré — en attente de contrôle par le chef de projet.</p>
            )}
          </>
        ) : (
          <p className="muted">Aucune mission en cours. Votre prochaine mission apparaîtra ici.</p>
        )}
      </div>

      {upcoming.length > 0 && (
        <div className="card">
          <div className="card-title">À venir</div>
          {upcoming.map((m) => (
            <div className="stat-row" key={m.id}>
              <span>
                <strong>{m.code}</strong> · {m.site}
                <span className="muted small" style={{ display: 'block' }}>
                  {codeOf(m.vehicleId)} · {formatPeriod(m.startDate, m.endDate)}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}

      {awaitingControl.length > 0 && (
        <div className="card">
          <div className="card-title">Retours en attente de validation</div>
          {awaitingControl.map((m) => (
            <div className="stat-row" key={m.id}>
              <span>
                <strong>{m.code}</strong> · {m.site}
              </span>
              <span className="muted small nowrap">{codeOf(m.vehicleId)}</span>
            </div>
          ))}
        </div>
      )}

      {vehicle && (
        <div className="card">
          <div className="card-title">Mon engin</div>
          <div className="stat-row">
            <span className="muted">Kilométrage</span>
            <strong>{formatNumber(vehicle.km)} km</strong>
          </div>
          <div className="stat-row">
            <span className="muted">Heures moteur</span>
            <strong>{formatNumber(vehicle.engineHours)} h</strong>
          </div>
          <div className="stat-row">
            <span className="muted">Carburant</span>
            <strong>{vehicle.fuelLevel} %</strong>
          </div>
        </div>
      )}
    </DriverLayout>
  )
}
