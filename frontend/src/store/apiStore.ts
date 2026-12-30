import { create } from 'zustand'
import { ApiError } from '@/services/apiClient'
import { useAuthStore } from '@/store/authStore'

/** Marque posée quand la session a pris fin sans que l'utilisateur se déconnecte. */
export const SESSION_EXPIRED_KEY = 'sf-session-expired'

/** Lit et efface la marque : l'écran de connexion n'en parle qu'une fois. */
export function consumeSessionExpired(): boolean {
  try {
    const expired = sessionStorage.getItem(SESSION_EXPIRED_KEY) === '1'
    sessionStorage.removeItem(SESSION_EXPIRED_KEY)
    return expired
  } catch {
    return false
  }
}

/**
 * Base de l'API.
 * - En dev, laisser vide : les appels partent en `/api/...` et sont relayés
 *   au backend par le proxy Vite (voir vite.config.ts) — pas de CORS.
 * - En prod ou pour cibler un backend distant, définir `VITE_API_URL`
 *   (ex. `https://api.smartfleet.example`). Le suffixe `/api` est ajouté ici.
 */
const RAW = (import.meta.env?.VITE_API_URL ?? '').replace(/\/$/, '')
const API_BASE = RAW ? `${RAW}/api` : '/api'

interface ApiState {
  token: string | null
  setToken: (token: string | null) => void
  fetch: <T = unknown>(endpoint: string, options?: RequestInit) => Promise<T>
  /** Session refusée par le serveur (expirée, fermée, compte désactivé). */
  expire: () => void
  /** Déconnexion : ferme la session sur le serveur, puis dans le navigateur. */
  signOut: () => void
}

export const useApiStore = create<ApiState>((set, get) => ({
  token: typeof window !== 'undefined' ? localStorage.getItem('token') : null,

  setToken: (token) => {
    set({ token })
    if (token) localStorage.setItem('token', token)
    else localStorage.removeItem('token')
  },

  fetch: async <T,>(endpoint: string, options: RequestInit = {}): Promise<T> => {
    const { token } = get()
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    }).catch(() => {
      throw new ApiError(0, 'NETWORK_ERROR', 'Serveur injoignable. Vérifiez votre connexion.')
    })

    if (res.status === 401 && token) {
      // Session expirée, fermée ou compte désactivé. Purger seulement le
      // stockage laissait l'utilisateur sur des écrans en erreur jusqu'au
      // prochain rechargement : sans utilisateur, les routes protégées
      // ramènent à l'écran de connexion, qui explique pourquoi.
      get().expire()
    }

    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      // Une ApiError reste une Error (même message) mais garde le code du
      // refus et, pour une double réservation, les missions en conflit et les
      // engins libres : un simple texte les faisait perdre à l'assistant.
      throw new ApiError(
        res.status,
        body.code || `HTTP_${res.status}`,
        body.message || body.error || `Erreur API (${res.status})`,
        { conflicts: body.conflicts, alternatives: body.alternatives },
      )
    }

    if (res.status === 204) return undefined as T
    return res.json() as Promise<T>
  },

  expire: () => {
    // Plusieurs requêtes parties ensemble reviennent toutes en 401 : seule la
    // première ferme la session. Les suivantes reposaient la marque après que
    // l'écran de connexion l'avait lue, et une déconnexion voulue affichait
    // ensuite « session terminée ».
    if (!get().token && !useAuthStore.getState().user) return
    try {
      sessionStorage.setItem(SESSION_EXPIRED_KEY, '1')
    } catch {
      /* stockage indisponible : la redirection se fait quand même */
    }
    get().setToken(null)
    useAuthStore.getState().logout()
  },

  signOut: () => {
    // Sans cet appel, la session restait valable sur le serveur jusqu'à son
    // expiration, même après « Déconnexion ».
    // Appel direct plutôt que get().fetch : une session déjà expirée
    // répondrait 401 et afficherait « session expirée » après une
    // déconnexion voulue.
    const { token } = get()
    if (token) {
      fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined)
    }
    get().setToken(null)
    useAuthStore.getState().logout()
    try {
      sessionStorage.removeItem(SESSION_EXPIRED_KEY)
    } catch {
      /* stockage indisponible */
    }
  },
}))
