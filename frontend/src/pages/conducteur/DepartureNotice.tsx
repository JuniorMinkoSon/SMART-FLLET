import { AlertTriangle, Info } from 'lucide-react'
import { departureTiming } from '@/utils/booking'
import { formatDateLong } from '@/utils/format'
import { todayIso } from '@/utils/expenses'
import type { Mission } from '@/types'

/**
 * Prévient l'opérateur qui part avant la date prévue, ou après la fin de la
 * période. Le serveur accepte un départ anticipé si l'engin et l'opérateur
 * sont libres d'ici là, et avance alors le début de la mission à aujourd'hui.
 */
export function DepartureNotice({ mission }: { mission: Mission }) {
  if (mission.status !== 'affectee') return null
  const timing = departureTiming(mission, todayIso())
  if (timing.kind === 'early') {
    return (
      <div className="notice is-info" role="status">
        <Info size={16} />
        <span>
          Départ prévu le {formatDateLong(timing.planned)}. Si vous partez aujourd'hui, la mission commencera
          aujourd'hui.
        </span>
      </div>
    )
  }
  if (timing.kind === 'late') {
    return (
      <div className="notice is-warning" role="status">
        <AlertTriangle size={16} />
        <span>
          La période prévue s'est terminée le {formatDateLong(timing.ended)}. Vérifiez avec votre chef de projet
          avant de partir.
        </span>
      </div>
    )
  }
  return null
}
