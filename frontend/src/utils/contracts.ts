import type { Vehicle } from '@/types'

/**
 * Préavis avant la fin d'une location, en jours.
 *
 * Même valeur que l'alerte du serveur (AlertService.CONTRACT_WARNING_DAYS) :
 * le tableau de bord et la page Alertes doivent compter les mêmes engins.
 */
export const CONTRACT_WARNING_DAYS = 15

/**
 * Vrai pour un engin loué dont la location est échue ou se termine dans le
 * préavis. Les dates sont comparées au jour, sans heure.
 */
export function isRentalEndingSoon(v: Vehicle, today: Date = new Date()): boolean {
  if (v.ownership !== 'EXTERNE' || !v.contractEndDate) return false
  const end = new Date(`${v.contractEndDate}T00:00:00`)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000)
  return days <= CONTRACT_WARNING_DAYS
}
