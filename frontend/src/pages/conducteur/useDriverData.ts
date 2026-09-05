import { useAuthStore } from '@/store/authStore'
import { useFleetStore } from '@/store/fleetStore'

/**
 * Fiche, mission en cours et engin du conducteur connecté.
 *
 * Tous les écrans conducteur partent d'ici : sans fiche résolue, il n'y a ni
 * mission, ni engin, ni départ, ni retour possible.
 */
export function useDriverData() {
  const user = useAuthStore((s) => s.user)
  const { missions, vehicles, drivers } = useFleetStore()

  // Le lien direct est celui donné à la connexion. Une session ouverte avant
  // que le serveur ne le transmette n'en a pas : dans ce cas la liste chargée
  // fait foi — pour un conducteur, elle ne contient que sa propre fiche, le
  // serveur ne lui exposant pas ses collègues.
  const driver =
    drivers.find((d) => d.id === user?.driverId) ??
    (user?.role === 'conducteur' ? drivers[0] : undefined)

  // Une mission clôturée n'est plus la mission du jour : c'est celle encore
  // ouverte qui porte le départ et le retour à saisir.
  const mission = missions.find(
    (m) => m.driverId === driver?.id && m.status !== 'cloturee'
  )
  const vehicle = vehicles.find((v) => v.id === mission?.vehicleId)

  return { user, driver, mission, vehicle }
}
