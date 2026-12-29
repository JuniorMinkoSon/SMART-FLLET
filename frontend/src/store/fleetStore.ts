import { create } from 'zustand'
import { useApiStore } from './apiStore'
import { useAuthStore } from './authStore'
import {
  toVehicle, toDriver, toMission, toAlert, toFuelEntry, toVehiclePayload, toReadingPayload, attachChecks,
  toExpense, toExpensePayload, toFuelPayload,
} from '@/services/adapters'
import type { ExpenseDto } from '@/services/adapters'
import { insertByDate } from '@/utils/expenses'
import type {
  Vehicle, Driver, Mission, FuelEntry, Expense, FleetAlert, ReadingInput,
  Inspection, Maintenance, InspectionType, InspectionResult,
  MaintenanceType, VehicleCondition, VehicleInput, ArchiveVehicleInput, ExpenseInput, FuelInput,
} from '@/types'

/**
 * État de la flotte, alimenté par le serveur.
 *
 * Ce magasin ne détient aucune donnée simulée : tout vient de l'API et y
 * retourne. Il joue le rôle de cache partagé entre les écrans — quatorze pages
 * lisent le même état, et un rechargement après écriture suffit à les remettre
 * toutes d'accord, sans que chacune ait à réinterroger le serveur.
 *
 * Les écritures suivent toujours le même schéma : appel serveur, puis
 * rechargement. Mettre l'état à jour localement en même temps donnerait une
 * réponse plus vive mais laisserait l'écran diverger de la base dès qu'une règle
 * serveur intervient — l'anti-surréservation, un changement de statut en
 * cascade. Ici l'affichage montre toujours ce qui est réellement enregistré.
 */

interface FleetState {
  /** Parc courant : les engins retirés n'y figurent pas. */
  vehicles: Vehicle[]
  /** Engins retirés du parc, chargés à la demande. */
  archivedVehicles: Vehicle[]
  drivers: Driver[]
  missions: Mission[]
  fuelEntries: FuelEntry[]
  expenses: Expense[]
  alerts: FleetAlert[]
  inspections: Inspection[]
  maintenances: Maintenance[]

  /** Vrai pendant le premier chargement, pour distinguer « vide » de « pas encore lu ». */
  loading: boolean
  /** Message d'erreur du dernier appel, à afficher tel quel. */
  error: string | null
  /** Faux tant qu'aucun chargement n'a abouti. */
  loaded: boolean

  /** Charge l'ensemble de la flotte. Appelé au montage de l'espace connecté. */
  load: () => Promise<void>
  /** Recharge sans repasser par l'état de chargement initial. */
  refresh: () => Promise<void>

  /*
   * Écritures sur le parc. Elles lèvent l'erreur du serveur au lieu de la
   * ranger dans `error` : celle-ci est affichée en tête de page comme une
   * panne de chargement, alors qu'un code en double ou une mission en cours
   * se corrige dans le formulaire qui l'a provoqué.
   */

  /** Ajoute un engin et retourne sa fiche. */
  addVehicle: (input: VehicleInput) => Promise<Vehicle>
  updateVehicle: (id: string, input: VehicleInput) => Promise<Vehicle>
  /** Retire l'engin du parc ; son historique reste consultable. */
  archiveVehicle: (id: string, input: ArchiveVehicleInput) => Promise<void>
  restoreVehicle: (id: string) => Promise<void>
  /** Suppression définitive, refusée par le serveur si l'engin a un historique. */
  deleteVehicle: (id: string) => Promise<void>
  loadArchivedVehicles: () => Promise<void>
  /**
   * Crée un conducteur et son compte d'accès.
   *
   * Retourne le mot de passe appliqué : c'est la seule occasion de l'afficher,
   * il est haché côté serveur et ne pourra plus être relu.
   */
  addDriver: (
    d: Omit<Driver, 'id'> & { password?: string }
  ) => Promise<{ password: string; generated: boolean } | null>

