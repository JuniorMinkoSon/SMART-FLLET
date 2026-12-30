import { useEffect, useMemo, useState } from 'react'
import { DriverLayout } from './DriverLayout'
import { auditApi } from '@/services/fleetApi'
import type { ApiAuditEvent } from '@/services/fleetApi'
import { Blank, Chips, ErrorState, Loader, Toolbar } from '@/components/ui'
import type { ChipOption, PillTone } from '@/components/ui'
import {
  ClipboardCheck,
  Flag,
  Fuel,
  History,
  LogIn,
  Receipt,
  RotateCcw,
  Wrench,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/**
 * Apparence d'un événement : une icône et un ton par type d'action.
 *
 * Le conducteur reconnaît un départ à sa pastille avant d'en lire le libellé —
 * c'est ce qui rend une liste de vingt lignes parcourable d'un coup d'œil.
 */
const EVENT_STYLE: Record<string, { Icon: LucideIcon; tone: PillTone }> = {
  MISSION_STARTED: { Icon: Flag, tone: 'accent' },
  MISSION_RETURNED: { Icon: RotateCcw, tone: 'info' },
  MISSION_VALIDATED: { Icon: ClipboardCheck, tone: 'success' },
  MISSION_SENT_TO_MAINTENANCE: { Icon: Wrench, tone: 'danger' },
  MISSION_ASSIGNED: { Icon: Flag, tone: 'info' },
  EXPENSE_RECORDED: { Icon: Receipt, tone: 'warning' },
  FUEL_RECORDED: { Icon: Fuel, tone: 'warning' },
  INSPECTION_RECORDED: { Icon: ClipboardCheck, tone: 'success' },
  LOGIN_SUCCESS: { Icon: LogIn, tone: 'neutral' },
}

const FALLBACK = { Icon: History, tone: 'neutral' as PillTone }

type Filter = 'terrain' | 'missions' | 'carburant' | 'controles' | 'tout'

/**
 * Familles d'événements derrière chaque filtre.
 *
 * « Terrain » est le choix par défaut : il écarte les connexions, qui sont
 * nombreuses et n'apprennent rien au conducteur sur son travail. Elles restent
 * accessibles via « Tout », car c'est aussi ce qui permet de constater un accès
 * qu'on n'a pas fait soi-même.
 */
const FILTERS: Record<Filter, (t: string) => boolean> = {
  // Connexions et changements de mot de passe ne sont pas du travail de terrain.
  terrain: (t) => !t.startsWith('LOGIN_') && !t.startsWith('PASSWORD_') && !t.startsWith('USER_'),
  missions: (t) => t.startsWith('MISSION_'),
  carburant: (t) => t === 'FUEL_RECORDED' || t === 'EXPENSE_RECORDED',
  controles: (t) => t === 'INSPECTION_RECORDED',
  tout: () => true,
}

/** « Aujourd'hui », « Hier », sinon la date en toutes lettres. */
function dayLabel(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()

  if (sameDay(d, today)) return "Aujourd'hui"

  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (sameDay(d, yesterday)) return 'Hier'

  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function DriverHistorique() {
  const [events, setEvents] = useState<ApiAuditEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('terrain')

  const load = () => {
    setError(null)
    setEvents(null)
    auditApi
      .mine(200)
      .then(setEvents)
      .catch((e: Error) => setError(e.message))
  }

  useEffect(load, [])

  const counts = useMemo(() => {
    const all = events ?? []
    return {
      terrain: all.filter((e) => FILTERS.terrain(e.eventType)).length,
      missions: all.filter((e) => FILTERS.missions(e.eventType)).length,
      carburant: all.filter((e) => FILTERS.carburant(e.eventType)).length,
      controles: all.filter((e) => FILTERS.controles(e.eventType)).length,
      tout: all.length,
    }
  }, [events])

  /** Événements retenus, regroupés par journée en conservant l'ordre reçu. */
  const days = useMemo(() => {
    if (!events) return []
    const keep = FILTERS[filter]
    const groups: { label: string; items: ApiAuditEvent[] }[] = []
    for (const e of events) {
      if (!keep(e.eventType)) continue
      const label = dayLabel(e.createdAt)
      const last = groups[groups.length - 1]
      if (last && last.label === label) last.items.push(e)
      else groups.push({ label, items: [e] })
    }
    return groups
  }, [events, filter])

  const options: ChipOption<Filter>[] = [
    { value: 'terrain', label: 'Mon activité', count: counts.terrain },
    { value: 'missions', label: 'Missions', count: counts.missions },
    { value: 'carburant', label: 'Frais', count: counts.carburant },
    { value: 'controles', label: 'Contrôles', count: counts.controles },
    { value: 'tout', label: 'Tout', count: counts.tout },
  ]

  return (
    <DriverLayout title="Mon historique">
      <Toolbar>
        <Chips
          options={options}
          value={filter}
          onChange={setFilter}
          label="Filtrer mon historique"
        />
      </Toolbar>

      {error && <ErrorState message={error} onRetry={load} />}

      {!error && events === null && <Loader label="Chargement de votre historique…" />}

      {!error && events !== null && days.length === 0 && (
        <Blank
          Icon={History}
          title="Aucune action enregistrée"
          text={
            filter === 'tout'
              ? "Vos départs, retours, pleins et contrôles s'afficheront ici."
              : 'Aucune action de ce type pour le moment.'
          }
          action={
            filter !== 'tout' ? (
              <button className="btn btn-secondary" onClick={() => setFilter('tout')}>
                Voir tout
              </button>
            ) : undefined
          }
        />
      )}

      {days.map((day) => (
        <div className="log-day" key={day.label}>
          <div className="log-day-label">{day.label}</div>
          <ul className="log-list">
            {day.items.map((e) => {
              const { Icon, tone } = EVENT_STYLE[e.eventType] ?? FALLBACK
              return (
                <li className="log-item" key={e.id}>
                  <div className={`log-dot is-${tone}`} aria-hidden="true">
                    <Icon size={17} />
                  </div>
                  <div className="log-body">
                    <div className="log-head">
                      <span className="log-title">{e.label}</span>
                      <time className="log-time" dateTime={e.createdAt}>
                        {timeLabel(e.createdAt)}
                      </time>
                    </div>
                    {e.details && <div className="log-detail">{e.details}</div>}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </DriverLayout>
  )
}
