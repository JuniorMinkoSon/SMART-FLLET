import { useCallback, useEffect, useState } from 'react'
import { MapPin, Plus } from 'lucide-react'
import { Blank, ErrorState, Loader, Modal, Panel } from '@/components/ui'
import { GpsMap } from '@/components/fleet/GpsMap'
import { GpsTrackerForm } from '@/components/fleet/GpsTrackerForm'
import { useCanManage } from '@/hooks/useCanManage'
import { api } from '@/services/apiClient'
import { useFleetStore } from '@/store/fleetStore'
import { todayIso } from '@/utils/expenses'
import { formatDateTime, formatNumber } from '@/utils/format'
import { formatMinutes, GPS_STATES, gpsState } from '@/utils/gps'
import type { GpsDay, GpsOverview } from '@/utils/gps'

const REFRESH_MS = 30_000
const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Opération impossible.')

/** Suivi GPS des engins (CDC §6) : position, trajet, temps d'arrêt, zone autorisée. */
export function SuiviGps() {
  const canAct = useCanManage()
  const vehicles = useFleetStore((s) => s.vehicles)
  const refreshAlerts = useFleetStore((s) => s.refresh)
  const [data, setData] = useState<GpsOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [date, setDate] = useState(todayIso())
  const [day, setDay] = useState<GpsDay | null>(null)
  const [dayError, setDayError] = useState<string | null>(null)
  const [form, setForm] = useState<'nouveau' | 'modifier' | null>(null)
  const [removing, setRemoving] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api.get<GpsOverview>('/gps'))
      setError(null)
    } catch (err) {
      setError(messageOf(err))
    }
  }, [])

  useEffect(() => {
    void load()
    const timer = setInterval(() => void load(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  const selected = data?.trackers.find((t) => t.vehicleId === selectedId)
  const lastAt = selected?.at

  // Relu à chaque nouvelle position ; la réponse d'un engin quitté est ignorée.
  useEffect(() => {
    if (!selectedId || !date) return
    let current = true
    api.get<GpsDay>(`/gps/trackers/${selectedId}/day?date=${date}`).then(
      (d) => {
        if (!current) return
        setDay(d)
        setDayError(null)
      },
      (err) => current && setDayError(messageOf(err)),
    )
    return () => {
      current = false
    }
  }, [selectedId, date, lastAt])

  const select = useCallback((id: string | null) => {
    setSelectedId(id)
    setDay(null)
    setDayError(null)
    setRemoving(false)
  }, [])

  const remove = async () => {
    if (!selectedId) return
    try {
      await api.del(`/gps/trackers/${selectedId}`)
      select(null)
      await Promise.all([load(), refreshAlerts()])
    } catch (err) {
      setDayError(messageOf(err))
    }
  }

  if (!data) return error ? <ErrorState message={error} onRetry={() => void load()} /> : <Loader label="Chargement des positions…" />

  const tracked = new Set(data.trackers.map((t) => t.vehicleId))
  const free = vehicles.filter((v) => !v.archived && !tracked.has(v.id))

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Suivi GPS</h1>
          <div className="page-head-sub">Position des engins, trajets et temps d’arrêt. Trajets gardés 90 jours.</div>
        </div>
        {canAct && (
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => setForm('nouveau')}><Plus size={16} /> Ajouter un boîtier</button>
          </div>
        )}
      </div>

      {error && <div className="notice is-danger" role="alert" style={{ marginBottom: 16 }}>Positions non actualisées : {error}</div>}
      {!data.enabled && (
        <div className="notice is-warning" role="status" style={{ marginBottom: 16 }}>
          La réception GPS n’est pas encore activée sur le serveur. Vous pouvez déjà enregistrer les boîtiers.
        </div>
      )}
      {canAct && data.unknownDevices.length > 0 && (
        <div className="notice is-info" role="status" style={{ marginBottom: 16 }}>
          Boîtier reçu mais sans engin : {data.unknownDevices.map((d) => d.deviceId).join(', ')}. Cliquez sur « Ajouter un boîtier ».
        </div>
      )}

      <div className="gps-layout">
        <GpsMap trackers={data.trackers} selectedId={selectedId} day={selectedId ? day : null} onSelect={select} />
        <Panel title={selected ? `${selected.vehicleCode} — ${selected.vehicleType}` : 'Engins suivis'}>
          {selected ? (
            <>
              <div className="stat-row"><span className="muted">Situation</span><strong style={{ color: GPS_STATES[gpsState(selected, Date.now())].color }}>{GPS_STATES[gpsState(selected, Date.now())].label}</strong></div>
              <div className="stat-row"><span className="muted">Dernière position</span><span>{selected.at ? formatDateTime(selected.at) : '—'}</span></div>
              <div className="stat-row"><span className="muted">Boîtier</span><span>{selected.deviceId}</span></div>
              <div className="stat-row"><span className="muted">Zone autorisée</span><span>{selected.zoneRadius ? `${formatNumber(selected.zoneRadius)} m` : 'Aucune'}</span></div>
              <div className="field" style={{ marginTop: 16 }}>
                <label htmlFor="gps-date">Trajet du</label>
                <input id="gps-date" type="date" max={todayIso()} value={date} onChange={(e) => { setDate(e.target.value); setDay(null) }} />
              </div>
              {dayError ? (
                <div className="notice is-danger" role="alert">{dayError}</div>
              ) : day && day.points.length > 0 ? (
                <>
                  <div className="stat-row"><span className="muted">Distance</span><strong>{formatNumber(day.distanceKm)} km</strong></div>
                  <div className="stat-row"><span className="muted">En déplacement</span><span>{formatMinutes(day.movingMinutes)}</span></div>
                  <div className="stat-row"><span className="muted">À l’arrêt</span><span>{formatMinutes(day.stoppedMinutes)}</span></div>
                </>
              ) : (
                <p className="muted">{day ? 'Aucune position ce jour-là.' : 'Chargement du trajet…'}</p>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
                <button className="btn btn-secondary" onClick={() => select(null)}>Tous les engins</button>
                {canAct && !removing && (
                  <>
                    <button className="btn btn-secondary" onClick={() => setForm('modifier')}>Boîtier et zone</button>
                    <button className="btn btn-ghost" onClick={() => setRemoving(true)}>Retirer le boîtier</button>
                  </>
                )}
                {removing && <button className="btn btn-danger" onClick={() => void remove()}>Confirmer le retrait</button>}
              </div>
            </>
          ) : data.trackers.length === 0 ? (
            <Blank Icon={MapPin} title="Aucun engin suivi" text="Ajoutez un boîtier, ou un téléphone avec l’application Traccar Client." />
          ) : (
            data.trackers.map((t) => {
              const state = GPS_STATES[gpsState(t, Date.now())]
              return (
                <button key={t.vehicleId} type="button" className="gps-item" onClick={() => select(t.vehicleId)}>
                  <strong>{t.vehicleCode}</strong>
                  <span style={{ color: state.color }}>{state.label}</span>
                  <span className="muted small">{t.at ? formatDateTime(t.at) : t.vehicleType}</span>
                </button>
              )
            })
          )}
        </Panel>
      </div>

      {form && (
        <Modal open title={form === 'nouveau' ? 'Ajouter un boîtier' : `Boîtier de ${selected?.vehicleCode}`} onClose={() => setForm(null)}>
          <GpsTrackerForm
            tracker={form === 'modifier' ? selected : undefined}
            vehicles={free}
            unknownDevices={data.unknownDevices}
            onCancel={() => setForm(null)}
            onSaved={(id) => {
              setForm(null)
              select(id)
              void Promise.all([load(), refreshAlerts()])
            }}
          />
        </Modal>
      )}
    </div>
  )
}
