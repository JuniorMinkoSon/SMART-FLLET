import type { ChecklistState, InspectionResult } from '@/types'

/** Les quatre points de la checklist du CDC (§5.4), dans l'ordre de saisie. */
export const CHECK_ITEMS: { key: keyof ChecklistState; label: string }[] = [
  { key: 'pneus', label: 'Pneus' },
  { key: 'freins', label: 'Freins' },
  { key: 'eclairage', label: 'Éclairage' },
  { key: 'carrosserie', label: 'Carrosserie' },
]

/**
 * Réponses en cours de saisie : `null` tant que le point n'a pas été regardé.
 *
 * Des cases pré-cochées laissaient valider la checklist sans la lire ; chaque
 * point doit maintenant recevoir une réponse explicite.
 */
export type ChecklistAnswers = Record<keyof ChecklistState, boolean | null>

export function emptyAnswers(): ChecklistAnswers {
  return { pneus: null, freins: null, eclairage: null, carrosserie: null }
}

export function isComplete(a: ChecklistAnswers): boolean {
  return CHECK_ITEMS.every(({ key }) => a[key] !== null)
}

export function toChecklist(a: ChecklistAnswers): ChecklistState {
  return {
    pneus: a.pneus === true,
    freins: a.freins === true,
    eclairage: a.eclairage === true,
    carrosserie: a.carrosserie === true,
  }
}

export function faultsOf(c: ChecklistState | ChecklistAnswers): string[] {
  return CHECK_ITEMS.filter(({ key }) => c[key] === false).map(({ label }) => label.toLowerCase())
}

/**
 * Verdict que le serveur retiendra (InspectionService.resolveResult) : des
 * freins en défaut sont bloquants, tout autre défaut est à surveiller.
 * L'annoncer avant l'envoi évite qu'un départ refusé surprenne le conducteur.
 */
export function expectedResult(c: ChecklistState | ChecklistAnswers): InspectionResult {
  if (c.freins === false) return 'CRITIQUE'
  return faultsOf(c).length > 0 ? 'ATTENTION' : 'OK'
}

export const RESULT_LABELS: Record<InspectionResult, string> = {
  OK: 'Conforme',
  ATTENTION: 'À surveiller',
  CRITIQUE: 'Bloquant',
}

/**
 * Vérifications faites avant l'envoi d'un relevé de départ ou de retour.
 * Mêmes règles que le serveur, qui reste juge : seul le message arrive plus tôt.
 */
export function validateReading(
  input: { km: string; engineHours: string; fuelLevel: number; answers: ChecklistAnswers; anomaly: string },
  reference: { km?: number; engineHours?: number; label: string },
): string | null {
  const km = Number(input.km)
  const hours = Number(input.engineHours)
  if (input.km.trim() === '' || !Number.isInteger(km) || km < 0) {
    return 'Saisissez le kilométrage affiché au compteur.'
  }
  if (input.engineHours.trim() === '' || !Number.isInteger(hours) || hours < 0) {
    return 'Saisissez les heures moteur affichées au compteur.'
  }
  if (reference.km != null && km < reference.km) {
    return `Le kilométrage (${km} km) ne peut pas être inférieur à ${reference.label} (${reference.km} km).`
  }
  if (reference.engineHours != null && hours < reference.engineHours) {
    return `Les heures moteur (${hours} h) ne peuvent pas être inférieures à ${reference.label} (${reference.engineHours} h).`
  }
  if (input.fuelLevel < 0 || input.fuelLevel > 100) {
    return 'Le carburant est un pourcentage, entre 0 et 100.'
  }
  if (!isComplete(input.answers)) {
    return 'Répondez aux quatre points de la checklist.'
  }
  if (faultsOf(input.answers).length > 0 && input.anomaly.trim() === '') {
    return "Décrivez le défaut constaté : l'atelier doit savoir quoi regarder."
  }
  return null
}

/** Ordre de gravité des verdicts. */
export const SEVERITY: InspectionResult[] = ['OK', 'ATTENTION', 'CRITIQUE']

/**
 * Vérifications du contrôle hors mission, avant l'envoi.
 *
 * Le verdict ne peut qu'aggraver celui des quatre points (même règle que le
 * serveur) ; l'aggraver exige de dire pourquoi, sans quoi l'atelier reçoit un
 * engin « bloquant » sans savoir quoi regarder.
 */
export function validateInspection(input: {
  vehicleId: string
  answers: ChecklistAnswers
  declared: InspectionResult | ''
  anomaly: string
  km: string
}): string | null {
  if (!input.vehicleId) return "Choisissez l'engin contrôlé."
  if (!isComplete(input.answers)) return 'Répondez aux quatre points de la checklist.'
  const computed = expectedResult(input.answers)
  const escalated =
    input.declared !== '' && SEVERITY.indexOf(input.declared) > SEVERITY.indexOf(computed)
  if ((faultsOf(input.answers).length > 0 || escalated) && input.anomaly.trim() === '') {
    return "Décrivez le défaut constaté : l'atelier doit savoir quoi regarder."
  }
  if (input.km.trim() !== '') {
    const km = Number(input.km)
    if (!Number.isInteger(km) || km < 0) return 'Le kilométrage doit être un nombre entier positif.'
  }
  return null
}
