import { useMemo, useState } from 'react'
import { useCanManage } from '@/hooks/useCanManage'
import { useNavigate } from 'react-router-dom'
import { useFleetStore } from '@/store/fleetStore'
import { useMissionWorkflow } from '@/hooks/useMissionWorkflow'
import {
  Blank,
  Cell,
  Chips,
  Identity,
  ListTable,
  MissionBadge,
  Panel,
  Row,
  SearchField,
  Toolbar,
} from '@/components/ui'
import type { ChipOption } from '@/components/ui'
import { MISSION_STATUS_LABELS, MissionStatus } from '@/types'
import { formatPeriod } from '@/utils/format'
import { ClipboardList, Plus } from 'lucide-react'

const COLUMNS = [
  { key: 'code', label: 'Mission' },
  { key: 'site', label: 'Chantier' },
  { key: 'vehicle', label: 'Engin' },
  { key: 'driver', label: 'Conducteur' },
  { key: 'period', label: 'Période' },
  { key: 'status', label: 'Statut' },
]

/** '' = tous les statuts. */
type StatusFilter = '' | MissionStatus

export function Missions() {
  const canAct = useCanManage()
  const { vehicles, drivers } = useFleetStore()
  const { getVisibleMissions } = useMissionWorkflow()
  const navigate = useNavigate()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('')
  const [search, setSearch] = useState('')

  const missions = getVisibleMissions()

  // Recherche d'abord, statut ensuite : les compteurs des pastilles portent
  // sur le résultat de la recherche, pas sur le total absolu.
  const searched = useMemo(
    () =>
      missions.filter(
        (m) =>
          !search ||
          `${m.code} ${m.site} ${m.client ?? ''}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [missions, search],
  )

  const filtered = useMemo(
    () => searched.filter((m) => !statusFilter || m.status === statusFilter),
    [searched, statusFilter],
  )

  /**
   * Les pastilles remplacent l'ancienne rangée d'indicateurs : elles portaient
   * les mêmes quatre chiffres, mais sans permettre de cliquer dessus.
   */
  const statusOptions = useMemo<ChipOption<StatusFilter>[]>(() => {
    const counts = new Map<string, number>()
    for (const m of searched) counts.set(m.status, (counts.get(m.status) ?? 0) + 1)
    return [
      { value: '' as StatusFilter, label: 'Toutes', count: searched.length },
      ...(Object.keys(MISSION_STATUS_LABELS) as MissionStatus[]).map((s) => ({
        value: s as StatusFilter,
        label: MISSION_STATUS_LABELS[s],
        count: counts.get(s) ?? 0,
      })),
    ]
  }, [searched])

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Missions</h1>
          <div className="page-head-sub">
            {missions.length} mission{missions.length > 1 ? 's' : ''} au total
          </div>
        </div>
        {canAct && (
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => navigate('/missions/nouvelle')}>
              <Plus size={16} />
              Créer une mission
            </button>
          </div>
        )}
      </div>

      <Toolbar>
        <SearchField
          value={search}
          onChange={setSearch}
          label="Rechercher une mission"
          placeholder="Code, chantier ou client…"
        />
      </Toolbar>

      <Toolbar>
        <Chips
          options={statusOptions}
          value={statusFilter}
          onChange={setStatusFilter}
          label="Filtrer par statut"
        />
      </Toolbar>

      <Panel
        flush
        footer={
          filtered.length > 0 ? (
            <span>
              {filtered.length} mission{filtered.length > 1 ? 's' : ''} affichée
              {filtered.length > 1 ? 's' : ''}
              {filtered.length !== missions.length && ` sur ${missions.length}`}
            </span>
          ) : undefined
        }
      >
        {filtered.length === 0 ? (
          <Blank
            Icon={ClipboardList}
            title={missions.length === 0 ? 'Aucune mission' : 'Aucune mission ne correspond'}
            text={
              missions.length === 0
                ? 'Créez votre première mission pour commencer.'
                : 'Élargissez la recherche ou changez de statut.'
            }
            action={
              missions.length === 0 ? (
                canAct ? (
                <button className="btn btn-primary" onClick={() => navigate('/missions/nouvelle')}>
                  <Plus size={16} />
                  Créer une mission
                </button>
                ) : undefined
              ) : (
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setSearch('')
                    setStatusFilter('')
                  }}
                >
                  Réinitialiser les filtres
                </button>
              )
            }
          />
        ) : (
          <ListTable columns={COLUMNS}>
            {filtered.map((m) => {
              const v = vehicles.find((x) => x.id === m.vehicleId)
              const d = drivers.find((x) => x.id === m.driverId)
              return (
                <Row key={m.id} onClick={() => navigate(`/missions/${m.id}`)}>
                  <Cell label="Mission">
                    <Identity title={m.code} meta={m.client ?? undefined} />
                  </Cell>
                  <Cell label="Chantier">{m.site}</Cell>
                  <Cell label="Engin">{v ? `${v.code} — ${v.type}` : '—'}</Cell>
                  <Cell label="Conducteur">{d?.name ?? 'Non affecté'}</Cell>
                  <Cell label="Période">{formatPeriod(m.startDate, m.endDate)}</Cell>
                  <Cell label="Statut">
                    <MissionBadge status={m.status} />
                  </Cell>
                </Row>
              )
            })}
          </ListTable>
        )}
      </Panel>
    </div>
  )
}
