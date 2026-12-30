import { ApiError } from '@/services/apiClient'

/**
 * Le serveur a reconnu une saisie déjà faite. Elle n'est pas interdite (deux
 * péages identiques le même jour existent) : le formulaire affiche le message
 * et propose d'enregistrer quand même.
 */
export function isPossibleDuplicate(err: unknown): boolean {
  return err instanceof ApiError && err.code === 'POSSIBLE_DUPLICATE'
}

/** Valeurs distinctes déjà utilisées, proposées à la saisie. */
export function knownValues(...values: (string | null | undefined)[]): string[] {
  return [...new Set(values.map((v) => v?.trim()).filter((v): v is string => Boolean(v)))].sort((a, b) =>
    a.localeCompare(b, 'fr'),
  )
}
