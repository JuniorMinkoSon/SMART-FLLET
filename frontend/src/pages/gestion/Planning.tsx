import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useFleetStore } from '@/store/fleetStore'
import { useCanManage } from '@/hooks/useCanManage'
import { Blank, Panel, SearchField, StatusBadge, Toolbar, ToolbarSpacer } from '@/components/ui'
import { MISSION_STATUS_LABELS } from '@/types'
import type { MissionStatus } from '@/types'
import { addDays, isBookedOn, isOpen, mondayOf, planningBars } from '@/utils/booking'
import { formatDateLong, formatPeriod } from '@/utils/format'
import { todayIso } from '@/utils/expenses'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'

/** Deux semaines : assez pour voir venir les retours et les départs suivants. */
const DAYS = 14
const LANE = 30
const WEEKDAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']

function describeDay(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return { weekday: WEEKDAYS[weekday], date: d, weekend: weekday === 0 || weekday === 6 }
}

/**
 * Planning des engins (CDC §5.1) : une ligne par engin, une colonne par jour,
 * une barre par mission. Il montre d'un coup d'œil qui a l'engin et quand, et
 * permet de réserver un jour libre sans risquer la double affectation : le
 * serveur refuse de toute façon un chevauchement.
 */
export function Planning() {
  const { vehicles, missions, drivers } = useFleetStore()
  const canManage = useCanManage()
  const navigate = useNavigate()
  const today = todayIso()
  const [first, setFirst] = useState(() => mondayOf(today))
  const [search, setSearch] = useState('')
  const last = addDays(first, DAYS - 1)

  const days = useMemo(
    () => Array.from({ length: DAYS }, (_, i) => ({ iso: addDays(first, i), ...describeDay(addDays(first, i)) })),
    [first],
  )

  const driverName = (id: string) => drivers.find((d) => d.id === id)?.name ?? 'opérateur inconnu'

  const rows = useMemo(
    () =>
      vehicles
        .filter(
          (v) => !search || `${v.code} ${v.type} ${v.name}`.toLowerCase().includes(search.toLowerCase()),
        )
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((vehicle) => ({ vehicle, bars: planningBars(missions, vehicle.id, first, DAYS) })),
    [vehicles, missions, first, search],
  )
  const booked = rows.filter((r) => r.bars.some((b) => isOpen(b.mission))).length
  const columns = { '--planning-days': DAYS } as CSSProperties

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Planning des engins</h1>
          <div className="page-head-sub">Réservations {formatPeriod(first, last)}</div>
        </div>
        {canManage && (
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => navigate('/missions/nouvelle')}>
              <Plus size={16} />
              Créer une mission
            </button>
          </div>
        )}
      </div>

      <Toolbar>
        <SearchField value={search} onChange={setSearch} label="Rechercher un engin" placeholder="Code ou type…" />
        <ToolbarSpacer />
        <button className="btn btn-secondary" onClick={() => setFirst(addDays(first, -7))} aria-label="Semaine précédente">
          <ChevronLeft size={16} />
        </button>
        <button className="btn btn-secondary" onClick={() => setFirst(mondayOf(today))}>
          Aujourd'hui
        </button>
        <button className="btn btn-secondary" onClick={() => setFirst(addDays(first, 7))} aria-label="Semaine suivante">
          <ChevronRight size={16} />
        </button>
      </Toolbar>

      <Panel
        flush
        footer={
          rows.length > 0 ? (
            <span className="planning-legend">
              <span>
                {booked} engin{booked > 1 ? 's' : ''} réservé{booked > 1 ? 's' : ''} sur {rows.length} pendant ces
                deux semaines
                {canManage && ' · cliquez un jour libre pour réserver l’engin'}
              </span>
              {(Object.keys(MISSION_STATUS_LABELS) as MissionStatus[]).filter((s) => s !== 'annulee').map((s) => (
                <span key={s}>
                  <span className={`swatch is-${s}`} />
                  {MISSION_STATUS_LABELS[s]}
                </span>
              ))}
            </span>
          ) : undefined
        }
      >
        {rows.length === 0 ? (
          <Blank
            Icon={CalendarDays}
            title={vehicles.length === 0 ? 'Aucun engin dans le parc' : 'Aucun engin ne correspond'}
            text={vehicles.length === 0 ? 'Ajoutez un engin depuis la page Flotte.' : 'Élargissez la recherche.'}
          />
        ) : (
          <div className="planning-scroll">
            <div className="planning" style={columns}>
              <div className="planning-row planning-head">
                <div className="planning-label muted small">Engin</div>
                <div className="planning-days">
                  {days.map((d) => (
                    <div
                      key={d.iso}
                      className={`planning-day${d.weekend ? ' is-weekend' : ''}${d.iso === today ? ' is-today' : ''}`}
                    >
                      <span>{d.weekday}</span>
                      <strong>{d.date}</strong>
                    </div>
                  ))}
                </div>
              </div>

              {rows.map(({ vehicle, bars }) => {
                const lanes = bars.reduce((n, b) => Math.max(n, b.lane + 1), 1)
                return (
                  <div className="planning-row" key={vehicle.id}>
                    <div className="planning-label">
                      <Link to={`/flotte/${vehicle.id}`} className="strong">
                        {vehicle.code}
                      </Link>
                      <span className="muted small">{vehicle.type}</span>
                      <StatusBadge status={vehicle.status} />
                    </div>
                    <div className="planning-track" style={{ minHeight: 12 + lanes * LANE }}>
                      <div className="planning-cells">
                        {days.map((d, i) => {
                          const cls = `planning-cell${d.weekend ? ' is-weekend' : ''}${d.iso === today ? ' is-today' : ''}`
                          const bookable = canManage && d.iso >= today && !isBookedOn(bars, i)
                          return bookable ? (
                            <button
                              key={d.iso}
                              type="button"
                              className={cls}
                              aria-label={`Réserver ${vehicle.code} le ${formatDateLong(d.iso)}`}
                              title={`Réserver ${vehicle.code} le ${formatDateLong(d.iso)}`}
                              onClick={() => navigate(`/missions/nouvelle?vehicleId=${vehicle.id}&start=${d.iso}`)}
                            />
                          ) : (
                            <div key={d.iso} className={cls} />
                          )
                        })}
                      </div>
                      {bars.map((b) => {
                        const m = b.mission
                        const who = driverName(m.driverId)
                        const label = `${m.code}, ${m.site}, ${who}, ${formatPeriod(m.startDate, m.endDate)}, ${MISSION_STATUS_LABELS[m.status]}`
                        return (
                          <Link
                            key={m.id}
                            to={`/missions/${m.id}`}
                            className={`planning-bar is-${m.status}${b.startsBefore ? ' cut-start' : ''}${b.endsAfter ? ' cut-end' : ''}`}
                            style={{
                              left: `calc(${(b.from / DAYS) * 100}% + 2px)`,
                              width: `calc(${(b.span / DAYS) * 100}% - 4px)`,
                              top: 6 + b.lane * LANE,
                            }}
                            title={label}
                            aria-label={label}
                          >
                            <strong>{m.code}</strong>
                            <span>{m.site}</span>
                            <span className="planning-bar-who">{who}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </Panel>
    </div>
  )
}
