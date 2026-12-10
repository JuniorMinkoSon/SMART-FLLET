import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import type { CostLine, CostReport, Expense, FleetReport, FuelEntry, Mission, Vehicle } from '@/types'
import {
  costTable,
  csvCell,
  displayCell,
  escapeHtml,
  expenseTable,
  fuelTable,
  inRange,
  missionCostTable,
  printableHtml,
  reportPeriods,
  synthesisTable,
  toCsv,
} from '@/utils/reports'
import type { ReportTable } from '@/utils/reports'

const nbsp = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ')

const line = (over: Partial<CostLine>): CostLine => ({
  key: 'k', label: 'L', detail: null, fuel: 0, expenses: 0, workshop: 0, total: 0, ...over,
})

describe('Export CSV', () => {
  it('écrit les nombres sans séparateur de milliers, virgule décimale', () => {
    expect(csvCell(150000, 'amount')).toBe('150000')
    expect(csvCell(45.5, 'number')).toBe('45,5')
    expect(csvCell(null)).toBe('')
    expect(csvCell('2026-12-10T10:29:37.38', 'date')).toBe('2026-12-10')
  })

  it('neutralise un texte qui serait exécuté comme une formule Excel', () => {
    expect(csvCell('=HYPERLINK("http://x","clic")')).toBe('"\'=HYPERLINK(""http://x"",""clic"")"')
    expect(csvCell('+33 6 00')).toBe("'+33 6 00")
    expect(csvCell('-5')).toBe("'-5")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell('Péage A1')).toBe('Péage A1')
  })

  it('encadre un texte qui contient un séparateur, un guillemet ou un saut de ligne', () => {
    expect(csvCell('Pièces; filtres')).toBe('"Pièces; filtres"')
    expect(csvCell('Grue "mobile"')).toBe('"Grue ""mobile"""')
    expect(csvCell('ligne\nsuivante')).toBe('"ligne\nsuivante"')
  })

  it('produit un fichier complet : marque UTF-8, en-tête, lignes, total', () => {
    const table: ReportTable = {
      columns: [{ label: 'Engin', kind: 'text' }, { label: 'Total (FCFA)', kind: 'amount' }],
      rows: [['ENG-001', 87500]],
      footer: ['Total', 87500],
    }
    expect(toCsv(table)).toBe('\uFEFFEngin;Total (FCFA)\r\nENG-001;87500\r\nTotal;87500')
  })
})

describe('Impression', () => {
  it('échappe les données : un nom de chantier en HTML ne s’exécute pas', () => {
    const payload = '<img src=x onerror="alert(document.cookie)">'
    const html = printableHtml({
      title: `Rapport ${payload}`,
      subtitle: 'décembre 2026',
      table: { columns: [{ label: 'Chantier', kind: 'text' }], rows: [[payload]] },
      logoUrl: 'http://localhost/logo.png',
    })
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(document.cookie)&quot;&gt;')
    expect(escapeHtml(`a&b<'"`)).toBe('a&amp;b&lt;&#39;&quot;')
  })

  it('le script d’impression est autorisé par la politique de sécurité de nginx', () => {
    const html = printableHtml({
      title: 'Rapport',
      subtitle: 'décembre 2026',
      table: { columns: [{ label: 'Chantier', kind: 'text' }], rows: [['Cocody']] },
      logoUrl: 'http://localhost/logo.png',
    })
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts).toHaveLength(1)
    // Un script modifié sans mettre à jour le hash : la page s’ouvre, mais la
    // boîte d’impression ne vient plus, sans erreur visible.
    const hash = createHash('sha256').update(scripts[0]).digest('base64')
    const conf = readFileSync(resolve(__dirname, '../../nginx-security-headers.conf'), 'utf8')
    expect(conf).toContain(`'sha256-${hash}'`)
  })

  it('affiche montants, pourcentages, dates et cases vides', () => {
    expect(nbsp(displayCell(150000, 'amount'))).toBe('150 000')
    expect(displayCell(112, 'percent')).toBe('112 %')
    expect(displayCell('2026-12-10', 'date')).toBe('10 déc. 2026')
    expect(displayCell(null, 'text')).toBe('—')
    expect(displayCell('', 'text')).toBe('—')
  })
})

describe('Périodes', () => {
  it('mois en cours, mois précédent, années, depuis le début', () => {
    const p = reportPeriods('2026-12-10')
    expect(p.map((x) => x.key)).toEqual(['2026-12', '2026-11', '2026', '2025', 'all'])
    expect(p[0]).toMatchObject({ label: 'décembre 2026 (mois en cours)', from: '2026-12-01', to: '2026-12-31' })
    expect(p[1]).toMatchObject({ from: '2026-11-01', to: '2026-11-30' })
    expect(p[2]).toMatchObject({ label: 'Année 2026', from: '2026-01-01', to: '2026-12-31' })
    expect(p[4].from).toBeUndefined()
  })

  it('janvier renvoie à décembre de l’année précédente ; février bissextile', () => {
    expect(reportPeriods('2027-01-15')[1]).toMatchObject({ key: '2026-12', from: '2026-12-01', to: '2026-12-31' })
    expect(reportPeriods('2028-02-03')[0].to).toBe('2028-02-29')
  })

  it('inclut les bornes, accepte une date-heure', () => {
    const dec = reportPeriods('2026-12-10')[0]
    expect(inRange('2026-12-01', dec)).toBe(true)
    expect(inRange('2026-12-31T23:59:00', dec)).toBe(true)
    expect(inRange('2026-11-30', dec)).toBe(false)
    expect(inRange(undefined, dec)).toBe(false)
    expect(inRange(undefined, { key: 'all', label: 'Tout' })).toBe(true)
  })
})

