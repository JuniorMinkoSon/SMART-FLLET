import { useEffect, useMemo, useState } from 'react'
import { useCanManage } from '@/hooks/useCanManage'
import { useNavigate } from 'react-router-dom'
import { useFleetStore } from '@/store/fleetStore'
import { Plus, Truck } from 'lucide-react'
import {
  Blank,
  Cell,
  Chips,
  Drawer,
  Identity,
  ListTable,
  Panel,
  Row,
  SearchField,
  SelectField,
  StatusBadge,
  Toolbar,
  ToolbarSpacer,
} from '@/components/ui'
import type { ChipOption } from '@/components/ui'
import { VehicleForm } from '@/components/fleet/VehicleForm'
import { emptyVehicleInput } from '@/services/adapters'
import { formatDate } from '@/utils/format'
import { VEHICLE_STATUS_LABELS, VehicleStatus } from '@/types'

const COLUMNS = [
  { key: 'code', label: 'Engin' },
  { key: 'type', label: 'Type' },
  { key: 'site', label: 'Chantier' },
  { key: 'status', label: 'Statut' },
]

/** '' = tous les statuts. */
type StatusFilter = '' | VehicleStatus

/** Parc courant, ou engins retirés dont on consulte l'historique. */
type View = 'parc' | 'retires'

