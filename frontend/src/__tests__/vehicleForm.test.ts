import { describe, it, expect } from 'vitest'
import {
  emptyVehicleInput,
  toVehicle,
  toVehiclePayload,
  vehicleToInput,
} from '@/services/adapters'
import { validateVehicleInput } from '@/components/fleet/vehicleValidation'
import { isRentalEndingSoon } from '@/utils/contracts'
import type { VehicleInput } from '@/types'

/**
 * Fiche engin : ce qui part au serveur et ce qui en revient.
 *
 * Le formulaire envoyait auparavant un sous-ensemble de la fiche, et la
 * désignation, la provenance et le prestataire saisis étaient perdus sans
 * erreur. Ces tests fixent le contrat du corps de requête.
 */

const externalInput = (): VehicleInput => ({
  ...emptyVehicleInput(),
  code: 'P-011',
  plate: 'CI-1234-AB',
  name: 'Pelle 336E',
  brand: 'Caterpillar',
  model: '336E',
  manufactureYear: '2020',
  site: 'Chantier Bingerville',
  ownership: 'EXTERNE',
  ownerCompany: 'Loxam CI',
  contractReference: 'LOX-118',
  contractStartDate: '2026-09-01',
  contractEndDate: '2026-12-31',
  rentalRate: '150000',
  rentalRateUnit: 'JOUR',
  fuelPaidBy: 'ENTREPRISE',
  maintenancePaidBy: 'PRESTATAIRE',
  initialKm: '1200',
  initialEngineHours: '480',
  fuelLevel: '75',
})

describe('Corps de requête de la fiche engin', () => {
  it('envoie toute la fiche d’un engin loué, contrat compris', () => {
    const body = toVehiclePayload(externalInput(), 'create')
    expect(body).toMatchObject({
      code: 'P-011',
      licensePlate: 'CI-1234-AB',
      name: 'Pelle 336E',
      brand: 'Caterpillar',
      model: '336E',
      manufactureYear: 2020,
      site: 'Chantier Bingerville',
      ownership: 'EXTERNE',
      ownerCompany: 'Loxam CI',
      contractReference: 'LOX-118',
      contractStartDate: '2026-09-01',
      contractEndDate: '2026-12-31',
      rentalRate: 150000,
      rentalRateUnit: 'JOUR',
      fuelPaidBy: 'ENTREPRISE',
      maintenancePaidBy: 'PRESTATAIRE',
      initialKm: 1200,
      initialEngineHours: 480,
      fuelLevel: 75,
    })
  })

  it('n’envoie pas de contrat pour un engin interne', () => {
    const body = toVehiclePayload({ ...externalInput(), ownership: 'INTERNE' }, 'create')
    expect(body.ownerCompany).toBeNull()
    expect(body.rentalRate).toBeNull()
    expect(body.rentalRateUnit).toBeNull()
    expect(body.fuelPaidBy).toBeNull()
  })

  it('n’envoie les compteurs d’entrée qu’à la création', () => {
    const body = toVehiclePayload(externalInput(), 'update')
    expect(body).not.toHaveProperty('initialKm')
    expect(body).not.toHaveProperty('fuelLevel')
  })

  it('n’envoie pas d’unité sans tarif', () => {
    const body = toVehiclePayload({ ...externalInput(), rentalRate: '' }, 'create')
    expect(body.rentalRate).toBeNull()
    expect(body.rentalRateUnit).toBeNull()
  })

  it('transforme les champs vides en valeurs absentes', () => {
    const body = toVehiclePayload({ ...externalInput(), brand: '   ', manufactureYear: '' }, 'update')
    expect(body.brand).toBeNull()
    expect(body.manufactureYear).toBeNull()
  })
})

describe('Aller-retour fiche -> formulaire', () => {
  const dto = {
    id: 'v1',
    code: 'P-011',
    type: 'Pelle',
    name: null,
    plate: 'CI-1234-AB',
    status: 'DISPONIBLE',
    initialKm: 1200,
    km: 1500,
    engineHours: 500,
    fuelLevel: 60,
    condition: 'Moyen',
    ownership: 'EXTERNE',
    ownerCompany: 'Loxam CI',
    rentalRate: 20000,
    rentalRateUnit: 'HEURE',
    fuelPaidBy: 'PRESTATAIRE',
    archived: false,
  }

  it('lit les champs de location et le retrait', () => {
    const v = toVehicle(dto)
    expect(v.rentalRateUnit).toBe('HEURE')
    expect(v.fuelPaidBy).toBe('PRESTATAIRE')
    expect(v.maintenancePaidBy).toBeUndefined()
    expect(v.archived).toBe(false)
    expect(toVehicle({ ...dto, archived: true, archivedAt: '2026-11-02T10:00:00' }).archived).toBe(true)
  })

  it('ne transforme pas le code de repli en désignation saisie', () => {
    // Sans nom d'usage, l'interface affiche le code ; l'édition ne doit pas
    // l'enregistrer comme désignation.
    const input = vehicleToInput(toVehicle(dto))
    expect(input.name).toBe('')
    expect(input.condition).toBe('MOYEN')
    expect(input.rentalRate).toBe('20000')
  })
})

describe('Vérification avant envoi', () => {
  it('accepte une fiche complète', () => {
    expect(validateVehicleInput(externalInput(), 'create')).toBeNull()
  })

  it('exige un prestataire pour un engin externe', () => {
    expect(validateVehicleInput({ ...externalInput(), ownerCompany: ' ' }, 'create'))
      .toMatch(/prestataire/)
  })

  it('refuse une location qui finit avant de commencer', () => {
    expect(validateVehicleInput({ ...externalInput(), contractEndDate: '2026-08-01' }, 'edit'))
      .toMatch(/précède/)
  })

  it('refuse un carburant hors de 0 à 100 % à la création', () => {
    expect(validateVehicleInput({ ...externalInput(), fuelLevel: '120' }, 'create'))
      .toMatch(/pourcentage/)
  })

  it('refuse une année hors bornes', () => {
    expect(validateVehicleInput({ ...externalInput(), manufactureYear: '1890' }, 'edit'))
      .toMatch(/année/)
  })
})

describe('Fin de location proche', () => {
  const today = new Date(2026, 11, 10) // 10 décembre 2026
  const rented = (end?: string) =>
    toVehicle({
      id: 'v1', code: 'P-1', type: 'Pelle', plate: 'X', status: 'DISPONIBLE',
      ownership: 'EXTERNE', contractEndDate: end ?? null,
    })

  it('signale une location qui finit dans le préavis ou déjà échue', () => {
    expect(isRentalEndingSoon(rented('2026-12-20'), today)).toBe(true)
    expect(isRentalEndingSoon(rented('2026-12-01'), today)).toBe(true)
  })

  it('ignore une location lointaine, sans date, ou un engin interne', () => {
    expect(isRentalEndingSoon(rented('2027-02-01'), today)).toBe(false)
    expect(isRentalEndingSoon(rented(undefined), today)).toBe(false)
    expect(isRentalEndingSoon({ ...rented('2026-12-20'), ownership: 'INTERNE' }, today)).toBe(false)
  })
})
