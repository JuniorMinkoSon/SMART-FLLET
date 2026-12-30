import { useMemo, useState } from 'react'
import { useCanManage } from '@/hooks/useCanManage'
import { useFleetStore } from '@/store/fleetStore'
import {
  Blank,
  Cell,
  Chips,
  Drawer,
  Identity,
  ListTable,
  Modal,
  Panel,
  Row,
  SearchField,
  SelectField,
  Tile,
  TileGrid,
  Toolbar,
} from '@/components/ui'
import type { ChipOption } from '@/components/ui'
import { ExpenseForm } from '@/components/fleet/ExpenseForm'
import { formatAmount, formatDate, formatFCFA } from '@/utils/format'
import { inPeriod, monthKey, monthLabel, periodCosts, periodOptions, todayIso } from '@/utils/expenses'
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from '@/types'
import type { Expense, ExpenseCategory, ExpenseInput } from '@/types'
import { Fuel, Plus, Receipt, Trash2, Wallet, Wrench } from 'lucide-react'

/** '' = toutes les catégories. */
type CategoryFilter = '' | ExpenseCategory

export function Depenses() {
  const canAct = useCanManage()
  const { expenses, vehicles, missions, fuelEntries, maintenances, addExpense, deleteExpense } =
    useFleetStore()
  const today = todayIso()

  const [period, setPeriod] = useState(monthKey(today))
  const [search, setSearch] = useState('')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('')
  const [addOpen, setAddOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<Expense | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const periods = useMemo(() => periodOptions(expenses.map((e) => e.date), today), [expenses, today])
  const periodName = period ? monthLabel(period) : 'toutes périodes'

  const costs = useMemo(
    () => periodCosts({ expenses, fuelEntries, maintenances }, period, vehicleFilter),
    [expenses, fuelEntries, maintenances, period, vehicleFilter],
  )

  // Période et engin : le périmètre des chiffres comme de la liste.
  const inScope = useMemo(
    () =>
      expenses.filter(
        (e) => inPeriod(e.date, period) && (!vehicleFilter || e.vehicleId === vehicleFilter),
      ),
    [expenses, period, vehicleFilter],
  )

  const byCategory = useMemo(() => {
    const rows = EXPENSE_CATEGORIES.map((c) => ({
      category: c,
      amount: inScope.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0),
    })).filter((r) => r.amount > 0)
    // Le poste le plus lourd en tête : c'est celui sur lequel on agit.
    return rows.sort((a, b) => b.amount - a.amount)
  }, [inScope])

  const beforeCategory = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return inScope
    return inScope.filter((e) =>
      [e.label, e.reference, e.vehicleCode, e.missionCode]
        .some((field) => field?.toLowerCase().includes(q)),
    )
  }, [inScope, search])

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
      ...EXPENSE_CATEGORIES.map((c) => ({
        value: c as CategoryFilter,
        label: EXPENSE_CATEGORY_LABELS[c],
        count: counts.get(c) ?? 0,
      })),
    ]
  }, [beforeCategory])

  const columns = [
    { key: 'label', label: 'Dépense' },
    { key: 'vehicle', label: 'Engin' },
    { key: 'mission', label: 'Mission' },
    { key: 'category', label: 'Type' },
    { key: 'amount', label: 'Montant', numeric: true },
    ...(canAct ? [{ key: 'actions', label: '' }] : []),
  ]

  const resetFilters = () => {
    setSearch('')
    setVehicleFilter('')
    setCategoryFilter('')
  }

  const record = async (input: ExpenseInput) => {
    const created = await addExpense(input)
    if (!created) return
    setAddOpen(false)
    setNotice(
      `Dépense enregistrée : ${created.label}, ${formatAmount(created.amount)}.` +
        (inPeriod(created.date, period) ? '' : ` Elle est rangée en ${monthLabel(monthKey(created.date))}.`),
    )
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteExpense(toDelete.id)
      setNotice(`Dépense supprimée : ${toDelete.label}, ${formatAmount(toDelete.amount)}.`)
      setToDelete(null)
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Suppression impossible.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Dépenses</h1>
          <div className="page-head-sub">
            Péages, lavages, pièces, locations — {periodName}
          </div>
        </div>
        {canAct && (
          <div className="page-head-actions">
            <button
              className="btn btn-primary"
              onClick={() => {
                setNotice(null)
                setAddOpen(true)
              }}
            >
              <Plus size={16} />
              Ajouter une dépense
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="notice is-success" role="status" style={{ marginBottom: 'var(--sp-4)' }}>
          {notice}
        </div>
      )}

      <Toolbar>
        <SelectField value={period} onChange={setPeriod} label="Période">
          {periods.map((p) => (
            <option key={p} value={p}>
              {monthLabel(p)}
            </option>
          ))}
          <option value="">Toutes les périodes</option>
        </SelectField>
        <SelectField value={vehicleFilter} onChange={setVehicleFilter} label="Filtrer par engin">
          <option value="">Tous les engins</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>{v.code}</option>
          ))}
        </SelectField>
        <SearchField
          value={search}
          onChange={setSearch}
          label="Rechercher une dépense"
          placeholder="Libellé, n° de facture, mission…"
        />
      </Toolbar>

      {/* Coût d'exploitation de la période : chaque coût n'est saisi qu'à un
          endroit (pleins, dépenses, clôture d'atelier) et additionné ici. */}
      <div style={{ marginBottom: 'var(--sp-5)' }}>
        <TileGrid>
          <Tile Icon={Receipt} value={formatFCFA(costs.expenses)} label="Dépenses saisies" />
          <Tile Icon={Fuel} tone="warning" value={formatFCFA(costs.fuel)} label="Carburant" hint="Pleins" />
          <Tile
            Icon={Wrench}
            tone="info"
            value={formatFCFA(costs.workshop)}
            label="Atelier"
            hint="Interventions clôturées"
          />
          <Tile Icon={Wallet} tone="success" value={formatFCFA(costs.total)} label="Coût d’exploitation" />
        </TileGrid>
      </div>

      {byCategory.length > 0 && (
        <div style={{ marginBottom: 'var(--sp-5)' }}>
          <Panel title="Dépenses par type">
            {byCategory.map((c) => (
              <div className="meter-row" key={c.category}>
                <span className="meter-label">{EXPENSE_CATEGORY_LABELS[c.category]}</span>
                <div
                  className="meter-track"
                  role="img"
                  aria-label={`${EXPENSE_CATEGORY_LABELS[c.category]} : ${Math.round((c.amount / costs.expenses) * 100)} % des dépenses`}
                >
                  <div className="meter-fill" style={{ width: `${(c.amount / costs.expenses) * 100}%` }} />
                </div>
                <span className="meter-value">{formatAmount(c.amount)}</span>
              </div>
            ))}
          </Panel>
        </div>
      )}

      <Toolbar>
        <Chips
          options={categoryOptions}
          value={categoryFilter}
          onChange={setCategoryFilter}
          label="Filtrer par type"
        />
      </Toolbar>

      <Panel
        flush
        footer={
          filtered.length > 0 ? (
            <>
              <span>
                {filtered.length} dépense{filtered.length > 1 ? 's' : ''}
                {filtered.length !== inScope.length && ` sur ${inScope.length}`}
              </span>
              <strong style={{ color: 'var(--text-primary)' }}>{formatAmount(filteredTotal)}</strong>
            </>
          ) : undefined
        }
      >
        {filtered.length === 0 ? (
          <Blank
            Icon={Receipt}
            title={inScope.length === 0 ? `Aucune dépense — ${periodName}` : 'Aucune dépense ne correspond'}
            text={
              inScope.length === 0
                ? 'Les péages, lavages, pièces et locations saisis apparaîtront ici.'
                : 'Élargissez la recherche ou retirez un filtre.'
            }
            action={
              inScope.length === 0 ? (
                canAct ? (
                  <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
                    <Plus size={16} />
                    Ajouter une dépense
                  </button>
                ) : undefined
              ) : (
                <button className="btn btn-secondary" onClick={resetFilters}>
                  Réinitialiser les filtres
                </button>
              )
            }
          />
        ) : (
          <ListTable columns={columns}>
            {filtered.map((e) => {
              const vehicleCode = e.vehicleCode ?? vehicles.find((x) => x.id === e.vehicleId)?.code
              const missionCode = e.missionCode ?? missions.find((x) => x.id === e.missionId)?.code
              const meta = [formatDate(e.date), e.reference && `n° ${e.reference}`, e.createdByName]
                .filter(Boolean)
                .join(' · ')
              return (
                <Row key={e.id}>
                  <Cell label="Dépense">
                    <Identity title={e.label} meta={meta} />
                  </Cell>
                  <Cell label="Engin"><span className="nowrap">{vehicleCode ?? '—'}</span></Cell>
                  <Cell label="Mission"><span className="nowrap">{missionCode ?? 'Hors mission'}</span></Cell>
                  <Cell label="Type">{EXPENSE_CATEGORY_LABELS[e.category] ?? e.category}</Cell>
                  <Cell label="Montant" numeric primary>{formatAmount(e.amount)}</Cell>
                  {canAct && (
                    <Cell label="Actions">
                      <button
                        className="btn btn-ghost btn-sm"
                        aria-label={`Supprimer la dépense ${e.label}`}
                        onClick={() => {
                          setDeleteError(null)
                          setToDelete(e)
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </Cell>
                  )}
                </Row>
              )
            })}
          </ListTable>
        )}
      </Panel>

      <Drawer open={addOpen} title="Ajouter une dépense" onClose={() => setAddOpen(false)}>
        <ExpenseForm
          vehicles={vehicles}
          missions={missions}
          onSubmit={record}
          onCancel={() => setAddOpen(false)}
        />
      </Drawer>

      <Modal
        open={Boolean(toDelete)}
        title="Supprimer cette dépense ?"
        onClose={() => setToDelete(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setToDelete(null)} disabled={deleting}>
              Annuler
            </button>
            <button className="btn btn-danger" onClick={confirmDelete} disabled={deleting}>
              {deleting ? 'Suppression…' : 'Supprimer'}
            </button>
          </>
        }
      >
        {toDelete && (
          <p>
            {toDelete.label} — <strong>{formatAmount(toDelete.amount)}</strong>, le {formatDate(toDelete.date)}.
            La suppression est inscrite au journal.
          </p>
        )}
        {deleteError && (
          <div className="form-feedback is-error" role="alert">
            <span>{deleteError}</span>
          </div>
        )}
      </Modal>
    </div>
  )
}
