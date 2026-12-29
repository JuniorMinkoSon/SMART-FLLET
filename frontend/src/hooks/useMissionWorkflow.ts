import { useCallback } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useFleetStore } from '@/store/fleetStore'
import { missionOrchestrator } from '@/services/MissionOrchestrator'
import { permissionService } from '@/services/PermissionService'
import type { ReadingInput } from '@/types'

/**
 * useMissionWorkflow - Façade pour orchestrer les workflows métier
 * Vérifie les permissions et appelle MissionOrchestrator + FleetStore
 */
export function useMissionWorkflow() {
  const { user } = useAuthStore()
  const fleetStore = useFleetStore()

  const ensurePermission = useCallback(
    (perm: string) => {
      if (!user) throw new Error('User not authenticated')
      if (!permissionService.hasPermission(user.role, perm)) {
        throw new Error(`Permission denied: ${perm}`)
      }
    },
    [user]
  )

  const ensureActor = useCallback(() => {
    if (!user) throw new Error('User not authenticated')
    missionOrchestrator.setActor(user.id, user.role)
  }, [user])

  // ========== MISSIONS ==========

  const createMission = useCallback(
    (data: {
      site: string
      client?: string
      vehicleId: string
      driverId: string
      startDate: string
      endDate: string
      budget: number
    }) => {
      ensurePermission('mission.create')
      ensureActor()
      return missionOrchestrator.createMission(data)
    },
    [ensurePermission, ensureActor]
  )

  const startMission = useCallback(
    (missionId: string, departure: ReadingInput) => {
      ensurePermission('mission.start')
      ensureActor()
      return missionOrchestrator.startMission(missionId, departure)
    },
    [ensurePermission, ensureActor]
  )

  const returnMission = useCallback(
    (missionId: string, arrival: ReadingInput) => {
      ensurePermission('mission.return')
      ensureActor()
      return missionOrchestrator.returnMission(missionId, arrival)
    },
    [ensurePermission, ensureActor]
  )

  const validateReturn = useCallback(
    (missionId: string, isConform: boolean = true, reason?: string) => {
      ensurePermission('mission.validate')
      ensureActor()
      return missionOrchestrator.validateReturn(missionId, isConform, reason)
    },
    [ensurePermission, ensureActor]
  )

  const getVisibleMissions = useCallback(() => {
    if (!user) return []
    if (user.role === 'conducteur') {
      const driverId = user.driverId
      if (!driverId) return []
      return fleetStore.missions.filter((m) => m.driverId === driverId)
    }
    return fleetStore.missions
  }, [user, fleetStore])

  return { createMission, startMission, returnMission, validateReturn, getVisibleMissions }
}
