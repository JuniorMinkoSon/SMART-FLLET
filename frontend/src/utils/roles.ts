import type { UserRole } from '@/types'

/**
 * Les quatre profils de la plateforme.
 *
 * Les codes sont ceux du serveur. Les libellés suivent le vocabulaire du CDC
 * (§5.3.1) et de la fiche de mission : le code « gestionnaire » est le chef de
 * projet, le code « conducteur » est l'opérateur.
 */
export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrateur',
  gestionnaire: 'Chef de projet',
  conducteur: 'Opérateur',
  dg: 'Direction générale',
}

/** Libellé d'un rôle tel que renvoyé par le serveur (« DG », « gestionnaire »…). */
export function roleLabel(role: string | undefined): string {
  if (!role) return ''
  return ROLE_LABELS[role.toLowerCase() as UserRole] ?? role
}

/** Profils qui ouvrent l'espace de gestion (ordinateur). */
export const OFFICE_ROLES: UserRole[] = ['admin', 'gestionnaire', 'dg']

/** Profils qui agissent sur la flotte : créer, affecter, valider, réparer. */
export const MANAGER_ROLES: UserRole[] = ['admin', 'gestionnaire']

/**
 * La direction générale consulte sans agir : les boutons d'action lui sont
 * masqués. Le serveur refuse de toute façon ses écritures (403) ; masquer les
 * boutons évite seulement de lui proposer ce qui échouerait.
 */
export function canManage(role: UserRole | undefined): boolean {
  return role !== undefined && MANAGER_ROLES.includes(role)
}

/** Écran d'arrivée après connexion. */
export function homeFor(role: UserRole): string {
  return role === 'conducteur' ? '/conducteur' : '/dashboard'
}

/** Profils qu'un administrateur crée depuis l'écran Utilisateurs. */
export const ACCOUNT_ROLES: UserRole[] = ['gestionnaire', 'dg', 'admin']

export interface NewAccountInput {
  name: string
  email: string
  password: string
  role: UserRole | ''
}

/**
 * Contrôle avant envoi d'un nouveau compte. Le serveur applique les mêmes
 * règles ; les vérifier ici garde le formulaire ouvert avec un message clair.
 */
export function validateNewAccount(input: NewAccountInput): string | null {
  if (!input.name.trim()) return 'Indiquez le nom de la personne.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return 'Adresse email invalide.'
  if (input.password.length < 8) return 'Le mot de passe provisoire doit contenir au moins 8 caractères.'
  if (!input.role) return 'Choisissez un rôle.'
  if (!ACCOUNT_ROLES.includes(input.role)) {
    return "Un opérateur se crée depuis l'écran Conducteurs, avec sa fiche et ses habilitations."
  }
  return null
}
