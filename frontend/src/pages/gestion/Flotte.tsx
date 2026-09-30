import { FormEvent, useMemo, useState } from 'react'
import { VEHICLE_TYPES } from '@/data/vehicleTypes'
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
import { Vehicle, VEHICLE_STATUS_LABELS, VehicleStatus } from '@/types'

const COLUMNS = [
  { key: 'code', label: 'Engin' },
  { key: 'type', label: 'Type' },
  { key: 'site', label: 'Chantier' },
  { key: 'status', label: 'Statut' },
]

/** '' = tous les statuts. */
type StatusFilter = '' | VehicleStatus

export function Flotte() {
  const { vehicles, addVehicle } = useFleetStore()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('')
  const [ownerFilter, setOwnerFilter] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  const [form, setForm] = useState({
    code: '', type: 'Pelle', name: '', plate: '',
    ownership: 'INTERNE' as 'INTERNE' | 'EXTERNE', ownerCompany: '',
  })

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
          !`${v.code} ${v.name} ${v.type}`.toLowerCase().includes(search.toLowerCase())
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
    () => beforeStatus.filter((v) => !statusFilter || v.status === statusFilter),
    [beforeStatus, statusFilter],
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

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const vehicle: Omit<Vehicle, 'id'> = {
      code: form.code,
      type: form.type,
      name: form.name,
      plate: form.plate,
      status: 'disponible',
      km: 0,
      engineHours: 0,
      fuelLevel: 100,
      condition: 'Bon',
      ownership: form.ownership,
      ownerCompany: form.ownership === 'EXTERNE' ? form.ownerCompany : undefined,
    }
    addVehicle(vehicle)
    setAddOpen(false)
    setForm({ code: '', type: 'Pelle', name: '', plate: '', ownership: 'INTERNE', ownerCompany: '' })
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Flotte</h1>
          <div className="page-head-sub">
            {vehicles.length} engin{vehicles.length > 1 ? 's' : ''} au parc
          </div>
        </div>
        <div className="page-head-actions">
          <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Plus size={16} />
            Ajouter un engin
          </button>
        </div>
      </div>

      <Toolbar>
        <SearchField
          value={search}
          onChange={setSearch}
          label="Rechercher un engin"
          placeholder="Code, désignation, type…"
        />
        <SelectField value={typeFilter} onChange={setTypeFilter} label="Filtrer par type">
          <option value="">Tous les types</option>
          {types.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </SelectField>
        <SelectField value={ownerFilter} onChange={setOwnerFilter} label="Filtrer par provenance">
          <option value="">Interne et externe</option>
          <option value="interne">Interne</option>
          <option value="externe">Externe</option>
        </SelectField>
        <ToolbarSpacer />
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
            title={vehicles.length === 0 ? 'La flotte est vide' : 'Aucun engin ne correspond'}
            text={
              vehicles.length === 0
                ? 'Ajoutez un premier engin pour commencer à suivre votre parc.'
                : 'Élargissez la recherche ou retirez un filtre.'
            }
            action={
              vehicles.length === 0 ? (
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
                    <span className="cell-identity-meta">
                      Externe{v.ownerCompany ? ` — ${v.ownerCompany}` : ''}
                    </span>
                  )}
                </Cell>
                <Cell label="Chantier">{v.site ?? '—'}</Cell>
                <Cell label="Statut">
                  <StatusBadge status={v.status} />
                </Cell>
              </Row>
            ))}
          </ListTable>
        )}
      </Panel>

      <Drawer
        open={addOpen}
        title="Ajouter un engin"
        onClose={() => setAddOpen(false)}
      >
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="veh-code">Code</label>
            <input
              id="veh-code"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="P-011"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="veh-type">Type</label>
            <select
              id="veh-type"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              {VEHICLE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="veh-name">Désignation</label>
            <input
              id="veh-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Pelle hydraulique"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="veh-plate">Immatriculation</label>
            <input
              id="veh-plate"
              value={form.plate}
              onChange={(e) => setForm({ ...form, plate: e.target.value })}
              placeholder="CM-0000-XX"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="veh-ownership">Provenance</label>
            {/* Un engin loué a un loyer, un entretien à la charge du prestataire
                et une date de restitution : le confondre avec le parc propre
                fausse le coût de possession. */}
            <select
              id="veh-ownership"
              value={form.ownership}
              onChange={(e) =>
                setForm({ ...form, ownership: e.target.value as 'INTERNE' | 'EXTERNE' })
              }
            >
              <option value="INTERNE">Interne — parc de l'entreprise</option>
              <option value="EXTERNE">Externe — loué à un prestataire</option>
            </select>
          </div>

          {form.ownership === 'EXTERNE' && (
            <div className="field">
              <label htmlFor="veh-owner">Prestataire</label>
              <input
                id="veh-owner"
                value={form.ownerCompany}
                onChange={(e) => setForm({ ...form, ownerCompany: e.target.value })}
                placeholder="Nom du loueur"
                required
              />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary">
              Créer
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  )
}