describe('Tableaux de coûts', () => {
  it('par chantier : une colonne de détail, le total du serveur en pied', () => {
    const t = costTable(
      [line({ label: 'Chantier Yopougon', detail: '1 mission', fuel: 84000, expenses: 3500, total: 87500 })],
      line({ fuel: 84000, expenses: 3500, workshop: 85000, total: 172500 }),
      'Chantier',
      'Détail',
    )
    expect(t.columns.map((c) => c.label)).toEqual([
      'Chantier', 'Détail', 'Carburant (FCFA)', 'Dépenses (FCFA)', 'Atelier (FCFA)', 'Total (FCFA)',
    ])
    expect(t.rows[0]).toEqual(['Chantier Yopougon', '1 mission', 84000, 3500, 0, 87500])
    expect(t.footer).toEqual(['Total', '', 84000, 3500, 85000, 172500])
  })

  it('missions : statut lisible, budget et coût cumulés, pourcentage global', () => {
    const t = missionCostTable([
      { id: '1', code: 'MS-0001', site: 'Yopougon', vehicleCode: 'ENG-001', status: 'CLOTUREE',
        startDate: '2026-12-10', endDate: '2026-12-12', budget: 150000, fuel: 84000, expenses: 83500,
        total: 167500, budgetRatio: 112 },
      { id: '2', code: 'MS-0002', site: 'Cocody', vehicleCode: 'ENG-002', status: 'EN_COURS',
        budget: 50000, fuel: 0, expenses: 0, total: 0, budgetRatio: 0 },
    ])
    expect(t.rows[0][5]).toBe('Clôturée')
    expect(t.rows[1][5]).toBe('En cours')
    expect(t.footer?.slice(6)).toEqual([200000, 84000, 83500, 167500, 84])
  })

  it('synthèse : parc, coûts de la période, types de dépense présents, dépassements', () => {
    const fleet: FleetReport = {
      generatedAt: '',
      fleet: { total: 8, available: 7, immobilized: 1, availabilityRate: 88, withoutDriver: 8 },
      missions: { total: 1, active: 0, completed: 1, overdue: 0, totalBudget: 150000 },
      drivers: { total: 3, available: 3 },
      alerts: { urgent: 1, attention: 2, info: 0 },
    }
    const costs: CostReport = {
      generatedAt: '',
      totals: line({ fuel: 84000, expenses: 3500, workshop: 85000, total: 172500 }),
      expensesByCategory: { PEAGE: 3500, LAVAGE: 0 },
      byVehicle: [], bySite: [], byMonth: [],
      missions: [{ id: '1', code: 'MS-0001', budget: 50000, fuel: 84000, expenses: 3500, total: 87500 }],
    }
    const rows = synthesisTable(fleet, costs, 'décembre 2026').rows
    const value = (indicator: string) => rows.find((r) => r[1] === indicator)?.[2]
    expect(value('Taux de disponibilité (%)')).toBe(88)
    expect(value('Urgentes')).toBe(1)
    expect(value('Coût d’exploitation (FCFA)')).toBe(172500)
    expect(value('dont péage (FCFA)')).toBe(3500)
    expect(value('dont lavage (FCFA)')).toBeUndefined()
    expect(value('Missions en dépassement de budget')).toBe(1)
    expect(rows.find((r) => r[1] === 'Carburant (FCFA)')?.[0]).toBe('Coûts — décembre 2026')
    // Sans la synthèse de flotte, les coûts restent présentés.
    expect(synthesisTable(null, costs, 'décembre 2026').rows[0][1]).toBe('Carburant (FCFA)')
  })
})

describe('Listes de la période', () => {
  const vehicles = [{ id: 'v1', code: 'ENG-001' }] as Vehicle[]
  const missions = [{ id: 'm1', code: 'MS-0001' }] as Mission[]
  const dec = reportPeriods('2026-12-10')[0]

  it('pleins : la période seulement, du plus récent au plus ancien, codes et totaux', () => {
    const entries: FuelEntry[] = [
      { id: 'a', vehicleId: 'v1', missionId: 'm1', liters: 60, amount: 48000, date: '2026-12-02T08:00:00' },
      { id: 'b', vehicleId: 'v1', missionId: 'm1', liters: 45.5, amount: 36000, date: '2026-12-09T08:00:00' },
      { id: 'c', vehicleId: 'v1', liters: 10, amount: 8000, date: '2026-11-30T08:00:00' },
    ]
    const t = fuelTable(entries, vehicles, missions, dec)
    expect(t.rows.map((r) => r[0])).toEqual(['2026-12-09T08:00:00', '2026-12-02T08:00:00'])
    expect(t.rows[0].slice(1, 3)).toEqual(['ENG-001', 'MS-0001'])
    expect(t.footer).toEqual(['Total', '', '', '', 105.5, 84000])
  })

  it('dépenses : libellé du type, engin, mission, n° de facture', () => {
    const expenses: Expense[] = [
      { id: 'e', vehicleId: 'v1', vehicleCode: 'ENG-001', missionCode: 'MS-0001', category: 'PEAGE',
        label: 'Péage', amount: 3500, date: '2026-12-10', reference: 'RC-2041' },
      { id: 'f', vehicleId: 'v1', category: 'LAVAGE', label: 'Lavage', amount: 7000, date: '2026-11-20' },
    ]
    const t = expenseTable(expenses, vehicles, dec)
    expect(t.rows).toEqual([['2026-12-10', 'Péage', 'Péage', 'ENG-001', 'MS-0001', 'RC-2041', 3500]])
    expect(t.footer?.[6]).toBe(3500)
  })
})
