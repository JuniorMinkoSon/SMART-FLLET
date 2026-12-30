import { formatNumber } from '@/utils/format'

export interface MaintenancePlan {
  id: string
  vehicleId: string
  vehicleCode: string
  label: string
  everyKm: number | null
  everyHours: number | null
  remainingKm: number | null
  remainingHours: number | null
  lastDoneOn: string | null
  state: 'OK' | 'BIENTOT' | 'ECHU'
  open: boolean
}

/** Saisie du formulaire, telle que tapée. */
export interface PlanInput {
  vehicleId: string
  label: string
  everyKm: string
  everyHours: string
  lastKm: string
  lastHours: string
}

export function planInterval(p: MaintenancePlan): string {
  return [p.everyKm != null && `${formatNumber(p.everyKm)} km`, p.everyHours != null && `${formatNumber(p.everyHours)} h`]
    .filter(Boolean)
    .join(' ou ')
}

/** « reste 40 h », « dépassé de 12 km ». */
export function planRemaining(p: MaintenancePlan): string {
  const part = (n: number | null, unit: string) =>
    n == null
      ? null
      : n > 0
        ? `reste ${formatNumber(n)} ${unit}`
        : n === 0
          ? 'échéance atteinte'
          : `dépassé de ${formatNumber(-n)} ${unit}`
  return [part(p.remainingKm, 'km'), part(p.remainingHours, 'h')].filter(Boolean).join(', ')
}

export function validatePlan(input: PlanInput): string | null {
  if (!input.vehicleId) return 'Choisissez l’engin concerné.'
  if (!input.label.trim()) return 'Nommez l’entretien : vidange, filtres…'
  if (!input.everyKm && !input.everyHours) return 'Indiquez un intervalle en kilomètres, en heures moteur, ou les deux.'
  for (const n of [input.everyKm, input.everyHours]) {
    if (n && (!/^\d+$/.test(n) || Number(n) <= 0)) return 'L’intervalle doit être un nombre entier supérieur à zéro.'
  }
  for (const n of [input.lastKm, input.lastHours]) {
    if (n && !/^\d+$/.test(n)) return 'Le compteur du dernier entretien doit être un nombre entier.'
  }
  return null
}

export function toPlanPayload(input: PlanInput) {
  const num = (s: string) => (s === '' ? null : Number(s))
  return {
    vehicleId: input.vehicleId,
    label: input.label.trim(),
    everyKm: num(input.everyKm),
    everyHours: num(input.everyHours),
    lastKm: num(input.lastKm),
    lastHours: num(input.lastHours),
  }
}
