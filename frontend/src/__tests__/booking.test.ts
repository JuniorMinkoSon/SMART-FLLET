import { describe, expect, it } from 'vitest'
import {
  addDays, conflictLabel, daysBetween, departureTiming, driverAgenda, isBookedOn, isQualified,
  activeMission, isFreeFor, isOpen, mondayOf, planningBars,
} from '@/utils/booking'
import type { Mission, MissionStatus } from '@/types'

function mission(code: string, status: MissionStatus, start: string, end: string, extra: Partial<Mission> = {}): Mission {
  return {
    id: code, code, site: 'Chantier', vehicleId: 'v1', driverId: 'd1',
    startDate: `${start}T00:00:00`, endDate: `${end}T23:59:59`, budget: 0, status, timeline: [],
    ...extra,
  }
}

describe('jours de calendrier', () => {
  it('ajoute des jours en passant les mois et les années', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(daysBetween('2026-12-28', '2027-01-02')).toBe(5)
  })

  it('trouve le lundi de la semaine', () => {
    expect(mondayOf('2026-12-10')).toBe('2026-12-07') // jeudi
    expect(mondayOf('2026-12-13')).toBe('2026-12-07') // dimanche
    expect(mondayOf('2026-12-07')).toBe('2026-12-07')
  })
})

describe('habilitation', () => {
  it('compare sans tenir compte de la casse ni des espaces', () => {
    expect(isQualified(['Pelle', 'Camion'], 'pelle')).toBe(true)
    expect(isQualified([' Chariot élévateur '], 'Chariot élévateur')).toBe(true)
    expect(isQualified(['Camion'], 'Chargeuse')).toBe(false)
    expect(isQualified([], 'Pelle')).toBe(false)
  })
})

describe('mission de l’opérateur', () => {
  it('montre la mission en cours même créée après une mission future', () => {
    const later = mission('MS-1', 'affectee', '2027-01-10', '2027-01-12')
    const now = mission('MS-2', 'en_cours', '2026-12-09', '2026-12-11')
    const agenda = driverAgenda([later, now], 'd1')
    expect(agenda.current?.code).toBe('MS-2')
    expect(agenda.upcoming.map((m) => m.code)).toEqual(['MS-1'])
  })

  it('après un retour, la prochaine mission passe devant celle qui attend son contrôle', () => {
    const returned = mission('MS-1', 'controle', '2026-12-01', '2026-12-03')
    const second = mission('MS-3', 'affectee', '2026-12-20', '2026-12-21')
    const first = mission('MS-2', 'affectee', '2026-12-12', '2026-12-13')
    const agenda = driverAgenda([returned, second, first], 'd1')
    expect(agenda.current?.code).toBe('MS-2')
    expect(agenda.upcoming.map((m) => m.code)).toEqual(['MS-3'])
    expect(agenda.awaitingControl.map((m) => m.code)).toEqual(['MS-1'])
  })

  it('ignore les missions clôturées et celles des autres', () => {
    const agenda = driverAgenda([
      mission('MS-1', 'cloturee', '2026-12-01', '2026-12-02'),
      mission('MS-2', 'affectee', '2026-12-12', '2026-12-13', { driverId: 'd2' }),
    ], 'd1')
    expect(agenda.current).toBeUndefined()
    expect(driverAgenda([mission('MS-3', 'affectee', '2026-12-12', '2026-12-13')], undefined).current).toBeUndefined()
  })

  it('situe le départ par rapport à la période prévue', () => {
    const m = mission('MS-1', 'affectee', '2026-12-12', '2026-12-14')
    expect(departureTiming(m, '2026-12-10')).toEqual({ kind: 'early', planned: '2026-12-12' })
    expect(departureTiming(m, '2026-12-12')).toEqual({ kind: 'due' })
    expect(departureTiming(m, '2026-12-14')).toEqual({ kind: 'due' })
    expect(departureTiming(m, '2026-12-15')).toEqual({ kind: 'late', ended: '2026-12-14' })
  })
})

