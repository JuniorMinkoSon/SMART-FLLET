import type { Expense, ExpenseInput, FuelEntry, Maintenance } from '@/types'
import { EXPENSE_CATEGORIES } from '@/types'

/** Date du jour au format AAAA-MM-JJ, en heure locale. */
export function todayIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * Contrôle d'une dépense avant envoi : les mêmes règles que le serveur, pour
 * garder le formulaire ouvert avec un message précis.
 */
export function validateExpense(input: ExpenseInput, today: string): string | null {
  if (!input.vehicleId && !input.missionId) return 'Choisissez l’engin concerné, ou la mission.'
  if (!input.category || !EXPENSE_CATEGORIES.includes(input.category)) return 'Choisissez le type de dépense.'
  const label = input.label.trim()
  if (!label) return 'Indiquez un libellé : ce qui a été payé.'
  if (label.length > 255) return 'Le libellé dépasse 255 caractères.'
  if (!/^\d+$/.test(input.amount.trim()) || Number(input.amount) <= 0) {
    return 'Le montant doit être un nombre entier de francs CFA, supérieur à zéro.'
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return 'Indiquez la date de la dépense.'
  if (input.date > today) return 'La date de la dépense ne peut pas être dans le futur.'
  if (input.reference.trim().length > 100) return 'La référence dépasse 100 caractères.'
  return null
}

/** Mois d'une date ISO (« 2026-12-10 » ou « 2026-12-10T08:00:00 ») : « 2026-12 ». */
export function monthKey(date: string): string {
  return date.slice(0, 7)
}

/** « 2026-12 » → « décembre 2026 ». */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
}

/**
 * Mois proposés au filtre : ceux qui ont des dépenses, plus le mois en cours
 * (même vide, c'est celui qu'on consulte d'abord), du plus récent au plus ancien.
 */
export function periodOptions(dates: string[], today: string): string[] {
  const keys = new Set(dates.filter(Boolean).map(monthKey))
  keys.add(monthKey(today))
  return [...keys].sort().reverse()
}

/** Période vide = toutes les dates. */
export function inPeriod(date: string | undefined, period: string): boolean {
  if (!period) return true
  return !!date && monthKey(date) === period
}

export interface PeriodCosts {
  /** Dépenses saisies (péages, lavages, pièces…). */
  expenses: number
  /** Pleins de carburant. */
  fuel: number
  /** Interventions d'atelier clôturées, à leur date de clôture. */
  workshop: number
  total: number
}

/**
 * Coût d'exploitation d'une période, toutes sources confondues. Chaque coût
 * n'existe qu'à un seul endroit : les pleins, les dépenses, et le coût de
 * clôture des interventions.
 */
export function periodCosts(
  sources: { expenses: Expense[]; fuelEntries: FuelEntry[]; maintenances: Maintenance[] },
  period: string,
  vehicleId = '',
): PeriodCosts {
  const forVehicle = (id: string | undefined) => !vehicleId || id === vehicleId
  const expenses = sources.expenses
    .filter((e) => forVehicle(e.vehicleId) && inPeriod(e.date, period))
    .reduce((s, e) => s + e.amount, 0)
  const fuel = sources.fuelEntries
    .filter((f) => forVehicle(f.vehicleId) && inPeriod(f.date, period))
    .reduce((s, f) => s + f.amount, 0)
  const workshop = sources.maintenances
    .filter((m) => m.status === 'TERMINEE' && m.cost && forVehicle(m.vehicleId))
    .filter((m) => inPeriod(m.completedDate, period))
    .reduce((s, m) => s + (m.cost ?? 0), 0)
  return { expenses, fuel, workshop, total: expenses + fuel + workshop }
}

export interface MissionCost {
  fuel: number
  expenses: number
  total: number
  /** Budget consommé, en pourcentage ; absent sans budget. */
  ratio?: number
}

/**
 * Insère une dépense ou un plein à sa place : la plus récente en tête, comme le serveur
 * trie. Une dépense saisie après coup (un lavage du mois dernier) ne doit pas
 * passer devant celles d'aujourd'hui. À date égale, la nouvelle passe devant.
 */
export function insertByDate<T extends { date: string }>(list: T[], expense: T): T[] {
  const at = list.findIndex((e) => e.date <= expense.date)
  return at === -1 ? [...list, expense] : [...list.slice(0, at), expense, ...list.slice(at)]
}

/** Coût réel d'une mission (pleins et dépenses rattachés), comparé à son budget. */
export function missionCost(
  missionId: string,
  budget: number | undefined,
  expenses: Expense[],
  fuelEntries: FuelEntry[],
): MissionCost {
  const fuel = fuelEntries.filter((f) => f.missionId === missionId).reduce((s, f) => s + f.amount, 0)
  const spent = expenses.filter((e) => e.missionId === missionId).reduce((s, e) => s + e.amount, 0)
  const total = fuel + spent
  return {
    fuel,
    expenses: spent,
    total,
    ratio: budget && budget > 0 ? Math.round((total / budget) * 100) : undefined,
  }
}
