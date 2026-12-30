import { useEffect } from 'react'
import { AlertCircle, CloudOff } from 'lucide-react'
import { useFleetStore } from '@/store/fleetStore'
import { useOfflineStore } from '@/store/offlineStore'

/** Délai entre deux essais : le retour du réseau n'est pas toujours annoncé par le téléphone. */
const RETRY_MS = 30_000

/** Saisies faites sans réseau : ce qui attend, et ce que le serveur a refusé. */
export function PendingEntries() {
  const { queue, sending, remove, retry } = useOfflineStore()
  const sync = useFleetStore((s) => s.sync)
  const waiting = queue.filter((e) => !e.error)
  const refused = queue.filter((e) => e.error)
  const hasWaiting = waiting.length > 0

  useEffect(() => {
    if (!hasWaiting) return
    const run = () => void sync()
    run()
    window.addEventListener('online', run)
    const timer = setInterval(run, RETRY_MS)
    return () => {
      window.removeEventListener('online', run)
      clearInterval(timer)
    }
  }, [hasWaiting, sync])

  return (
    <>
      {hasWaiting && (
        <div className="notice is-info" role="status">
          <CloudOff size={18} aria-hidden="true" />
          <span>
            <strong>En attente du réseau ({waiting.length})</strong> : {waiting.map((e) => e.label).join(', ')}. L’envoi
            se fera tout seul.{' '}
            <button type="button" className="link-btn" disabled={sending} onClick={() => void sync()}>
              {sending ? 'Envoi…' : 'Envoyer maintenant'}
            </button>
          </span>
        </div>
      )}
      {refused.map((e) => (
        <div className="card" key={e.id} role="alert">
          <p style={{ display: 'flex', gap: 8 }}>
            <AlertCircle size={18} color="var(--red)" style={{ flexShrink: 0 }} />
            <span>
              <strong>{e.label}</strong> n’a pas été accepté : {e.error}
            </span>
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <button type="button" className="btn btn-secondary" onClick={() => retry(e.id)}>
              {e.duplicate ? 'Enregistrer quand même' : 'Réessayer'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => remove(e.id)}>
              Supprimer la saisie
            </button>
          </div>
        </div>
      ))}
    </>
  )
}
