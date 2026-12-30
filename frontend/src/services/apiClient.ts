/**
 * Client HTTP unique de l'application.
 *
 * - Base `/api` relative : le proxy Vite relaie vers le backend en dev, et en
 *   production le reverse-proxy sert front et API sur la même origine.
 *   `VITE_API_URL` permet de viser un backend distant.
 * - Traduit les statuts HTTP en erreurs typées pour que l'UI puisse afficher
 *   « session expirée », « accès interdit » ou un conflit d'affectation.
 */

const RAW = (import.meta.env?.VITE_API_URL ?? '').replace(/\/$/, '')
export const API_BASE = RAW ? `${RAW}/api` : '/api'

const TOKEN_KEY = 'token'
const USER_KEY = 'user'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* stockage indisponible (navigation privée) : la session reste en mémoire */
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  } catch {
    /* ignore */
  }
}

/** Détail d'une mission en conflit renvoyé par l'anti-overbooking. */
export interface ConflictDetail {
  missionId: string
  missionCode: string
  site: string
  startDate: string
  endDate: string
  status: string
}

/** Engin alternatif réellement libre sur la période. */
export interface AlternativeVehicle {
  id: string
  code: string
  type: string
  status: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** Renseignés uniquement pour un 409 d'anti-overbooking. */
  readonly conflicts?: ConflictDetail[]
  readonly alternatives?: AlternativeVehicle[]

  constructor(
    status: number,
    code: string,
    message: string,
    extra?: { conflicts?: ConflictDetail[]; alternatives?: AlternativeVehicle[] },
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.conflicts = extra?.conflicts
    this.alternatives = extra?.alternatives
  }

  /** Le backend est joignable mais refuse : distinguer d'une panne réseau. */
  get isUnauthenticated() {
    return this.status === 401
  }
  get isForbidden() {
    return this.status === 403
  }
  get isConflict() {
    return this.status === 409
  }
  /** Serveur pas joint : pas de réseau, ou relais sans réponse derrière lui. */
  get isNetwork() {
    return [0, 502, 503, 504].includes(this.status)
  }
}

/** Notifie l'application qu'il faut revenir à l'écran de connexion. */
type SessionExpiredHandler = () => void
let onSessionExpired: SessionExpiredHandler | null = null
export function setSessionExpiredHandler(handler: SessionExpiredHandler | null) {
  onSessionExpired = handler
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  /** Ne pas déclencher la redirection globale sur 401 (écran de login). */
  skipAuthRedirect?: boolean
  /** Rend le contenu du fichier au lieu de lire du JSON. */
  asBlob?: boolean
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, skipAuthRedirect, asBlob, headers, ...rest } = options
  const token = getToken()

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: {
        // Un formulaire avec fichier : le navigateur pose lui-même le type et sa frontière.
        ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Serveur injoignable. Vérifiez votre connexion.')
  }

  if (response.status === 204) return undefined as T
  if (response.ok && asBlob) return (await response.blob()) as T

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    const code = payload?.code ?? `HTTP_${response.status}`
    const message = payload?.message ?? defaultMessage(response.status)

    /*
     * Un 403 sans jeton en main n'est pas un refus de droits : c'est une
     * session absente ou expirée. Le traiter comme tel évite de laisser
     * l'utilisateur devant « vous n'avez pas les droits » sur un écran qu'il
     * a pourtant le droit de voir, sans pouvoir se reconnecter.
     * Avec un jeton, le 403 reste un vrai refus et n'entraîne pas de purge.
     */
    const sessionLost =
      response.status === 401 || (response.status === 403 && !token)

    if (sessionLost && !skipAuthRedirect) {
      clearSession()
      onSessionExpired?.()
    }

    throw new ApiError(response.status, code, message, {
      conflicts: payload?.conflicts,
      alternatives: payload?.alternatives,
    })
  }

  return payload as T
}

function defaultMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Requête invalide.'
    case 401:
      return 'Session expirée, veuillez vous reconnecter.'
    case 403:
      return "Vous n'avez pas les droits nécessaires pour cette action."
    case 404:
      return 'Ressource introuvable.'
    case 409:
      return 'Conflit détecté.'
    default:
      return 'Une erreur est survenue.'
  }
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'PUT', body }),
  blob: (path: string) => apiFetch<Blob>(path, { method: 'GET', asBlob: true }),
  del: <T>(path: string, options?: RequestOptions) =>
    apiFetch<T>(path, { ...options, method: 'DELETE' }),
}
