/**
 * MISSION ORCHESTRATOR - Service métier centralisé
 * Coordonne les transitions d'état Mission + Vehicle + Driver
 * en s'appuyant sur le store Zustand (source de vérité unique),
 * avec contrôle RBAC via PermissionService.
 */

import { useFleetStore } from '@/store/fleetStore'
import { useAuditStore } from '@/store/auditStore'
import type { Mission, Vehicle, Driver, FuelEntry, ReadingInput, UserRole } from '@/types'
import { permissionService } from './PermissionService'

interface MissionInput {
  site: string
  client?: string
  vehicleId: string
  driverId: string
  startDate: string
  endDate: string
  budget: number
}

class MissionOrchestrator {
  private currentActorId = ''
  private currentActorRole: UserRole = 'admin'

  setActor(actorId: string, actorRole: UserRole) {
    this.currentActorId = actorId
    this.currentActorRole = actorRole
  }

  getActor() {
    return { id: this.currentActorId, role: this.currentActorRole }
  }

  private requirePermission(permission: string) {
    if (!permissionService.hasPermission(this.currentActorRole, permission)) {
      throw new Error(`Action non autorisée pour le rôle ${this.currentActorRole} (${permission})`)
    }
  }

  /** PHASE 1-2 : Création + affectation de mission */
  async createMission(data: MissionInput): Promise<Mission> {
    this.requirePermission('mission.create')
    // Le serveur est le seul juge de la disponibilité, de l'habilitation et
    // des chevauchements. Les contrôles faits ici le contredisaient : état du
    // jour au lieu de la période (un engin en mission aujourd'hui était refusé
    // pour le mois prochain), savoir-faire au lieu des habilitations, et dates
    // comparées comme du texte, qui laissaient passer un chevauchement d'un
    // jour. Son refus remonte tel quel, avec les missions en conflit.
    const mission = await useFleetStore.getState().createMission(data)
    useAuditStore.getState().log({
      actor: this.currentActorId,
      action: 'mission.created',
      missionId: mission.id,
      vehicleId: data.vehicleId,
      driverId: data.driverId,
      details: { site: data.site, budget: data.budget },
    })
    return mission
  }

  /** PHASE 3 : Départ (mission → en_cours, engin → en_mission) */
  async startMission(missionId: string, departure: ReadingInput): Promise<Mission> {
    this.requirePermission('mission.start')
    const state = useFleetStore.getState()
    const mission = state.missions.find((m) => m.id === missionId)
    if (!mission) throw new Error('Mission non trouvée')
    if (mission.status !== 'affectee') throw new Error('Mission non affectée')

    await state.recordDeparture(missionId, departure)
    useAuditStore.getState().log({
      actor: this.currentActorId,
      action: 'mission.started',
      missionId,
      vehicleId: mission.vehicleId,
      driverId: mission.driverId,
      details: { km: departure.km, fuelLevel: departure.fuelLevel },
    })
    const updated = useFleetStore.getState().missions.find((m) => m.id === missionId)
    if (!updated) {
      throw new Error(useFleetStore.getState().error ?? 'Mission introuvable après mise à jour')
    }
    return updated
  }

  /** PHASE 4 : Retour (mission → controle, engin → controle) */
  async returnMission(missionId: string, arrival: ReadingInput): Promise<Mission> {
    this.requirePermission('mission.return')
    const state = useFleetStore.getState()
    const mission = state.missions.find((m) => m.id === missionId)
    if (!mission) throw new Error('Mission non trouvée')
    if (mission.status !== 'en_cours') throw new Error('Mission non en cours')

    await state.recordReturn(missionId, arrival)
    useAuditStore.getState().log({
      actor: this.currentActorId,
      action: 'mission.returned',
      missionId,
      vehicleId: mission.vehicleId,
      driverId: mission.driverId,
      details: { km: arrival.km, fuelLevel: arrival.fuelLevel },
    })
    const updated = useFleetStore.getState().missions.find((m) => m.id === missionId)
    if (!updated) {
      throw new Error(useFleetStore.getState().error ?? 'Mission introuvable après mise à jour')
    }
    return updated
  }

  /** PHASE 5 : Validation du retour (→ cloturee, engin → disponible ou maintenance) */
  async validateReturn(missionId: string, isConform = true, reason?: string): Promise<Mission> {
    this.requirePermission('mission.validate')
    const state = useFleetStore.getState()
    const mission = state.missions.find((m) => m.id === missionId)
    if (!mission) throw new Error('Mission non trouvée')
    if (mission.status !== 'controle') {
      throw new Error('Mission non en contrôle')
    }

    if (isConform) await state.validateReturn(missionId)
    else await state.sendToMaintenance(missionId, reason)
    useAuditStore.getState().log({
      actor: this.currentActorId,
      action: isConform ? 'mission.validated' : 'mission.maintenance',
      missionId,
      vehicleId: mission.vehicleId,
      driverId: mission.driverId,
      details: { conform: isConform },
    })
    const updated = useFleetStore.getState().missions.find((m) => m.id === missionId)
    if (!updated) {
      throw new Error(useFleetStore.getState().error ?? 'Mission introuvable après mise à jour')
    }
    return updated
  }

  /** Carburant */
  async recordFuel(entry: Omit<FuelEntry, 'id'>): Promise<void> {
    this.requirePermission('fuel.create')
    await useFleetStore.getState().addFuelEntry(entry)
  }

  /** Requêtes */
  getEligibleVehicles(): Vehicle[] {
    return useFleetStore.getState().vehicles.filter((v) => v.status === 'disponible')
  }

  getEligibleDrivers(): Driver[] {
    return useFleetStore.getState().drivers.filter((d) => d.status === 'disponible')
  }

  getDriverMissions(driverId: string): Mission[] {
    return useFleetStore.getState().missions.filter((m) => m.driverId === driverId)
  }

  getMissionFuelEntries(missionId: string): FuelEntry[] {
    return useFleetStore.getState().fuelEntries.filter((f) => f.missionId === missionId)
  }
}

export const missionOrchestrator = new MissionOrchestrator()
