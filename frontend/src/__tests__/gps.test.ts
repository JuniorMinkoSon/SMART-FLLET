import { describe, expect, it } from 'vitest'
import { formatMinutes, gpsState } from '@/utils/gps'
import type { GpsTracker } from '@/utils/gps'

const now = Date.parse('2026-12-30T12:00:00Z')
const tracker = (over: Partial<GpsTracker>): GpsTracker => ({
  vehicleId: 'v', vehicleCode: 'P-1', vehicleType: 'Pelle', deviceId: 'd', latitude: 5, longitude: -4, speed: 0,
  at: '2026-12-30T11:55:00Z', zoneLatitude: null, zoneLongitude: null, zoneRadius: null, outsideZone: false, ...over,
})

describe('Suivi GPS', () => {
  it('donne la situation de l’engin', () => {
    expect(gpsState(tracker({ at: null }), now)).toBe('attente')
    expect(gpsState(tracker({}), now)).toBe('arret')
    expect(gpsState(tracker({ speed: 40 }), now)).toBe('roule')
  })

  it('une position ancienne n’est pas présentée comme actuelle, mais une sortie de zone reste signalée', () => {
    const old = '2026-12-30T10:00:00Z'
    expect(gpsState(tracker({ speed: 40, at: old }), now)).toBe('muet')
    expect(gpsState(tracker({ at: old, outsideZone: true }), now)).toBe('hors_zone')
  })

  it('écrit les durées en clair', () => {
    expect(formatMinutes(45)).toBe('45 min')
    expect(formatMinutes(125)).toBe('2 h 05')
  })
})
