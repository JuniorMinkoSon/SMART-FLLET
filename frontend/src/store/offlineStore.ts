import { create } from 'zustand'
import { ApiError } from '@/services/apiClient'
import { useApiStore } from '@/store/apiStore'
import { useAuthStore } from '@/store/authStore'
import { alreadyPending, alreadyRecorded, readQueue, writeQueue } from '@/utils/offline'
import type { PendingEntry } from '@/utils/offline'
import type { Mission } from '@/types'

/**
 * File des saisies faites sans réseau par l'opérateur (CDC §6).
 *
 * Elles partent dans l'ordre de saisie, une à une. Le serveur garde le dernier
 * mot : un refus reste affiché, avec son motif, jusqu'à ce que l'opérateur
 * décide. La file survit à la fermeture de l'application et à une session
 * expirée ; elle est propre à chaque compte.
 */
interface OfflineState {
  queue: PendingEntry[]
  sending: boolean
  add: (entry: Omit<PendingEntry, 'id' | 'at'>) => void
  remove: (id: string) => void
  /** Remet un refus dans la file ; un doublon signalé part confirmé. */
  retry: (id: string) => void
  /** Envoie ce qui attend. `readMissions` relit l'état du serveur après un refus. */
  flush: (readMissions: () => Promise<Mission[]>) => Promise<boolean>
}

const userId = () => {
  const user = useAuthStore.getState().user
  return user?.role === 'conducteur' ? user.id : undefined
}

export const useOfflineStore = create<OfflineState>((set, get) => {
  const save = (queue: PendingEntry[]) => {
    const id = userId()
    if (!id) return
    writeQueue(id, queue)
    set({ queue })
  }

  return {
    queue: userId() ? readQueue(userId()!) : [],
    sending: false,

    add: (entry) => {
      if (alreadyPending(get().queue, entry.path, entry.body)) {
        throw new Error('Cette saisie attend déjà le réseau : elle partira toute seule.')
      }
      try {
        save([...get().queue, { ...entry, id: `${Date.now()}-${Math.random()}`, at: new Date().toISOString() }])
      } catch {
        throw new Error('Pas de réseau, et ce téléphone ne peut pas garder la saisie. Notez-la et réessayez plus tard.')
      }
    },

    remove: (id) => save(get().queue.filter((e) => e.id !== id)),

    retry: (id) =>
      save(
        get().queue.map((e) =>
          e.id === id
            ? { ...e, error: undefined, duplicate: undefined, body: e.duplicate ? { ...e.body, confirmDuplicate: true } : e.body }
            : e,
        ),
      ),

    flush: async (readMissions) => {
      const owner = userId()
      if (!owner || get().sending || !get().queue.some((e) => !e.error)) return false
      set({ sending: true })
      let changed = false
      const send = async () => {
        // Un autre onglet a pu envoyer entre-temps : la file écrite fait foi.
        set({ queue: readQueue(owner) })
        for (const entry of get().queue.filter((e) => !e.error)) {
          if (userId() !== owner) return
          try {
            await useApiStore.getState().fetch(entry.path, { method: 'POST', body: JSON.stringify(entry.body) })
          } catch (err) {
            // Pas de réseau ou session à rouvrir : la suite attendra aussi.
            if (!(err instanceof ApiError) || err.isNetwork || err.isUnauthenticated) return
            const missions = entry.reading ? await readMissions().catch(() => null) : []
            if (!missions) return
            changed = true
            if (!alreadyRecorded(entry, missions)) {
              save(
                get().queue.map((e) =>
                  e.id === entry.id ? { ...e, error: err.message, duplicate: err.code === 'POSSIBLE_DUPLICATE' } : e,
                ),
              )
              continue
            }
          }
          changed = true
          if (userId() !== owner) return
          save(get().queue.filter((e) => e.id !== entry.id))
        }
      }
      try {
        // Deux onglets ouverts ne doivent pas envoyer la même saisie.
        if (navigator.locks) await navigator.locks.request('smartfleet-offline', send)
        else await send()
      } finally {
        set({ sending: false })
      }
      return changed
    },
  }
})

useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) {
    const id = userId()
    useOfflineStore.setState({ queue: id ? readQueue(id) : [] })
  }
})
