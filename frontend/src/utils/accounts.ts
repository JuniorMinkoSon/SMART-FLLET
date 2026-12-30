/**
 * Règles des comptes, appliquées avant envoi.
 *
 * Le serveur applique les mêmes : les vérifier ici garde le formulaire ouvert
 * avec un message clair au lieu d'un refus après envoi.
 */

/** BCrypt ne lit que 72 octets ; un accent en occupe deux. */
const MAX_PASSWORD_BYTES = 72

export function passwordError(password: string): string | null {
  if (password.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.'
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return 'Mot de passe trop long : 72 caractères au plus (moins avec des accents).'
  }
  return null
}

export interface PasswordChangeInput {
  current: string
  next: string
  confirm: string
}

export function validatePasswordChange(input: PasswordChangeInput): string | null {
  if (!input.current) return 'Saisissez votre mot de passe actuel.'
  const invalid = passwordError(input.next)
  if (invalid) return invalid
  if (input.next === input.current) return 'Le nouveau mot de passe doit être différent de l’actuel.'
  if (input.next !== input.confirm) return 'Les deux saisies du nouveau mot de passe diffèrent.'
  return null
}

export interface AccountRow {
  id: string
  name: string
  email: string
  role: string
  enabled: boolean
  /** Le compte a encore le mot de passe public du jeu d'essai. */
  publicPassword?: boolean
}

export interface AccountActions {
  canReset: boolean
  canToggle: boolean
  canDelete: boolean
  /** Pourquoi désactiver ou supprimer est impossible, quand ça l'est. */
  reason: string | null
}

/**
 * Actions proposées sur une ligne de l'écran Utilisateurs.
 *
 * Son propre compte se gère depuis « Mon mot de passe » ; le dernier
 * administrateur actif ne peut être ni désactivé ni supprimé, sans quoi
 * plus personne ne pourrait gérer les comptes.
 */
export function accountActions(row: AccountRow, currentUserId: string | undefined, rows: AccountRow[]): AccountActions {
  if (row.id === currentUserId) {
    return { canReset: false, canToggle: false, canDelete: false, reason: 'Votre compte' }
  }
  const activeAdmins = rows.filter((r) => r.role.toUpperCase() === 'ADMIN' && r.enabled).length
  const lastAdmin = row.role.toUpperCase() === 'ADMIN' && row.enabled && activeAdmins <= 1
  if (lastAdmin) {
    return { canReset: true, canToggle: false, canDelete: false, reason: 'Dernier administrateur actif' }
  }
  return { canReset: true, canToggle: true, canDelete: true, reason: null }
}
