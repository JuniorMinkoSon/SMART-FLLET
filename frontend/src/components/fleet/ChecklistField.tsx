import { AlertTriangle, Check } from 'lucide-react'
import { CHECK_ITEMS } from '@/utils/checklist'
import type { ChecklistAnswers } from '@/utils/checklist'
import type { ChecklistState } from '@/types'

/**
 * Saisie de la checklist d'état : une réponse explicite par point.
 *
 * Remplace des cases pré-cochées, qui laissaient confirmer un départ sans
 * avoir regardé l'engin. Les boutons sont larges : la saisie se fait au
 * téléphone, souvent avec des gants.
 */
export function ChecklistField({
  value,
  onChange,
  disabled,
}: {
  value: ChecklistAnswers
  onChange: (next: ChecklistAnswers) => void
  disabled?: boolean
}) {
  return (
    <div className="check-list" role="group" aria-label="Checklist d'état">
      {CHECK_ITEMS.map(({ key, label }) => (
        <div className="check-row" key={key}>
          <span className="check-label">{label}</span>
          <div className="check-choice">
            <button
              type="button"
              className={`check-btn is-ok${value[key] === true ? ' is-selected' : ''}`}
              aria-pressed={value[key] === true}
              aria-label={`${label} : conforme`}
              disabled={disabled}
              onClick={() => onChange({ ...value, [key]: true })}
            >
              <Check size={16} /> OK
            </button>
            <button
              type="button"
              className={`check-btn is-fault${value[key] === false ? ' is-selected' : ''}`}
              aria-pressed={value[key] === false}
              aria-label={`${label} : en défaut`}
              disabled={disabled}
              onClick={() => onChange({ ...value, [key]: false })}
            >
              <AlertTriangle size={16} /> Défaut
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Lecture d'une checklist enregistrée : points conformes en vert, défauts en orange. */
export function ChecklistSummary({ checklist }: { checklist?: ChecklistState }) {
  if (!checklist) {
    return <span className="muted">Checklist non renseignée</span>
  }
  return (
    <div className="check-summary">
      {CHECK_ITEMS.map(({ key, label }) => (
        <span key={key} className={checklist[key] ? 'is-ok' : 'is-fault'}>
          {checklist[key] ? <Check size={14} /> : <AlertTriangle size={14} />} {label}
        </span>
      ))}
    </div>
  )
}
