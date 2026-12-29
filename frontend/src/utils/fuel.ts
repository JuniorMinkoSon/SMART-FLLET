import type { FuelEntry, FuelInput, Mission, Vehicle } from '@/types'

/** Véhicules routiers : leur consommation se mesure aux 100 km, celle des engins à l'heure moteur. */
const ROAD_TYPES = ['camion', 'véhicule léger']

export type ConsumptionUnit = 'L/100 km' | 'L/h'

export function consumptionUnit(vehicleType: string): ConsumptionUnit {
  return ROAD_TYPES.includes(vehicleType.trim().toLowerCase()) ? 'L/100 km' : 'L/h'
}

/** Mêmes règles que le serveur, pour garder le formulaire ouvert avec un message précis. */
export function validateFuel(input: FuelInput, today: string): string | null {
  if (!input.missionId) return 'Choisissez la mission concernée.'
  const liters = Number(input.liters.replace(',', '.'))
  if (!input.liters.trim() || !Number.isFinite(liters) || liters <= 0) {
    return 'Le volume doit être un nombre de litres supérieur à zéro.'
  }
  if (!/^\d+$/.test(input.amount.trim()) || Number(input.amount) <= 0) {
    return 'Le montant doit être un nombre entier de francs CFA, supérieur à zéro.'
  }
  if (!input.station.trim()) return 'Indiquez la station.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return 'Indiquez la date du plein.'
  if (input.date > today) return 'La date du plein ne peut pas être dans le futur.'
  if (input.km.trim() && !/^\d+$/.test(input.km.trim())) return 'Le compteur doit être un nombre entier de kilomètres.'
  return null
}

/**
 * Consommation réelle sur un ensemble de missions rentrées (CDC §5.5).
 *
 * Seules comptent les missions qui ont au moins un plein : les kilomètres
 * d'une mission sans plein saisi, comptés avec zéro litre, faisaient baisser
 * la moyenne sans raison.
 */
export function consumption(
  missions: readonly Mission[],
  fuelEntries: readonly FuelEntry[],
  unit: ConsumptionUnit,
): number | null {
  let liters = 0
  let work = 0
  for (const m of missions) {
    if (!m.departure || !m.arrival) continue
    const filled = fuelEntries.filter((f) => f.missionId === m.id).reduce((s, f) => s + f.liters, 0)
    if (filled <= 0) continue
    liters += filled
    work += unit === 'L/h' ? m.arrival.engineHours - m.departure.engineHours : m.arrival.km - m.departure.km
  }
  if (work <= 0 || liters <= 0) return null
  return unit === 'L/h' ? liters / work : (liters / work) * 100
}

export function formatConsumption(value: number | null, unit: ConsumptionUnit): string {
  if (value === null) return '—'
  return `${value.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${unit}`
}

/** Consommation moyenne de la flotte pour une unité : les engins à l'heure, les véhicules aux 100 km. */
export function fleetConsumption(
  missions: readonly Mission[],
  vehicles: readonly Vehicle[],
  fuelEntries: readonly FuelEntry[],
  unit: ConsumptionUnit,
): number | null {
  const ids = new Set(vehicles.filter((v) => consumptionUnit(v.type) === unit).map((v) => v.id))
  return consumption(missions.filter((m) => ids.has(m.vehicleId)), fuelEntries, unit)
}
