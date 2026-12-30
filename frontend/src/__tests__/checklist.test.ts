import { describe, it, expect } from 'vitest'
import {
  emptyAnswers, expectedResult, faultsOf, toChecklist, validateInspection, validateReading,
} from '@/utils/checklist'
import type { ChecklistAnswers } from '@/utils/checklist'
import { attachChecks, toMission, toReadingPayload } from '@/services/adapters'
import type { Inspection } from '@/types'

/**
 * Contrôles de départ et de retour (CDC §5.4).
 *
 * Avant ce module, la checklist saisie par le conducteur restait sur son
 * téléphone, et la page Contrôles affichait les quatre points en défaut sur
 * chaque retour.
 */

const allOk: ChecklistAnswers = { pneus: true, freins: true, eclairage: true, carrosserie: true }

describe('Verdict annoncé avant l’envoi', () => {
  it('suit la règle du serveur : freins bloquants, autres défauts à surveiller', () => {
    expect(expectedResult(allOk)).toBe('OK')
    expect(expectedResult({ ...allOk, eclairage: false })).toBe('ATTENTION')
    expect(expectedResult({ ...allOk, freins: false })).toBe('CRITIQUE')
  })

  it('nomme les points en défaut', () => {
    expect(faultsOf({ ...allOk, pneus: false, carrosserie: false })).toEqual(['pneus', 'carrosserie'])
    // Un point sans réponse n'est pas un défaut.
    expect(faultsOf(emptyAnswers())).toEqual([])
  })
})

describe('Relevé du conducteur', () => {
  const input = (over: Partial<Parameters<typeof validateReading>[0]> = {}) => ({
    km: '1010', engineHours: '502', fuelLevel: 75, answers: allOk, anomaly: '', ...over,
  })
  const ref = { km: 1000, engineHours: 500, label: "le dernier relevé de l'engin" }

  it('accepte un relevé complet', () => {
    expect(validateReading(input(), ref)).toBeNull()
  })

  it('exige une réponse à chaque point, sans cases pré-cochées', () => {
    expect(validateReading(input({ answers: emptyAnswers() }), ref)).toMatch(/quatre points/)
  })

  it('exige une description dès qu’un point est en défaut', () => {
    expect(validateReading(input({ answers: { ...allOk, freins: false } }), ref)).toMatch(/Décrivez/)
    expect(validateReading(input({ answers: { ...allOk, freins: false }, anomaly: 'Pédale molle' }), ref))
      .toBeNull()
  })

  it('refuse un compteur qui recule', () => {
    expect(validateReading(input({ km: '990' }), ref)).toMatch(/1000 km/)
    expect(validateReading(input({ engineHours: '499' }), ref)).toMatch(/500 h/)
  })

  it('refuse un compteur vide', () => {
    expect(validateReading(input({ km: '' }), ref)).toMatch(/kilométrage/)
  })
})

describe('Contrôle hors mission', () => {
  const base = { vehicleId: 'v1', answers: allOk, declared: '' as const, anomaly: '', km: '1200' }

  it('accepte un contrôle conforme sans observation', () => {
    expect(validateInspection(base)).toBeNull()
  })

  it('exige de dire pourquoi un engin conforme est jugé bloquant', () => {
    expect(validateInspection({ ...base, declared: 'CRITIQUE' })).toMatch(/Décrivez/)
    expect(validateInspection({ ...base, declared: 'CRITIQUE', anomaly: 'Fuite hydraulique' })).toBeNull()
  })

  it('exige un engin', () => {
    expect(validateInspection({ ...base, vehicleId: '' })).toMatch(/engin/)
  })
})

describe('Corps de requête du départ et du retour', () => {
  it('envoie la checklist avec le vocabulaire du serveur', () => {
    const body = toReadingPayload({
      km: 1010, engineHours: 502, fuelLevel: 75,
      checklist: toChecklist({ ...allOk, eclairage: false }),
      anomaly: '  Feu arrière HS ',
    })
    expect(body).toEqual({
      km: 1010,
      engineHours: 502,
      fuel: 75,
      checklist: { tyresOk: true, brakesOk: true, lightsOk: false, bodyworkOk: true },
      anomaly: 'Feu arrière HS',
    })
  })

  it('n’envoie pas d’observation vide', () => {
    const body = toReadingPayload({ km: 1, engineHours: 1, fuelLevel: 1, checklist: toChecklist(allOk), anomaly: ' ' })
    expect(body.anomaly).toBeNull()
  })
})

describe('Checklist rattachée aux relevés', () => {
  const mission = toMission({
    id: 'm1', code: 'M-001', site: 'Bingerville', startDate: '2027-03-01T08:00:00',
    endDate: '2027-03-05T18:00:00', status: 'CONTROLE', vehicleId: 'v1', driverId: 'd1',
    departureKm: 1010, departureEngineHours: 502, departureFuel: 75,
    arrivalKm: 1137, arrivalEngineHours: 509, arrivalFuel: 31,
  })
  const check = (over: Partial<Inspection>): Inspection => ({
    id: 'i', vehicleId: 'v1', vehicleCode: 'P-1', missionId: 'm1', type: 'AVANT_DEPART',
    tyresOk: true, brakesOk: true, lightsOk: true, bodyworkOk: true, result: 'OK',
    createdAt: '2027-03-01T08:00:00', ...over,
  })

  it('associe le contrôle avant départ au départ et celui de retour au retour', () => {
    const [m] = attachChecks([mission], [
      check({ id: 'a', inspectorName: 'Awa Konan' }),
      check({ id: 'b', type: 'APRES_MISSION', bodyworkOk: false, result: 'ATTENTION', anomaly: 'Rétro cassé' }),
    ])
    expect(m.departure?.checklist?.carrosserie).toBe(true)
    expect(m.departure?.inspectorName).toBe('Awa Konan')
    expect(m.arrival?.checklist?.carrosserie).toBe(false)
    expect(m.arrival?.result).toBe('ATTENTION')
    expect(m.arrival?.anomaly).toBe('Rétro cassé')
  })

  it('retient le dernier contrôle avant départ, celui qui a autorisé le départ', () => {
    const [m] = attachChecks([mission], [
      check({ id: 'refuse', brakesOk: false, result: 'CRITIQUE', createdAt: '2027-03-01T07:00:00' }),
      check({ id: 'autorise', createdAt: '2027-03-01T09:00:00' }),
    ])
    expect(m.departure?.result).toBe('OK')
    // L'heure du départ est celle du contrôle, pas la date prévue.
    expect(m.departure?.time).toBe('2027-03-01T09:00:00')
  })

  it('ignore les contrôles d’une autre mission', () => {
    const [m] = attachChecks([mission], [check({ missionId: 'autre' })])
    expect(m.departure?.checklist).toBeUndefined()
  })
})