describe('planning', () => {
  it('coupe les barres aux bords de la fenêtre', () => {
    const bars = planningBars([
      mission('MS-1', 'en_cours', '2026-12-05', '2026-12-08'),
      mission('MS-2', 'affectee', '2026-12-18', '2026-12-30'),
    ], 'v1', '2026-12-07', 14)
    expect(bars.map((b) => [b.mission.code, b.from, b.span, b.startsBefore, b.endsAfter])).toEqual([
      ['MS-1', 0, 2, true, false],
      ['MS-2', 11, 3, false, true],
    ])
  })

  it('empile sur deux lignes des missions qui se recouvrent', () => {
    const bars = planningBars([
      mission('MS-1', 'cloturee', '2026-12-08', '2026-12-10'),
      mission('MS-2', 'affectee', '2026-12-10', '2026-12-11'),
      mission('MS-3', 'affectee', '2026-12-12', '2026-12-12'),
    ], 'v1', '2026-12-07', 7)
    expect(bars.map((b) => b.lane)).toEqual([0, 1, 0])
  })

  it('ne compte comme réservés que les jours d’une mission ouverte', () => {
    const bars = planningBars([
      mission('MS-1', 'cloturee', '2026-12-07', '2026-12-08'),
      mission('MS-2', 'affectee', '2026-12-10', '2026-12-10'),
    ], 'v1', '2026-12-07', 7)
    expect([0, 1, 2, 3].map((c) => isBookedOn(bars, c))).toEqual([false, false, false, true])
    expect(planningBars(bars.map((b) => b.mission), 'autre', '2026-12-07', 7)).toEqual([])
  })

  it('décrit une mission en conflit', () => {
    expect(conflictLabel({ missionCode: 'MS-4', site: 'Nord', startDate: '2026-12-12T00:00:00', endDate: '2026-12-14T23:59:59' }))
      .toBe('MS-4 · Nord · du 12 au 14 décembre 2026')
  })
})

describe('missions annulées', () => {
  const cancelled = mission('MS-9', 'annulee', '2026-12-08', '2026-12-10')

  it('n’occupent ni le planning ni l’opérateur', () => {
    expect(isOpen(cancelled)).toBe(false)
    expect(planningBars([cancelled], 'v1', '2026-12-07', 14)).toEqual([])
    expect(driverAgenda([cancelled], 'd1').current).toBeUndefined()
  })

  it('la mission active d’un engin est celle qui roule, pas la suivante', () => {
    const next = mission('MS-1', 'affectee', '2027-01-10', '2027-01-12')
    const now = mission('MS-2', 'en_cours', '2026-12-09', '2026-12-11')
    expect(activeMission([cancelled, next, now], 'v1')?.code).toBe('MS-2')
    expect(activeMission([cancelled, next], 'v1')?.code).toBe('MS-1')
    expect(activeMission([cancelled], 'v1')).toBeUndefined()
  })
})

describe('réaffectation : disponibilité hors de la mission elle-même', () => {
  const own = {
    missionId: 'm1', missionCode: 'MS-1', site: 'A', startDate: '', endDate: '', status: 'AFFECTEE',
  }
  it('ignore sa propre réservation, pas celle d’une autre mission', () => {
    expect(isFreeFor({ free: false, status: 'RESERVE', conflicts: [own] }, 'm1')).toBe(true)
    expect(isFreeFor({ free: false, status: 'RESERVE', conflicts: [own, { ...own, missionId: 'm2' }] }, 'm1')).toBe(false)
  })
  it('un engin immobilisé reste indisponible', () => {
    expect(isFreeFor({ free: false, status: 'MAINTENANCE', conflicts: [own] }, 'm1')).toBe(false)
    expect(isFreeFor({ free: false, status: 'HORS_SERVICE', conflicts: [] }, 'm1')).toBe(false)
  })
})
