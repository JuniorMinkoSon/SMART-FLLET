import { FormEvent, useMemo, useState } from 'react'
import { useCanManage } from '@/hooks/useCanManage'
import { useFleetStore } from '@/store/fleetStore'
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
  Toolbar,
} from '@/components/ui'
import type { ChipOption } from '@/components/ui'
import { formatDate, formatFCFA } from '@/utils/format'
import { ExpenseCategory } from '@/types'
import { Plus, Receipt } from 'lucide-react'

const CATEGORIES: ExpenseCategory[] = ['Carburant', 'Maintenance', 'Péages', 'Pièces', 'Location', 'Autres']

const COLUMNS = [
  { key: 'label', label: 'Dépense' },
  { key: 'vehicle', label: 'Engin' },
  { key: 'mission', label: 'Mission' },
  { key: 'category', label: 'Type' },
  { key: 'amount', label: 'Montant', numeric: true },
]

/** '' = toutes les catégories. */
type CategoryFilter = '' | ExpenseCategory

export function Depenses() {
  const canAct = useCanManage()
  const { expenses, vehicles, missions, addExpense } = useFleetStore()
  const [addOpen, setAddOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('')
  const [form, setForm] = useState({
    vehicleId: '',
    category: 'Autres' as ExpenseCategory,
    label: '',
    amount: '',
  })

  const total = expenses.reduce((s, e) => s + e.amount, 0)

  const byCategory = useMemo(() => {
    const rows = CATEGORIES.map((c) => ({
      category: c,
      amount: expenses.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0),
    }))
    // Le poste le plus lourd en tête : c'est celui sur lequel on agit.
    return rows.sort((a, b) => b.amount - a.amount)
  }, [expenses])

  const beforeCategory = useMemo(
    () =>
      expenses.filter((e) => {
        if (vehicleFilter && e.vehicleId !== vehicleFilter) return false
        if (search && !e.label.toLowerCase().includes(search.toLowerCase())) return false
        return true
      }),
    [expenses, vehicleFilter, search],
  )

  const filtered = useMemo(
    () => beforeCategory.filter((e) => !categoryFilter || e.category === categoryFilter),
    [beforeCategory, categoryFilter],
  )

  const filteredTotal = filtered.reduce((s, e) => s + e.amount, 0)

  const categoryOptions = useMemo<ChipOption<CategoryFilter>[]>(() => {
    const counts = new Map<string, number>()
    for (const e of beforeCategory) counts.set(e.category, (counts.get(e.category) ?? 0) + 1)
    return [
      { value: '' as CategoryFilter, label: 'Toutes', count: beforeCategory.length },
      ...CATEGORIES.map((c) => ({
        value: c as CategoryFilter,
        label: c,
        count: counts.get(c) ?? 0,
      })),
    ]
  }, [beforeCategory])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    addExpense({
      vehicleId: form.vehicleId || undefined,
      category: form.category,
      label: form.label,
      amount: Number(form.amount),
      date: new Date().toISOString().slice(0, 10),
    })
    setAddOpen(false)
    setForm({ vehicleId: '', category: 'Autres', label: '', amount: '' })
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Dépenses</h1>
          <div className="page-head-sub">Ce mois : {formatFCFA(total)}</div>
        </div>
        {canAct && (
          <div className="page-head-actions">
            <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
              <Plus size={16} />
              Ajouter une dépense
            </button>
          </div>
        )}
      </div>

      {total > 0 && (
        <div style={{ marginBottom: 'var(--sp-5)' }}>
          <Panel title="Répartition par catégorie">
            {byCategory.map((c) => (
              <div className="meter-row" key={c.category}>
                <span className="meter-label">{c.category}</span>
                <div
                  className="meter-track"
                  role="img"
                  aria-label={`${c.category} : ${Math.round((c.amount / total) * 100)}% du total`}
                >
                  <div
                    className="meter-fill"
                    style={{ width: `${total > 0 ? (c.amount / total) * 100 : 0}%` }}
                  />
                </div>
                <span className="meter-value">{formatFCFA(c.amount)}</span>
              </div>
            ))}
          </Panel>
        </div>
      )}

      <Toolbar>
        <SearchField
          value={search}
          onChange={setSearch}
          label="Rechercher une dépense"
          placeholder="Libellé…"
        />
        <SelectField value={vehicleFilter} onChange={setVehicleFilter} label="Filtrer par engin">
          <option value="">Tous les engins</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>{v.code}</option>
          ))}
        </SelectField>
      </Toolbar>

      <Toolbar>
        <Chips
          options={categoryOptions}
          value={categoryFilter}
          onChange={setCategoryFilter}
          label="Filtrer par catégorie"
        />
      </Toolbar>

      <Panel
        flush
        footer={
          filtered.length > 0 ? (
            <>
              <span>
                {filtered.length} dépense{filtered.length > 1 ? 's' : ''}
                {filtered.length !== expenses.length && ` sur ${expenses.length}`}
              </span>
              <strong style={{ color: 'var(--text-primary)' }}>{formatFCFA(filteredTotal)}</strong>
            </>
          ) : undefined
        }
      >
        {filtered.length === 0 ? (
          <Blank
            Icon={Receipt}
            title={expenses.length === 0 ? 'Aucune dépense' : 'Aucune dépense ne correspond'}
            text={
              expenses.length === 0
                ? 'Ajoutez une dépense pour suivre le budget.'
                : 'Élargissez la recherche ou retirez un filtre.'
            }
            action={
              expenses.length === 0 ? (
                canAct ? (
                  <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
                    <Plus size={16} />
                    Ajouter une dépense
                  </button>
                ) : undefined
              ) : (
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setSearch('')
                    setVehicleFilter('')
                    setCategoryFilter('')
                  }}
                >
                  Réinitialiser les filtres
                </button>
              )
            }
          />
        ) : (
          <ListTable columns={COLUMNS}>
            {filtered.map((e) => {
              const v = vehicles.find((x) => x.id === e.vehicleId)
              const m = missions.find((x) => x.id === e.missionId)
              return (
                <Row key={e.id}>
                  <Cell label="Dépense">
                    <Identity title={e.label} meta={formatDate(e.date)} />
                  </Cell>
                  <Cell label="Engin">{v?.code ?? '—'}</Cell>
                  <Cell label="Mission">{m?.code ?? '—'}</Cell>
                  <Cell label="Type">{e.category}</Cell>
                  <Cell label="Montant" numeric primary>{formatFCFA(e.amount)}</Cell>
                </Row>
              )
            })}
          </ListTable>
        )}
      </Panel>

      <Drawer open={addOpen} title="Ajouter une dépense" onClose={() => setAddOpen(false)}>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="exp-label">Libellé</label>
            <input
              id="exp-label"
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="exp-category">Type</label>
            <select
              id="exp-category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="exp-vehicle">Engin (optionnel)</label>
            <select
              id="exp-vehicle"
              value={form.vehicleId}
              onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
            >
              <option value="">Aucun</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.code} — {v.type}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="exp-amount">Montant (FCFA)</label>
            <input
              id="exp-amount"
              type="number"
              min="0"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  )
}
