import { useState } from 'react'
import { DriverLayout } from './DriverLayout'
import { useDriverData } from './useDriverData'
import { ExpenseForm } from '@/components/fleet/ExpenseForm'
import { FuelForm } from '@/components/fleet/FuelForm'
import { useFleetStore } from '@/store/fleetStore'
import { useOfflineStore } from '@/store/offlineStore'
import { isOpen } from '@/utils/booking'
import { formatAmount, formatDate, formatNumber } from '@/utils/format'
import { CheckCircle2, Fuel, Receipt } from 'lucide-react'
import type { ExpenseInput, FuelInput } from '@/types'

/**
 * Pleins et petites dépenses payés sur le terrain (CDC §5.5). L'opérateur les
 * saisit au moment où il paie, sur sa mission ; le chef de projet les retrouve
 * dans le coût de la mission.
 */
export function DriverFrais() {
  const { mission } = useDriverData()
  const { missions, vehicles, fuelEntries, expenses, addFuelEntry, addExpense } = useFleetStore()
  const [form, setForm] = useState<'fuel' | 'expense' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const open = missions.filter(isOpen)
  const codeOf = (id?: string) => missions.find((m) => m.id === id)?.code ?? ''

  const start = (kind: 'fuel' | 'expense') => {
    setNotice(null)
    setForm(kind)
  }
  const saveFuel = async (input: FuelInput) => {
    await addFuelEntry(input)
    setForm(null)
    // Sans réseau, le bandeau « en attente » dit déjà ce qu'il advient du plein.
    const waiting = useOfflineStore.getState().queue.some((e) => !e.error)
    setNotice(waiting ? null : 'Plein enregistré.')
  }
  const saveExpense = async (input: ExpenseInput) => {
    const saved = await addExpense(input)
    setForm(null)
    setNotice(saved && `Dépense enregistrée : ${saved.label}.`)
  }

  const rows = [
    ...fuelEntries.map((f) => ({
      id: f.id,
      date: f.date,
      title: `Plein de ${formatNumber(f.liters)} L`,
      detail: [formatDate(f.date), f.station, codeOf(f.missionId)].filter(Boolean).join(' · '),
      amount: f.amount,
    })),
    ...expenses.map((e) => ({
      id: e.id,
      date: e.date,
      title: e.label,
      detail: [formatDate(e.date), e.missionCode ?? codeOf(e.missionId)].filter(Boolean).join(' · '),
      amount: e.amount,
    })),
  ].sort((a, b) => b.date.slice(0, 10).localeCompare(a.date.slice(0, 10)))

  return (
    <DriverLayout title="Mes frais">
      {notice && (
        <div className="form-feedback is-success" role="status">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>
      )}

      {form ? (
        <div className="card">
          <div className="card-title">{form === 'fuel' ? 'Nouveau plein' : 'Nouvelle dépense'}</div>
          {form === 'fuel' ? (
            <FuelForm
              missions={open}
              vehicles={vehicles}
              initialMissionId={mission?.id}
              onSubmit={saveFuel}
              onCancel={() => setForm(null)}
            />
          ) : (
            <ExpenseForm
              field
              missions={open}
              vehicles={vehicles}
              initialMissionId={mission?.id}
              onSubmit={saveExpense}
              onCancel={() => setForm(null)}
            />
          )}
        </div>
      ) : open.length > 0 ? (
        <>
          <button className="btn btn-primary btn-block btn-lg" onClick={() => start('fuel')}>
            <Fuel size={18} />
            Saisir un plein
          </button>
          <button className="btn btn-secondary btn-block btn-lg" onClick={() => start('expense')}>
            <Receipt size={18} />
            Saisir une dépense
          </button>
        </>
      ) : (
        <div className="card">
          <p className="muted">
            Aucune mission ouverte : un plein ou une dépense se rattache à une mission. Pour un reçu oublié,
            voyez votre chef de projet.
          </p>
        </div>
      )}

      <div className="card">
        <div className="card-title">Déjà saisis</div>
        {rows.length === 0 ? (
          <p className="muted">Aucun plein ni dépense pour le moment.</p>
        ) : (
          rows.map((r) => (
            <div className="stat-row" key={r.id}>
              <span>
                <strong>{r.title}</strong>
                <span className="muted small" style={{ display: 'block' }}>
                  {r.detail}
                </span>
              </span>
              <strong className="nowrap">{formatAmount(r.amount)}</strong>
            </div>
          ))
        )}
      </div>
    </DriverLayout>
  )
}
