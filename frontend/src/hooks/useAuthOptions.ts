import { useEffect, useState } from 'react'
import { useApiStore } from '@/store/apiStore'

export interface AuthOptions {
  /** Inscription libre ouverte (REGISTRATION_ENABLED côté serveur). */
  registrationOpen: boolean
  /** Jeu d'essai actif : les comptes de démonstration existent. */
  demo: boolean
}

/** Tant que le serveur n'a pas répondu, rien n'est proposé. */
const CLOSED: AuthOptions = { registrationOpen: false, demo: false }

let pending: Promise<AuthOptions> | null = null

function load(fetchApi: ReturnType<typeof useApiStore.getState>['fetch']): Promise<AuthOptions> {
  if (!pending) {
    pending = fetchApi<AuthOptions>('/auth/options').catch(() => {
      // Serveur injoignable : on réessaiera au prochain écran.
      pending = null
      return CLOSED
    })
  }
  return pending
}

/**
 * Réglages publics de l'écran de connexion, lus une fois sur le serveur.
 *
 * L'inscription et les raccourcis vers les comptes de démonstration étaient
 * toujours affichés, y compris en ligne : l'écran de connexion publiait des
 * mots de passe d'administrateur.
 */
export function useAuthOptions(): AuthOptions & { loaded: boolean } {
  const fetchApi = useApiStore((s) => s.fetch)
  const [options, setOptions] = useState({ ...CLOSED, loaded: false })
  useEffect(() => {
    let alive = true
    load(fetchApi).then((o) => alive && setOptions({ ...o, loaded: true }))
    return () => {
      alive = false
    }
  }, [fetchApi])
  return options
}
