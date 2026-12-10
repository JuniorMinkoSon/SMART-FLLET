import type { VehicleInput } from '@/types'

/**
 * Vérifications faites avant l'envoi.
 *
 * Elles doublent celles du serveur, qui reste juge : le but est de signaler
 * une saisie incomplète sans aller-retour, pas de remplacer les règles.
 */
export function validateVehicleInput(input: VehicleInput, mode: 'create' | 'edit'): string | null {
  if (!input.code.trim()) return 'Le code engin est obligatoire.'
  if (!input.plate.trim()) return "L'immatriculation est obligatoire."

  if (input.manufactureYear.trim()) {
    const year = Number(input.manufactureYear)
    const max = new Date().getFullYear() + 1
    if (!Number.isInteger(year) || year < 1950 || year > max) {
      return `L'année doit être comprise entre 1950 et ${max}.`
    }
  }

  if (mode === 'create') {
    const fuel = Number(input.fuelLevel)
    if (!Number.isFinite(fuel) || fuel < 0 || fuel > 100) {
      return 'Le niveau de carburant est un pourcentage, entre 0 et 100.'
    }
    if (Number(input.initialKm) < 0 || Number(input.initialEngineHours) < 0) {
      return 'Les compteurs ne peuvent pas être négatifs.'
    }
  }

  if (input.ownership === 'EXTERNE') {
    if (!input.ownerCompany.trim()) return 'Indiquez le prestataire qui loue cet engin.'
    if (
      input.contractStartDate &&
      input.contractEndDate &&
      input.contractEndDate < input.contractStartDate
    ) {
      return 'La fin de location précède son début.'
    }
    if (input.rentalRate.trim() && Number(input.rentalRate) < 0) {
      return 'Le tarif de location ne peut pas être négatif.'
    }
  }
  return null
}
