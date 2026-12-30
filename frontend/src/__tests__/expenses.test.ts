import { describe, it, expect } from 'vitest'
import type { Expense, ExpenseInput, FuelEntry, Maintenance } from '@/types'
import {
  inPeriod, insertByDate, missionCost, monthKey, monthLabel, periodCosts, periodOptions, todayIso, validateExpense,
} from '@/utils/expenses'
import { toExpense, toExpensePayload } from '@/services/adapters'

const TODAY = '2026-12-10'

const input = (over: Partial<ExpenseInput> = {}): ExpenseInput => ({
  vehicleId: 'v1',
  missionId: '',
  category: 'PEAGE',
  label: 'Péage autoroute du Nord',
  amount: '2500',
  date: '2026-12-09',
  reference: '',
  ...over,
})

const expense = (over: Partial<Expense>): Expense => ({
  id: Math.random().toString(36),
  vehicleId: 'v1',
  category: 'PEAGE',
  label: 'Péage',
  amount: 1000,
  date: '2026-12-01',
  ...over,
})

const fuel = (over: Partial<FuelEntry>): FuelEntry => ({
  id: Math.random().toString(36),
  vehicleId: 'v1',
  liters: 50,
  amount: 40000,
  date: '2026-12-02T10:00:00',
  ...over,
})

const workshop = (over: Partial<Maintenance>): Maintenance => ({
  id: Math.random().toString(36),
  vehicleId: 'v1',
  vehicleCode: 'ENG-001',
  type: 'CORRECTIVE',
  status: 'TERMINEE',
  description: 'Freins',
  cost: 150000,
  completedDate: '2026-12-05',
  createdAt: '2026-12-03T08:00:00',
  ...over,
})

describe('Saisie d’une dépense', () => {
  it('accepte une saisie complète', () => {
    expect(validateExpense(input(), TODAY)).toBeNull()
    expect(validateExpense(input({ vehicleId: '', missionId: 'm1' }), TODAY)).toBeNull()
  })

  it('exige un engin ou une mission, un type et un libellé', () => {
    expect(validateExpense(input({ vehicleId: '' }), TODAY)).toMatch(/engin/)
    expect(validateExpense(input({ category: '' }), TODAY)).toMatch(/type/)
    expect(validateExpense(input({ label: '   ' }), TODAY)).toMatch(/libellé/)
  })

  it('refuse un montant nul, négatif ou décimal', () => {
    for (const amount of ['', '0', '-5', '12.5', 'abc']) {
      expect(validateExpense(input({ amount }), TODAY)).toMatch(/montant/)
    }
  })

  it('refuse une date future ou absente', () => {
    expect(validateExpense(input({ date: '2026-12-11' }), TODAY)).toMatch(/futur/)
    expect(validateExpense(input({ date: '' }), TODAY)).toMatch(/date/)
    expect(validateExpense(input({ date: TODAY }), TODAY)).toBeNull()
  })

  it('envoie la mission sans engin : le serveur prend celui de la mission', () => {
    expect(toExpensePayload(input({ missionId: 'm1', reference: '  ' }))).toEqual({
      vehicleId: null,
      missionId: 'm1',
      category: 'PEAGE',
      label: 'Péage autoroute du Nord',
      amount: 2500,
      date: '2026-12-09',
      reference: null,
    })
    expect(toExpensePayload(input())).toMatchObject({ vehicleId: 'v1', missionId: null })
  })

  it('convertit la réponse du serveur', () => {
    expect(toExpense({
      id: 'e1', vehicleId: 'v1', vehicleCode: 'ENG-001', missionId: null, missionCode: null,
      category: 'LAVAGE', label: 'Lavage', amount: 7000, date: '2026-12-01',
      reference: null, createdByName: 'Awa Konan',
    })).toEqual({
      id: 'e1', vehicleId: 'v1', vehicleCode: 'ENG-001', missionId: undefined, missionCode: undefined,
      category: 'LAVAGE', label: 'Lavage', amount: 7000, date: '2026-12-01',
      reference: undefined, createdByName: 'Awa Konan',
    })
  })
})

