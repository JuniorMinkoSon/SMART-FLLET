import type {
  CostLine,
  CostReport,
  Expense,
  FleetReport,
  FuelEntry,
  Mission,
  MissionCost,
  Vehicle,
} from '@/types'
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  MISSION_STATUS_LABELS,
  VEHICLE_STATUS_LABELS,
} from '@/types'
import { MISSION_STATUS } from '@/services/adapters'
import { formatDate } from '@/utils/format'
import { monthKey, monthLabel } from '@/utils/expenses'

// ---------------------------------------------------------------------------
// Tableau de rapport : une seule description pour l'écran, le CSV et l'impression
// ---------------------------------------------------------------------------

/** Nature d'une colonne : elle décide de l'affichage et de l'export. */
export type ColumnKind = 'text' | 'number' | 'amount' | 'date' | 'percent'

export interface ReportColumn {
  label: string
  kind: ColumnKind
}

export type ReportCell = string | number | null | undefined

export interface ReportTable {
  columns: ReportColumn[]
  rows: ReportCell[][]
  /** Ligne de total, affichée et exportée en dernier. */
  footer?: ReportCell[]
}

const isNumeric = (kind: ColumnKind) => kind !== 'text' && kind !== 'date'
export const numericColumn = (c: ReportColumn) => isNumeric(c.kind)

/** Valeur lisible à l'écran et à l'impression. */
export function displayCell(value: ReportCell, kind: ColumnKind): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'number') {
    const text = value.toLocaleString('fr-FR')
    return kind === 'percent' ? `${text} %` : text
  }
  if (kind === 'date') return formatDate(value)
  return value
}

/**
 * Cellule CSV pour Excel en configuration française.
 *
 * Les nombres partent sans séparateur de milliers, virgule décimale : Excel
 * les additionne. Un texte qui commence par =, +, -, @ serait exécuté comme
 * une formule à l'ouverture : il est préfixé d'une apostrophe, qui le garde
 * en texte. Un libellé de dépense ou un nom de chantier saisi par n'importe
 * quel utilisateur finit dans ces fichiers.
 */
