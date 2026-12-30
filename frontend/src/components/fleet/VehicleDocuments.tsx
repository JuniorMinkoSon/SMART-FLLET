import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Download, Plus, Trash2 } from 'lucide-react'
import { Drawer, EmptyState, ErrorState, Loader, Modal, Pill } from '@/components/ui'
import type { PillTone } from '@/components/ui'
import { DocumentForm } from '@/components/fleet/DocumentForm'
import { useCanManage } from '@/hooks/useCanManage'
import { api } from '@/services/apiClient'
import { useFleetStore } from '@/store/fleetStore'
import { formatDate } from '@/utils/format'
import { formatFileSize, toFormData } from '@/utils/documents'
import type { DocumentStatus, VehicleDocument } from '@/utils/documents'
import type { Vehicle } from '@/types'

const STATUS: Record<DocumentStatus, { label: string; tone: PillTone }> = {
  VALIDE: { label: 'Valide', tone: 'success' },
  EXPIRE_BIENTOT: { label: 'À renouveler', tone: 'warning' },
  EXPIRE: { label: 'Expiré', tone: 'danger' },
  REMPLACE: { label: 'Remplacé', tone: 'neutral' },
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : 'Opération impossible.'
}

/** Documents administratifs d'un engin : onglet de sa fiche. */
export function VehicleDocuments({ vehicle }: { vehicle: Vehicle }) {
  const canAct = useCanManage()
  const refreshAlerts = useFleetStore((s) => s.refreshAlerts)
  const [documents, setDocuments] = useState<VehicleDocument[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [toDelete, setToDelete] = useState<VehicleDocument | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      setDocuments(await api.get<VehicleDocument[]>(`/vehicle-documents?vehicleId=${vehicle.id}`))
    } catch (err) {
      setLoadError(messageOf(err))
    }
  }, [vehicle.id])

  useEffect(() => {
    void load()
  }, [load])

  // Toute la liste est relue : un ajout ou un retrait change la situation des
  // autres documents du même type, et les alertes.
  const reload = async () => {
    await Promise.all([load(), refreshAlerts()])
  }

  const download = async (d: VehicleDocument) => {
    setError(null)
    try {
      const url = URL.createObjectURL(await api.blob(`/vehicle-documents/${d.id}/file`))
      const link = document.createElement('a')
      link.href = url
      link.download = d.fileName ?? 'document'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (err) {
      setError(messageOf(err))
    }
  }

  const remove = async () => {
    if (!toDelete) return
    setBusy(true)
    setError(null)
    try {
      await api.del(`/vehicle-documents/${toDelete.id}`)
      await reload()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setToDelete(null)
      setBusy(false)
    }
  }

  if (loadError) return <ErrorState message={loadError} onRetry={load} />
  if (!documents) return <Loader label="Chargement des documents…" />

  const addButton = canAct && (
    <button className="btn btn-primary" onClick={() => setFormOpen(true)}>
      <Plus size={16} /> Ajouter un document
    </button>
  )

  return (
    <div className="section" style={{ marginTop: 20 }}>
      {error && (
        <div className="notice is-danger" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {documents.length === 0 ? (
        <div className="card">
          <EmptyState
            title="Aucun document"
            message="Enregistrez la carte grise, l'assurance et la visite technique : une alerte prévient 30 jours avant l'échéance."
            action={addButton || undefined}
          />
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>{addButton}</div>
          <div className="card table-wrap" style={{ padding: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Numéro</th>
                  <th>Valable jusqu'au</th>
                  <th>Situation</th>
                  <th>Fichier</th>
                  {canAct && <th aria-label="Actions" />}
                </tr>
              </thead>
              <tbody>
                {documents.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="strong">{d.title}</div>
                      {d.issuer && <div className="muted small">{d.issuer}</div>}
                    </td>
                    <td>{d.reference ?? '—'}</td>
                    <td>{d.expiryDate ? formatDate(d.expiryDate) : 'Sans échéance'}</td>
                    <td><Pill tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Pill></td>
                    <td>
                      {d.fileName ? (
                        <button className="link-btn" onClick={() => download(d)} title={d.fileName}>
                          <Download size={14} /> Télécharger
                          {d.fileSize != null && ` (${formatFileSize(d.fileSize)})`}
                        </button>
                      ) : (
                        <span className="muted">Aucun</span>
                      )}
                    </td>
                    {canAct && (
                      <td>
                        <button className="btn btn-ghost btn-sm" onClick={() => setToDelete(d)} aria-label={`Supprimer ${d.title}`}>
                          <Trash2 size={16} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Drawer open={formOpen} title={`Ajouter un document — ${vehicle.code}`} onClose={() => setFormOpen(false)}>
        <DocumentForm
          onCancel={() => setFormOpen(false)}
          onSubmit={async (input) => {
            await api.post('/vehicle-documents', toFormData(vehicle.id, input))
            setFormOpen(false)
            await reload()
          }}
        />
      </Drawer>

      <Modal
        open={toDelete !== null}
        title={`Supprimer ${toDelete?.title ?? ''} ?`}
        onClose={() => setToDelete(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setToDelete(null)} disabled={busy}>Annuler</button>
            <button className="btn btn-danger" onClick={remove} disabled={busy}>
              {busy ? 'Suppression…' : 'Supprimer'}
            </button>
          </>
        }
      >
        <p className="muted">
          Le fichier joint sera effacé. Pour un renouvellement, ajoutez plutôt le nouveau document :
          l'ancien reste dans l'historique et n'alerte plus.
        </p>
      </Modal>
    </div>
  )
}