export function Flotte() {
  const canAct = useCanManage()
  const { vehicles: current, archivedVehicles, addVehicle, loadArchivedVehicles } = useFleetStore()
  const navigate = useNavigate()
  const [view, setView] = useState<View>('parc')
  const [archivedError, setArchivedError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('')
  const [ownerFilter, setOwnerFilter] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  // Les engins retirés ne sont lus qu'à la demande : ils ne servent qu'à la
  // consultation, et les charger à chaque ouverture alourdirait tout le parc.
  useEffect(() => {
    if (view !== 'retires') return
    setArchivedError(null)
    loadArchivedVehicles().catch((err: unknown) =>
      setArchivedError(err instanceof Error ? err.message : 'Lecture impossible.'),
    )
  }, [view, loadArchivedVehicles])

  const vehicles = view === 'parc' ? current : archivedVehicles

  const types = useMemo(() => Array.from(new Set(vehicles.map((v) => v.type))), [vehicles])

  /**
   * Le filtrage se fait en deux temps : d'abord tout sauf le statut, ce qui
   * donne l'assiette sur laquelle compter les pastilles ; puis le statut.
   * Sans cela, les compteurs afficheraient des totaux que le filtre courant
   * rend inatteignables.
   */
  const beforeStatus = useMemo(
    () =>
      vehicles.filter((v) => {
        if (
          search &&
          !`${v.code} ${v.name} ${v.type} ${v.plate} ${v.brand ?? ''} ${v.model ?? ''} ${v.site ?? ''}`
            .toLowerCase()
            .includes(search.toLowerCase())
        )
          return false
        if (typeFilter && v.type !== typeFilter) return false
        // Le filtre s'appuie sur la provenance enregistrée. Il testait auparavant
        // un champ « external » que le serveur n'a jamais renseigné : il ne
        // sélectionnait donc jamais rien.
        if (ownerFilter === 'externe' && v.ownership !== 'EXTERNE') return false
        if (ownerFilter === 'interne' && v.ownership !== 'INTERNE') return false
        return true
      }),
    [vehicles, search, typeFilter, ownerFilter],
  )

  const filtered = useMemo(
    // Le filtre de statut n'a pas de sens sur les engins retirés, tous hors service.
    () => beforeStatus.filter((v) => view === 'retires' || !statusFilter || v.status === statusFilter),
    [beforeStatus, statusFilter, view],
  )

  const statusOptions = useMemo<ChipOption<StatusFilter>[]>(() => {
    const counts = new Map<string, number>()
    for (const v of beforeStatus) counts.set(v.status, (counts.get(v.status) ?? 0) + 1)
    return [
      { value: '' as StatusFilter, label: 'Tous', count: beforeStatus.length },
      ...(Object.keys(VEHICLE_STATUS_LABELS) as VehicleStatus[]).map((s) => ({
        value: s as StatusFilter,
        label: VEHICLE_STATUS_LABELS[s],
        count: counts.get(s) ?? 0,
      })),
    ]
  }, [beforeStatus])

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Flotte</h1>
          <div className="page-head-sub">
            {current.length} engin{current.length > 1 ? 's' : ''} au parc
          </div>
        </div>
        {canAct && (
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
              <Plus size={16} />
              Ajouter un engin
            </button>
          </div>
        )}
      </div>

      <Toolbar>
        <SearchField
          value={search}
          onChange={setSearch}
          label="Rechercher un engin"
          placeholder="Code, plaque, marque, chantier…"
        />
        <SelectField value={typeFilter} onChange={setTypeFilter} label="Filtrer par type">
          <option value="">Tous les types</option>
          {types.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </SelectField>
        <SelectField value={view} onChange={(v) => setView(v as View)} label="Choisir la liste">
          <option value="parc">Parc actuel</option>
          <option value="retires">Engins retirés du parc</option>
        </SelectField>
        <SelectField value={ownerFilter} onChange={setOwnerFilter} label="Filtrer par provenance">
          <option value="">Interne et externe</option>
          <option value="interne">Interne</option>
          <option value="externe">Externe</option>
        </SelectField>
        <ToolbarSpacer />
      </Toolbar>

      {view === 'parc' && (
        <Toolbar>
          <Chips
            options={statusOptions}
            value={statusFilter}
            onChange={setStatusFilter}
            label="Filtrer par statut"
          />
        </Toolbar>
      )}

      {archivedError && view === 'retires' && (
        <div className="notice is-danger" role="alert">{archivedError}</div>
      )}

      <Panel
        flush
        footer={
          filtered.length > 0 ? (
            <span>
              {filtered.length} engin{filtered.length > 1 ? 's' : ''} affiché
              {filtered.length > 1 ? 's' : ''}
              {filtered.length !== vehicles.length && ` sur ${vehicles.length}`}
            </span>
          ) : undefined
        }
      >
        {filtered.length === 0 ? (
          <Blank
            Icon={Truck}
            title={
              vehicles.length > 0
                ? 'Aucun engin ne correspond'
                : view === 'retires'
                  ? 'Aucun engin retiré'
                  : 'La flotte est vide'
            }
            text={
              vehicles.length > 0
                ? 'Élargissez la recherche ou retirez un filtre.'
                : view === 'retires'
                  ? 'Les engins retirés du parc apparaissent ici avec leur historique.'
                  : 'Ajoutez un premier engin pour commencer à suivre votre parc.'
            }
            action={
              vehicles.length === 0 && (view === 'retires' || !canAct) ? undefined : vehicles.length === 0 ? (
                <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
                  <Plus size={16} />
                  Ajouter un engin
                </button>
              ) : (
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setSearch('')
                    setTypeFilter('')
                    setOwnerFilter('')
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
            {filtered.map((v) => (
              <Row key={v.id} onClick={() => navigate(`/flotte/${v.id}`)}>
                <Cell label="Engin">
                  <Identity title={v.code} meta={v.name} initial={v.code.charAt(0)} />
                </Cell>
                <Cell label="Type">
                  {v.type}
                  {v.ownership === 'EXTERNE' && (
                    <div className="cell-identity-meta">
                      Externe{v.ownerCompany ? ` — ${v.ownerCompany}` : ''}
                    </div>
                  )}
                </Cell>
                <Cell label="Chantier">{v.site ?? '—'}</Cell>
                <Cell label="Statut">
                  {v.archived ? (
                    <span className="muted">Retiré le {formatDate(v.archivedAt)}</span>
                  ) : (
                    <StatusBadge status={v.status} />
                  )}
                </Cell>
              </Row>
            ))}
          </ListTable>
        )}
      </Panel>

      <Drawer open={addOpen} title="Ajouter un engin" onClose={() => setAddOpen(false)}>
        <VehicleForm
          mode="create"
          initial={emptyVehicleInput()}
          onCancel={() => setAddOpen(false)}
          onSubmit={async (input) => {
            const created = await addVehicle(input)
            setAddOpen(false)
            navigate(`/flotte/${created.id}`)
          }}
        />
      </Drawer>
    </div>
  )
}