  /** Réinitialise l'accès d'un conducteur et retourne le nouveau mot de passe. */
  resetDriverPassword: (driverId: string, password?: string) => Promise<string | null>
  createMission: (data: {
    site: string
    client?: string
    vehicleId: string
    driverId: string
    startDate: string
    endDate: string
    budget: number
  }) => Promise<Mission>
  /**
   * Départ et retour, checklist comprise. Lèvent le message du serveur en cas
   * de refus (compteur qui recule, départ bloqué par un contrôle) : le
   * formulaire du conducteur l'affiche et reste ouvert.
   */
  recordDeparture: (missionId: string, reading: ReadingInput) => Promise<void>
  recordReturn: (missionId: string, reading: ReadingInput) => Promise<void>
  /** Validation du retour. Lève le message du serveur en cas de refus. */
  validateReturn: (missionId: string) => Promise<void>
  /** Change l'engin ou l'opérateur avant le départ. Lève l'erreur du serveur en cas de refus. */
  reassignMission: (
    missionId: string,
    changes: { vehicleId?: string; driverId?: string },
  ) => Promise<void>
  /** Annule une mission pas encore partie. Lève l'erreur du serveur en cas de refus. */
  cancelMission: (missionId: string, reason: string) => Promise<void>
  /** Retour non conforme : ouvre une intervention avec le motif. */
  sendToMaintenance: (missionId: string, reason?: string) => Promise<void>
  /** Enregistre un plein. Lève le message du serveur en cas de refus. */
  addFuelEntry: (input: FuelInput) => Promise<void>
  /** Supprime un plein erroné. Lève le message du serveur en cas de refus. */
  deleteFuelEntry: (id: string) => Promise<void>
  /** Enregistre une dépense. Lève le message du serveur en cas de refus. */
  addExpense: (input: ExpenseInput) => Promise<Expense>
  /** Supprime une saisie erronée. Lève le message du serveur en cas de refus. */
  deleteExpense: (id: string) => Promise<void>
  /** Enregistre un contrôle. Un verdict critique immobilise le véhicule côté serveur. */
  recordInspection: (input: {
    vehicleId: string
    missionId?: string
    type: InspectionType
    tyresOk: boolean
    brakesOk: boolean
    lightsOk: boolean
    bodyworkOk: boolean
    result?: InspectionResult
    anomaly?: string
    kmReading?: number
  }) => Promise<void>

  scheduleMaintenance: (input: {
    vehicleId: string
    type: MaintenanceType
    description: string
    scheduledDate?: string
    provider?: string
  }) => Promise<boolean>

  startMaintenance: (id: string) => Promise<boolean>

  /** Le coût est exigé : sans lui l'intervention sort des indicateurs de flotte. */
  completeMaintenance: (id: string, input: {
    cost: number
    provider?: string
    notes?: string
    resultingCondition?: VehicleCondition
  }) => Promise<boolean>

  cancelMaintenance: (id: string) => Promise<boolean>

  markAlertsRead: () => void
  /** Relit les alertes après une action qui les change sans toucher au reste. */
  refreshAlerts: () => Promise<void>
}

/** Message lisible : l'écran affiche cette chaîne telle quelle. */
function describe(err: unknown): string {
  if (err instanceof Error) return err.message
  return 'Le serveur est injoignable.'
}

/** Les dates de mission sont saisies au jour ; le serveur attend une date seule. */
function toDateOnly(value: string): string {
  return value.length > 10 ? value.slice(0, 10) : value
}

/** État vide : au démarrage, et à chaque changement de compte. */
const EMPTY = {
  vehicles: [] as Vehicle[],
  archivedVehicles: [] as Vehicle[],
  drivers: [] as Driver[],
  missions: [] as Mission[],
  fuelEntries: [] as FuelEntry[],
  expenses: [] as Expense[],
  alerts: [] as FleetAlert[],
  inspections: [] as Inspection[],
  maintenances: [] as Maintenance[],
  loading: false,
  error: null as string | null,
  loaded: false,
}

