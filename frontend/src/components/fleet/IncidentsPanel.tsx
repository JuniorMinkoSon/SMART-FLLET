import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Plus } from 'lucide-react'
import { Drawer, EmptyState, ErrorState, Loader, Modal, Pill } from '@/components/ui'
import { IncidentForm } from '@/components/fleet/IncidentForm'
import { api } from '@/services/apiClient'
import { useFleetStore } from '@/store/fleetStore'
import { INCIDENT_STATUS } from '@/utils/incidents'
import type { Incident } from '@/utils/incidents'
import { formatDateTime } from '@/utils/format'

const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Opération impossible.')

/**
 * Incidents en cours, dans l'atelier : c'est là que se décide la réparation.
 * Un incident envoyé à l'atelier se règle à la clôture de l'intervention.
 */
export function IncidentsPanel() {
  const vehicles = useFleetStore((s) => s.vehicles)
  // Clôturer ou annuler une intervention change l'incident lié.
  const maintenances = useFleetStore((s) => s.maintenances)
  const refresh = useFleetStore((s) => s.refresh)
  const [incidents, setIncidents] = useState<Incident[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [resolving, setResolving] = useState<Incident | null>(null)
  const [resolution, setResolution] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      setIncidents(await api.get<Incident[]>('/incidents'))
    } catch (err) {
      setLoadError(messageOf(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, maintenances])

  const act = async (send: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await send()
      setResolving(null)
      await refresh()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  if (loadError) return <ErrorState message={loadError} onRetry={load} />
  if (!incidents) return <Loader label="Chargement des incidents…" />

  const open = incidents.filter((i) => i.status !== 'RESOLU')
  const solved = incidents.filter((i) => i.status === 'RESOLU')
  const errorNotice = error && (
    <div className="notice is-danger" role="alert">
      <AlertCircle size={16} />
      <span>{error}</span>
    </div>
  )

  return (
    <div className="section">
      <div className="page-header" style={{ marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>Incidents ({open.length})</h3>
        <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(true)}>
          <Plus size={16} /> Signaler un incident
        </button>
      </div>
      {!resolving && errorNotice}

      {open.length === 0 && (
        <div className="card">
          <EmptyState message="Aucun incident en cours." />
        </div>
      )}
      {open.map((i) => (
        <div className="card section" key={i.id}>
          <div className="page-header" style={{ marginBottom: 8 }}>
            <div>
              <div className="strong" style={{ fontSize: 16 }}>{i.vehicleCode} — {i.typeLabel}</div>
              <div className="muted">
                {[formatDateTime(i.createdAt), i.reportedByName, i.missionCode, i.immobilized && 'engin à l’arrêt']
                  .filter(Boolean).join(' · ')}
              </div>
            </div>
            <Pill tone={INCIDENT_STATUS[i.status].tone}>{INCIDENT_STATUS[i.status].label}</Pill>
          </div>
          <p style={{ margin: '8px 0 0' }}>{i.description}</p>
          {i.status === 'SIGNALE' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => act(() => api.post(`/incidents/${i.id}/workshop`))}
              >
                Envoyer à l’atelier
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => {
                  setError(null)
                  setResolution('')
                  setResolving(i)
                }}
              >
                Régler sans réparation
              </button>
            </div>
          )}
        </div>
      ))}

      {solved.length > 0 && (
        <details>
          <summary className="muted">Incidents réglés ({solved.length})</summary>
          <div className="card" style={{ marginTop: 8 }}>
            {solved.map((i) => (
              <div className="stat-row" key={i.id}>
                <span>
                  <strong>{i.vehicleCode}</strong> · {i.typeLabel} : {i.description}
                  <span className="muted small" style={{ display: 'block' }}>
                    {i.resolvedAt && formatDateTime(i.resolvedAt)} · {i.resolution}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </details>
      )}

      <Drawer open={formOpen} title="Signaler un incident" onClose={() => setFormOpen(false)}>
        <IncidentForm
          vehicles={vehicles}
          onCancel={() => setFormOpen(false)}
          onSubmit={async (input) => {
            await api.post('/incidents', input)
            setFormOpen(false)
            await refresh()
          }}
        />
      </Drawer>

      <Modal
        open={resolving !== null}
        title={`Régler l’incident — ${resolving?.vehicleCode ?? ''}`}
        onClose={() => setResolving(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setResolving(null)} disabled={busy}>Annuler</button>
            <button
              className="btn btn-primary"
              disabled={busy || !resolution.trim()}
              onClick={() => resolving && act(() => api.post(`/incidents/${resolving.id}/resolve`, { resolution }))}
            >
              Marquer comme réglé
            </button>
          </>
        }
      >
        <div className="field">
          <label htmlFor="inc-resolution">Comment a-t-il été réglé ?</label>
          <textarea
            id="inc-resolution"
            rows={3}
            maxLength={1000}
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
          />
        </div>
        {errorNotice}
      </Modal>
    </div>
  )
}
