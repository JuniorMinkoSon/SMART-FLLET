import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { toExpensePayload, toFuelPayload } from '@/services/adapters'
import { isPossibleDuplicate, knownValues } from '@/utils/duplicates'
import { planInterval, planRemaining, toPlanPayload, validatePlan } from '@/utils/maintenancePlans'
import type { MaintenancePlan } from '@/utils/maintenancePlans'
import { previousMonth, rentalBlocker } from '@/utils/rentals'
import type { RentalLine } from '@/utils/rentals'

describe('Doublons', () => {
  it('distingue un doublon signalé d’un refus', () => {
    expect(isPossibleDuplicate(new ApiError(409, 'POSSIBLE_DUPLICATE', 'x'))).toBe(true)
    expect(isPossibleDuplicate(new ApiError(409, 'PLAN_EXISTS', 'x'))).toBe(false)
    expect(isPossibleDuplicate(new Error('x'))).toBe(false)
  })
  it('n’envoie la confirmation que si elle est donnée', () => {
    const fuel = { missionId: 'm', liters: '50', amount: '1000', station: 'T', km: '', date: '2026-12-01' }
    expect(toFuelPayload(fuel)).not.toHaveProperty('confirmDuplicate')
    expect(toFuelPayload({ ...fuel, confirmDuplicate: true }).confirmDuplicate).toBe(true)
    const expense = { vehicleId: 'v', missionId: '', category: 'PEAGE' as const, label: 'P', amount: '1', date: '2026-12-01', reference: '' }
    expect(toExpensePayload(expense)).not.toHaveProperty('confirmDuplicate')
  })
  it('propose chaque valeur connue une seule fois', () => {
    expect(knownValues('Volvo', ' Volvo ', undefined, '', 'Caterpillar')).toEqual(['Caterpillar', 'Volvo'])
  })
})

describe('Entretiens programmés', () => {
  const input = { vehicleId: 'v', label: ' Vidange ', everyKm: '', everyHours: '250', lastKm: '', lastHours: '0' }
  const plan: MaintenancePlan = {
    id: 'p', vehicleId: 'v', vehicleCode: 'P-1', label: 'Vidange', everyKm: 500, everyHours: 250,
    remainingKm: 40, remainingHours: -12, lastDoneOn: null, state: 'ECHU', open: true,
  }
  it('exige un intervalle et des nombres entiers', () => {
    expect(validatePlan(input)).toBeNull()
    expect(validatePlan({ ...input, everyHours: '' })).toMatch(/intervalle/)
    expect(validatePlan({ ...input, everyHours: '0' })).toMatch(/supérieur à zéro/)
    expect(validatePlan({ ...input, lastKm: '12,5' })).toMatch(/entier/)
  })
  it('garde un compteur à zéro, distinct d’un champ vide', () => {
    expect(toPlanPayload(input)).toEqual({ vehicleId: 'v', label: 'Vidange', everyKm: null, everyHours: 250, lastKm: null, lastHours: 0 })
  })
  it('dit ce qui reste et ce qui est dépassé', () => {
    expect(planInterval(plan)).toBe('500 km ou 250 h')
    expect(planRemaining(plan)).toBe('reste 40 km, dépassé de 12 h')
  })
})

describe('Locations', () => {
  const line: RentalLine = {
    vehicleId: 'v', vehicleCode: 'L-1', vehicleType: 'Pelle', provider: 'X', contractReference: null,
    unit: 'JOUR', rate: 1000, quantity: 3, amount: 3000, billed: 0, alreadyBilled: false,
  }
  it('propose le mois précédent, même en janvier et en mars bissextile', () => {
    expect(previousMonth('2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(previousMonth('2028-03-31')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
  it('explique pourquoi une location ne peut pas être enregistrée', () => {
    expect(rentalBlocker(line, '2026-11-30', '2026-12-30')).toBeNull()
    expect(rentalBlocker(line, '2026-12-30', '2026-12-30')).toBe('Période en cours')
    expect(rentalBlocker({ ...line, rate: null }, '2026-11-30', '2026-12-30')).toBe('Tarif manquant')
    expect(rentalBlocker({ ...line, quantity: 0 }, '2026-11-30', '2026-12-30')).toBe('Aucun usage')
    expect(rentalBlocker({ ...line, alreadyBilled: true }, '2026-11-30', '2026-12-30')).toBe('Déjà enregistrée')
  })
})