export const useFleetStore = create<FleetState>((set, get) => ({
  ...EMPTY,

  load: async () => {
    set({ loading: true, error: null })
    await get().refresh()
    set({ loading: false, loaded: true })
  },

  refresh: async () => {
    const api = useApiStore.getState()

    // Un conducteur et un gestionnaire ne lisent pas les mêmes routes.
    //
    // La liste complète des conducteurs et celle de toutes les missions sont
    // réservées aux rôles de gestion : les demander en tant que conducteur
    // renvoie 403. Ces deux appels n'étaient pas rattrapés, donc le
    // `Promise.all` échouait en entier et l'application du conducteur restait
    // vide — pas seulement ses collègues, mais sa mission, son engin et ses
    // compteurs. Les routes personnelles (`/me`) portent les mêmes données
    // pour la seule personne connectée.
    const isDriver = useAuthStore.getState().user?.role === 'conducteur'
    const optional = (path: string): Promise<unknown[]> =>
      api.fetch<unknown[]>(path).catch(() => [] as unknown[])
    const managed = (path: string): Promise<unknown[]> =>
      isDriver ? Promise.resolve([]) : optional(path)

    try {
      // Les lectures partent ensemble : elles sont indépendantes, et les
      // enchaîner multiplierait le temps d'affichage du tableau de bord.
      const [vehicles, drivers, missions, alerts, fuel, inspections, maintenances, expenses] =
        await Promise.all([
        api.fetch<unknown[]>('/vehicles'),
        isDriver
          // Sa fiche seule, présentée comme une liste d'un élément : les écrans
          // résolvent le conducteur de la même façon quel que soit le rôle.
          ? api.fetch<unknown>('/drivers/me')
              .then((d) => (d ? [d] : []))
              .catch(() => [] as unknown[])
          : api.fetch<unknown[]>('/drivers'),
        isDriver
          ? api.fetch<unknown[]>('/missions/me')
          : api.fetch<unknown[]>('/missions'),
        // Alertes, contrôles et atelier ne sont lisibles que par les rôles de
        // gestion : un conducteur ne les demande pas. Pour les pleins et les
        // dépenses, il lit les siens. Un refus ne doit pas vider la flotte.
        managed('/alerts'),
        optional(isDriver ? '/fuel-entries/me' : '/fuel-entries'),
        managed('/inspections'),
        managed('/maintenances'),
        optional(isDriver ? '/expenses/me' : '/expenses'),
      ])

      set({
        vehicles: (vehicles ?? []).map((v) => toVehicle(v as never)),
        drivers: (drivers ?? []).map((d) => toDriver(d as never)),
        // La checklist de chaque départ et retour vient des contrôles, lisibles
        // par les rôles de gestion seulement.
        missions: attachChecks(
          (missions ?? []).map((m) => toMission(m as never)),
          (inspections ?? []) as Inspection[],
        ),
        alerts: (alerts ?? []).map((a) => toAlert(a as never)),
        fuelEntries: (fuel ?? []).map((e) => toFuelEntry(e as never)),
        // Contrôles et interventions arrivent déjà au bon format : le serveur
        // les expose avec le vocabulaire de l'interface.
        inspections: (inspections ?? []) as Inspection[],
        maintenances: (maintenances ?? []) as Maintenance[],
        expenses: (expenses ?? []).map((e) => toExpense(e as ExpenseDto)),
        error: null,
      })
    } catch (err) {
      // L'état précédent est conservé : effacer la flotte sur un incident
      // réseau ferait croire à une flotte vide.
      set({ error: describe(err) })
    }
  },

  addVehicle: async (input) => {
    const api = useApiStore.getState()
    // Le formulaire envoyait auparavant un sous-ensemble de la fiche : la
    // désignation, la provenance et le prestataire saisis étaient perdus.
    const created = await api.fetch<unknown>('/vehicles', {
      method: 'POST',
      body: JSON.stringify(toVehiclePayload(input, 'create')),
    })
    await get().refresh()
    return toVehicle(created as never)
  },

  updateVehicle: async (id, input) => {
    const api = useApiStore.getState()
    const updated = await api.fetch<unknown>(`/vehicles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(toVehiclePayload(input, 'update')),
    })
    await get().refresh()
    return toVehicle(updated as never)
  },

  archiveVehicle: async (id, input) => {
    const api = useApiStore.getState()
    await api.fetch(`/vehicles/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
    await Promise.all([get().refresh(), get().loadArchivedVehicles()])
  },

  restoreVehicle: async (id) => {
    const api = useApiStore.getState()
    await api.fetch(`/vehicles/${encodeURIComponent(id)}/restore`, { method: 'POST' })
    await Promise.all([get().refresh(), get().loadArchivedVehicles()])
  },

  deleteVehicle: async (id) => {
    const api = useApiStore.getState()
    await api.fetch(`/vehicles/${encodeURIComponent(id)}`, { method: 'DELETE' })
    await Promise.all([get().refresh(), get().loadArchivedVehicles()])
  },

  loadArchivedVehicles: async () => {
    const api = useApiStore.getState()
    const rows = await api.fetch<unknown[]>('/vehicles?includeArchived=true')
    set({
      archivedVehicles: (rows ?? [])
        .map((v) => toVehicle(v as never))
        .filter((v) => v.archived),
    })
  },

  addDriver: async (d) => {
    const api = useApiStore.getState()
    try {
      const created = await api.fetch<{
        initialPassword: string
        generated: boolean
      }>('/drivers', {
        method: 'POST',
        body: JSON.stringify({
          name: d.name,
          // L'adresse sert d'identifiant de connexion : le matricule la rend
          // stable et reconnaissable, le nom sert de repli.
          email: `${d.matricule || d.name.toLowerCase().replace(/\s+/g, '.')}@smartfleet.local`,
          phone: d.phone,
          matricule: d.matricule || undefined,
          licenseType: d.license,
          skills: d.skills,
          vehicleCategories: d.vehicleCategories,
          password: d.password || undefined,
        }),
      })
      await get().refresh()
      return { password: created.initialPassword, generated: created.generated }
    } catch (err) {
      set({ error: describe(err) })
      return null
    }
  },

  resetDriverPassword: async (driverId, password) => {
    const api = useApiStore.getState()
    try {
      const res = await api.fetch<{ password: string }>(
        `/drivers/${driverId}/reset-password`,
        { method: 'POST', body: JSON.stringify({ password: password || null }) }
      )
      return res.password
    } catch (err) {
      set({ error: describe(err) })
      return null
    }
  },

  createMission: async (data) => {
    // Pas de bandeau global : l'assistant affiche le refus du serveur avec les
    // missions en conflit et les engins de remplacement qu'il propose. Les
    // renvoyer comme simple texte faisait perdre ces détails.
    const created = await useApiStore.getState().fetch<Record<string, unknown>>('/missions', {
      method: 'POST',
      body: JSON.stringify({
        vehicleId: data.vehicleId,
        driverId: data.driverId,
        startDate: toDateOnly(data.startDate),
        endDate: toDateOnly(data.endDate),
        site: data.site,
        client: data.client,
        budget: data.budget,
      }),
    })
    await get().refresh()
    return toMission(created as never)
  },

  recordDeparture: async (missionId, reading) => {
    // Pas de bandeau global : le formulaire affiche le motif du refus.
    await useApiStore.getState().fetch(`/missions/${missionId}/start`, {
      method: 'POST',
      body: JSON.stringify(toReadingPayload(reading)),
    }).finally(() =>
      // Rechargé même après un refus : un départ bloqué par le contrôle a
      // tout de même immobilisé l'engin.
      get().refresh(),
    )
  },

  recordReturn: async (missionId, reading) => {
    await useApiStore.getState().fetch(`/missions/${missionId}/return`, {
      method: 'POST',
      body: JSON.stringify(toReadingPayload(reading)),
    })
    await get().refresh()
  },

  validateReturn: async (missionId) => {
    await useApiStore.getState().fetch(`/missions/${missionId}/validate`, {
      method: 'POST',
      body: JSON.stringify({ isConform: true }),
    })
    await get().refresh()
  },

  reassignMission: async (missionId, changes) => {
    await useApiStore.getState().fetch(`/missions/${missionId}/reassign`, {
      method: 'POST',
      body: JSON.stringify(changes),
    })
    await get().refresh()
  },

  cancelMission: async (missionId, reason) => {
    await useApiStore.getState().fetch(`/missions/${missionId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason.trim() }),
    })
    await get().refresh()
  },

  sendToMaintenance: async (missionId, reason) => {
    // Le serveur clôt la mission et ouvre l'intervention de l'atelier.
    await useApiStore.getState().fetch(`/missions/${missionId}/validate`, {
      method: 'POST',
      body: JSON.stringify({ isConform: false, reason: reason?.trim() || null }),
    })
    await get().refresh()
  },

  addFuelEntry: async (input) => {
    const dto = await useApiStore
      .getState()
      .fetch<unknown>(`/fuel-entries?missionId=${encodeURIComponent(input.missionId)}`, {
        method: 'POST',
        body: JSON.stringify(toFuelPayload(input)),
      })
    set({ fuelEntries: insertByDate(get().fuelEntries, toFuelEntry(dto as never)) })
  },

  deleteFuelEntry: async (id) => {
    await useApiStore.getState().fetch(`/fuel-entries/${encodeURIComponent(id)}`, { method: 'DELETE' })
    set({ fuelEntries: get().fuelEntries.filter((f) => f.id !== id) })
  },

  addExpense: async (input) => {
    const dto = await useApiStore.getState().fetch<ExpenseDto>('/expenses', {
      method: 'POST',
      body: JSON.stringify(toExpensePayload(input)),
    })
    const expense = toExpense(dto)
    set({ expenses: insertByDate(get().expenses, expense) })
    return expense
  },

  deleteExpense: async (id) => {
    await useApiStore.getState().fetch(`/expenses/${id}`, { method: 'DELETE' })
    set({ expenses: get().expenses.filter((e) => e.id !== id) })
  },

  recordInspection: async (input) => {
    await useApiStore.getState().fetch('/inspections', { method: 'POST', body: JSON.stringify(input) })
    // Un contrôle critique change le statut du véhicule et ouvre une
    // intervention : le rechargement complet est nécessaire pour que la
    // flotte et l'atelier reflètent la conséquence.
    await get().refresh()
  },

  scheduleMaintenance: async (input) => {
    const api = useApiStore.getState()
    try {
      await api.fetch('/maintenances', { method: 'POST', body: JSON.stringify(input) })
      await get().refresh()
      return true
    } catch (err) {
      set({ error: describe(err) })
      return false
    }
  },

  startMaintenance: async (id) => {
    const api = useApiStore.getState()
    try {
      await api.fetch(`/maintenances/${id}/start`, { method: 'POST' })
      await get().refresh()
      return true
    } catch (err) {
      set({ error: describe(err) })
      return false
    }
  },

  completeMaintenance: async (id, input) => {
    const api = useApiStore.getState()
    try {
      await api.fetch(`/maintenances/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify(input),
      })
      await get().refresh()
      return true
    } catch (err) {
      set({ error: describe(err) })
      return false
    }
  },

  cancelMaintenance: async (id) => {
    const api = useApiStore.getState()
    try {
      await api.fetch(`/maintenances/${id}/cancel`, { method: 'POST' })
      await get().refresh()
      return true
    } catch (err) {
      set({ error: describe(err) })
      return false
    }
  },

  refreshAlerts: async () => {
    try {
      const alerts = await useApiStore.getState().fetch<unknown[]>('/alerts')
      set({ alerts: alerts.map((a) => toAlert(a as never)) })
    } catch {
      // L'action a réussi : des alertes en retard d'une lecture ne la remettent pas en cause.
    }
  },

  markAlertsRead: () => {
    // Les alertes sont recalculées à chaque lecture à partir de l'état de la
    // flotte : rien n'est stocké côté serveur qu'on pourrait marquer comme lu.
    // Le repère reste local à la session.
    set((s) => ({ alerts: s.alerts.map((a) => ({ ...a, read: true })) }))
  },
}))

/**
 * Changement de compte : l'état chargé pour le précédent est effacé.
 *
 * Sans cela, un conducteur qui se connecte après un gestionnaire sur le même
 * appareil héritait de toute la flotte chargée pour celui-ci, et son écran
 * résolvait sa fiche dans une liste qui n'était pas la sienne.
 */
useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) {
    useFleetStore.setState({ ...EMPTY })
  }
})