describe('Périodes', () => {
  it('range une date dans son mois', () => {
    expect(monthKey('2026-12-10')).toBe('2026-12')
    expect(monthKey('2026-11-30T23:00:00')).toBe('2026-11')
    expect(monthLabel('2026-12')).toBe('décembre 2026')
    expect(inPeriod('2026-11-30', '2026-12')).toBe(false)
    expect(inPeriod('2026-11-30', '')).toBe(true)
    expect(inPeriod(undefined, '2026-12')).toBe(false)
  })

  it('propose le mois en cours et les mois qui ont des dépenses, du plus récent au plus ancien', () => {
    expect(periodOptions(['2026-10-02', '2026-03-15', '2026-10-20'], TODAY))
      .toEqual(['2026-12', '2026-10', '2026-03'])
  })

  it('date du jour en heure locale', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })
})

describe('Coûts', () => {
  const sources = {
    expenses: [
      expense({ amount: 2500, date: '2026-12-01' }),
      expense({ amount: 9000, date: '2026-11-15' }),
      expense({ vehicleId: 'v2', amount: 45000, date: '2026-12-03' }),
    ],
    fuelEntries: [fuel({}), fuel({ vehicleId: 'v2', amount: 60000 }), fuel({ date: '2026-11-20T08:00:00' })],
    maintenances: [
      workshop({}),
      // Non clôturée : son coût n'est pas encore connu.
      workshop({ status: 'EN_COURS', cost: undefined, completedDate: undefined }),
      workshop({ completedDate: '2026-11-28' }),
    ],
  }

  it('additionne pleins, dépenses et atelier sur la période', () => {
    expect(periodCosts(sources, '2026-12')).toEqual({
      expenses: 47500, fuel: 100000, workshop: 150000, total: 297500,
    })
  })

  it('se restreint à un engin', () => {
    expect(periodCosts(sources, '2026-12', 'v1')).toEqual({
      expenses: 2500, fuel: 40000, workshop: 150000, total: 192500,
    })
    expect(periodCosts(sources, '', 'v1').total).toBe(2500 + 9000 + 40000 + 40000 + 150000 + 150000)
  })

  it('coût réel d’une mission face à son budget', () => {
    const exp = [expense({ missionId: 'm1', amount: 20000 }), expense({ missionId: 'm2', amount: 5000 })]
    const fu = [fuel({ missionId: 'm1', amount: 100000 })]
    expect(missionCost('m1', 100000, exp, fu)).toEqual({ fuel: 100000, expenses: 20000, total: 120000, ratio: 120 })
    expect(missionCost('m1', 0, exp, fu).ratio).toBeUndefined()
  })
})

describe('Montant exact', () => {
  it('garde les unités, là où formatFCFA arrondit au millier', async () => {
    const { formatAmount, formatFCFA } = await import('@/utils/format')
    expect(formatFCFA(3500)).toBe('4k FCFA')
    expect(formatAmount(3500).replace(/\s/g, ' ')).toBe('3 500 FCFA')
    expect(formatAmount(150000).replace(/\s/g, ' ')).toBe('150 000 FCFA')
  })
})

describe('Ordre de la liste', () => {
  it('range une dépense saisie après coup à sa date, pas en tête', () => {
    const list = [expense({ id: 'a', date: '2026-12-10' }), expense({ id: 'b', date: '2026-11-02' })]
    expect(insertByDate(list, expense({ id: 'n', date: '2026-11-20' })).map((e) => e.id)).toEqual(['a', 'n', 'b'])
    expect(insertByDate(list, expense({ id: 'n', date: '2026-12-10' })).map((e) => e.id)).toEqual(['n', 'a', 'b'])
    expect(insertByDate(list, expense({ id: 'n', date: '2026-01-01' })).map((e) => e.id)).toEqual(['a', 'b', 'n'])
    expect(insertByDate([], expense({ id: 'n' })).map((e) => e.id)).toEqual(['n'])
  })
})