export function csvCell(value: ReportCell, kind: ColumnKind = 'text'): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100).replace('.', ',')
  }
  let s = kind === 'date' ? value.slice(0, 10) : value
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Fichier CSV complet, avec la marque UTF-8 qu'attend Excel pour les accents. */
export function toCsv(table: ReportTable): string {
  const kinds = table.columns.map((c) => c.kind)
  const line = (cells: ReportCell[]) => cells.map((c, i) => csvCell(c, kinds[i])).join(';')
  const lines = [
    table.columns.map((c) => csvCell(c.label)).join(';'),
    ...table.rows.map(line),
    ...(table.footer ? [line(table.footer)] : []),
  ]
  return '\uFEFF' + lines.join('\r\n')
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Page imprimable (« Enregistrer en PDF » du navigateur).
 *
 * Tout ce qui vient des données est échappé. Cette page s'ouvre dans une
 * fenêtre de la même origine que l'application : un nom de chantier contenant
 * du HTML y aurait été exécuté, avec accès au jeton de session.
 */
export function printableHtml(input: {
  title: string
  subtitle: string
  table: ReportTable
  logoUrl: string
}): string {
  const { title, subtitle, table, logoUrl } = input
  const align = (c: ReportColumn) => (isNumeric(c.kind) ? ' class="num"' : '')
  const cells = (row: ReportCell[], tag: 'td' | 'th') =>
    row
      .map((v, i) => `<${tag}${align(table.columns[i])}>${escapeHtml(displayCell(v, table.columns[i].kind))}</${tag}>`)
      .join('')
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)} — Smart Fleet</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1d29; margin: 32px; }
  .head { display: flex; align-items: center; gap: 14px; border-bottom: 3px solid #f5a300; padding-bottom: 14px; }
  .head img { height: 48px; }
  .head h1 { font-size: 20px; margin: 0; }
  .head .sub { color: #6b7280; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 12px; }
  th { background: #101528; color: #fff; text-align: left; padding: 8px 10px; }
  td { padding: 7px 10px; border-bottom: 1px solid #e5e7eb; }
  tr:nth-child(even) td { background: #f8f9fb; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  tfoot th { background: #eef0f4; color: #1a1d29; }
  .foot { margin-top: 24px; color: #6b7280; font-size: 11px; text-align: center; }
</style>
</head>
<body>
  <div class="head">
    <img src="${escapeHtml(logoUrl)}" alt="Smart Fleet" />
    <div>
      <h1>${escapeHtml(title)}</h1>
      <div class="sub">${escapeHtml(subtitle)}</div>
    </div>
  </div>
  <table>
    <thead><tr>${table.columns.map((c) => `<th${align(c)}>${escapeHtml(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${table.rows.map((r) => `<tr>${cells(r, 'td')}</tr>`).join('')}</tbody>
    ${table.footer ? `<tfoot><tr>${cells(table.footer, 'th')}</tr></tfoot>` : ''}
  </table>
  <div class="foot">Document généré par Smart Fleet — gestion de flotte Génie Sélect / LocaConnecté</div>
  <script>window.onload = function () { window.print() }</script>
</body>
</html>`
}

// ---------------------------------------------------------------------------
// Périodes
// ---------------------------------------------------------------------------

export interface ReportPeriod {
  key: string
  label: string
  /** Bornes incluses, AAAA-MM-JJ ; absentes = depuis l'origine. */
  from?: string
  to?: string
}

function monthBounds(key: string): { from: string; to: string } {
  const [y, m] = key.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return { from: `${key}-01`, to: `${key}-${String(last).padStart(2, '0')}` }
}

/** Mois en cours, mois précédent, année en cours, année précédente, tout. */
export function reportPeriods(today: string): ReportPeriod[] {
  const current = monthKey(today)
  const [y, m] = current.split('-').map(Number)
  const previous = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  return [
    { key: current, label: `${monthLabel(current)} (mois en cours)`, ...monthBounds(current) },
    { key: previous, label: monthLabel(previous), ...monthBounds(previous) },
    { key: String(y), label: `Année ${y}`, from: `${y}-01-01`, to: `${y}-12-31` },
    { key: String(y - 1), label: `Année ${y - 1}`, from: `${y - 1}-01-01`, to: `${y - 1}-12-31` },
    { key: 'all', label: 'Depuis le début' },
  ]
}

/** Une date (ou date-heure) dans la période, bornes incluses. */
export function inRange(date: string | undefined, period: ReportPeriod): boolean {
  if (!period.from && !period.to) return true
  if (!date) return false
  const day = date.slice(0, 10)
  return (!period.from || day >= period.from) && (!period.to || day <= period.to)
}

// ---------------------------------------------------------------------------
// Tableaux
// ---------------------------------------------------------------------------

const amount = (label: string): ReportColumn => ({ label: `${label} (FCFA)`, kind: 'amount' })
const text = (label: string): ReportColumn => ({ label, kind: 'text' })

const sumOf = (rows: ReportCell[][], i: number) =>
  rows.reduce((s, r) => s + (typeof r[i] === 'number' ? (r[i] as number) : 0), 0)

/** Coûts par engin, chantier ou mois ; la ligne de total reprend celle du serveur. */
export function costTable(lines: CostLine[], totals: CostLine, first: string, detail?: string): ReportTable {
  const head = detail ? [text(first), text(detail)] : [text(first)]
  return {
    columns: [...head, amount('Carburant'), amount('Dépenses'), amount('Atelier'), amount('Total')],
    rows: lines.map((l) => [
      l.label,
      ...(detail ? [l.detail ?? ''] : []),
      l.fuel,
      l.expenses,
      l.workshop,
      l.total,
    ]),
    footer: ['Total', ...(detail ? [''] : []), totals.fuel, totals.expenses, totals.workshop, totals.total],
  }
}

export function missionStatusLabel(code?: string | null): string {
  const status = code ? MISSION_STATUS[code] : undefined
  return status ? MISSION_STATUS_LABELS[status] : code ?? ''
}

export function missionCostTable(missions: MissionCost[]): ReportTable {
  const rows: ReportCell[][] = missions.map((m) => [
    m.code,
    m.site,
    m.vehicleCode,
    m.startDate,
    m.endDate,
    missionStatusLabel(m.status),
    m.budget,
    m.fuel,
    m.expenses,
    m.total,
    m.budgetRatio,
  ])
  const budget = sumOf(rows, 6)
  const total = sumOf(rows, 9)
  return {
    columns: [
      text('Mission'),
      text('Chantier'),
      text('Engin'),
      { label: 'Début', kind: 'date' },
      { label: 'Fin', kind: 'date' },
      text('Statut'),
      amount('Budget'),
      amount('Carburant'),
      amount('Dépenses'),
      amount('Coût réel'),
      { label: 'Du budget', kind: 'percent' },
    ],
    rows,
    footer: [
      'Total', '', '', '', '', '',
      budget, sumOf(rows, 7), sumOf(rows, 8), total,
      budget > 0 ? Math.round((total * 100) / budget) : null,
    ],
  }
}

/**
 * Synthèse direction : l'état du parc à l'instant, les coûts et les budgets
 * de la période.
 */
export function synthesisTable(fleet: FleetReport | null, costs: CostReport, periodLabel: string): ReportTable {
  const rows: ReportCell[][] = []
  if (fleet) {
    rows.push(
      ['Parc (aujourd’hui)', 'Engins', fleet.fleet.total],
      ['Parc (aujourd’hui)', 'Disponibles', fleet.fleet.available],
      ['Parc (aujourd’hui)', 'Immobilisés (maintenance, hors service)', fleet.fleet.immobilized],
      ['Parc (aujourd’hui)', 'Taux de disponibilité (%)', fleet.fleet.availabilityRate],
      ['Missions (aujourd’hui)', 'Non clôturées', fleet.missions.active],
      ['Missions (aujourd’hui)', 'En retard', fleet.missions.overdue],
      ['Opérateurs (aujourd’hui)', 'Opérateurs', fleet.drivers.total],
      ['Opérateurs (aujourd’hui)', 'Disponibles', fleet.drivers.available],
      ['Alertes (aujourd’hui)', 'Urgentes', fleet.alerts.urgent ?? 0],
      ['Alertes (aujourd’hui)', 'À surveiller', fleet.alerts.attention ?? 0],
    )
  }
  const c = costs.totals
  const label = `Coûts — ${periodLabel}`
  rows.push(
    [label, 'Carburant (FCFA)', c.fuel],
    [label, 'Dépenses saisies (FCFA)', c.expenses],
    [label, 'Atelier (FCFA)', c.workshop],
    [label, 'Coût d’exploitation (FCFA)', c.total],
  )
  for (const cat of EXPENSE_CATEGORIES) {
    const v = costs.expensesByCategory[cat] ?? 0
    if (v > 0) rows.push([label, `dont ${EXPENSE_CATEGORY_LABELS[cat].toLowerCase()} (FCFA)`, v])
  }
  const budget = costs.missions.reduce((s, m) => s + m.budget, 0)
  const real = costs.missions.reduce((s, m) => s + m.total, 0)
  const over = costs.missions.filter((m) => m.budget > 0 && m.total > m.budget).length
  const mLabel = `Missions — ${periodLabel}`
  rows.push(
    [mLabel, 'Missions actives sur la période', costs.missions.length],
    [mLabel, 'Budget cumulé (FCFA)', budget],
    [mLabel, 'Coût réel cumulé (FCFA)', real],
    [mLabel, 'Missions en dépassement de budget', over],
  )
  return { columns: [text('Rubrique'), text('Indicateur'), { label: 'Valeur', kind: 'number' }], rows }
}

export function fleetTable(vehicles: Vehicle[]): ReportTable {
  return {
    columns: [
      text('Code'), text('Type'), text('Désignation'), text('Immatriculation'), text('Statut'),
      { label: 'Km', kind: 'number' }, { label: 'Heures moteur', kind: 'number' },
      { label: 'Carburant', kind: 'percent' }, text('État'),
    ],
    rows: [...vehicles]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((v) => [
        v.code, v.type, v.name, v.plate, VEHICLE_STATUS_LABELS[v.status],
        v.km, v.engineHours, v.fuelLevel, v.condition,
      ]),
  }
}

export function fuelTable(
  entries: FuelEntry[],
  vehicles: Vehicle[],
  missions: Mission[],
  period: ReportPeriod,
): ReportTable {
  const rows: ReportCell[][] = entries
    .filter((f) => inRange(f.date, period))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((f) => [
      f.date,
      vehicles.find((v) => v.id === f.vehicleId)?.code ?? '',
      missions.find((m) => m.id === f.missionId)?.code ?? '',
      f.station ?? '',
      f.liters,
      f.amount,
    ])
  return {
    columns: [
      { label: 'Date', kind: 'date' }, text('Engin'), text('Mission'), text('Station'),
      { label: 'Litres', kind: 'number' }, amount('Montant'),
    ],
    rows,
    footer: ['Total', '', '', '', sumOf(rows, 4), sumOf(rows, 5)],
  }
}

export function expenseTable(expenses: Expense[], vehicles: Vehicle[], period: ReportPeriod): ReportTable {
  const rows: ReportCell[][] = expenses
    .filter((e) => inRange(e.date, period))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => [
      e.date,
      EXPENSE_CATEGORY_LABELS[e.category] ?? e.category,
      e.label,
      e.vehicleCode ?? vehicles.find((v) => v.id === e.vehicleId)?.code ?? '',
      e.missionCode ?? '',
      e.reference ?? '',
      e.amount,
    ])
  return {
    columns: [
      { label: 'Date', kind: 'date' }, text('Type'), text('Libellé'), text('Engin'), text('Mission'),
      text('N° de facture'), amount('Montant'),
    ],
    rows,
    footer: ['Total', '', '', '', '', '', sumOf(rows, 6)],
  }
}
