import { useMemo, useState } from 'react'
import { useFleetStore } from '@/store/fleetStore'
import { useCostReport, useFleetReport } from '@/hooks/useReports'
import { Blank, Cell, ListTable, Panel, Row, SelectField, Tile, TileGrid, Toolbar } from '@/components/ui'
import { formatDateTime, formatFCFA } from '@/utils/format'
import { todayIso } from '@/utils/expenses'
import {
  costTable,
  displayCell,
  expenseTable,
  fleetTable,
  fuelTable,
  missionCostTable,
  numericColumn,
  printableHtml,
  reportPeriods,
  synthesisTable,
  toCsv,
} from '@/utils/reports'
import type { ReportTable } from '@/utils/reports'
import { Download, FileText, Fuel, Printer, Receipt, Wallet, Wrench } from 'lucide-react'

type ReportType =
  | 'synthese'
  | 'engins'
  | 'chantiers'
  | 'mois'
  | 'missions'
  | 'flotte'
  | 'carburant'
  | 'depenses'

const REPORT_LABELS: Record<ReportType, string> = {
  synthese: 'Synthèse direction',
  engins: 'Coûts par engin',
  chantiers: 'Coûts par chantier',
  mois: 'Coûts par mois',
  missions: 'Budget et coût réel des missions',
  flotte: 'État du parc',
  carburant: 'Pleins',
  depenses: 'Dépenses',
}

/** Rapports calculés par le serveur ; les autres reprennent les listes chargées. */
const SERVER_REPORTS: ReportType[] = ['synthese', 'engins', 'chantiers', 'mois', 'missions']
const COST_TILES: ReportType[] = ['synthese', 'engins', 'chantiers', 'mois']

function downloadCsv(filename: string, table: ReportTable) {
  const blob = new Blob([toCsv(table)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function openPrintable(title: string, subtitle: string, table: ReportTable) {
  const win = window.open('', '_blank')
  if (!win) return
  win.document.write(
    printableHtml({ title, subtitle, table, logoUrl: `${window.location.origin}/logo-smartfleet.png` }),
  )
  win.document.close()
}

export function Rapports() {
  const { vehicles, missions, fuelEntries, expenses } = useFleetStore()
  const today = todayIso()
  const periods = useMemo(() => reportPeriods(today), [today])

  const [type, setType] = useState<ReportType>('synthese')
  const [periodKey, setPeriodKey] = useState(periods[0].key)
  const period = periods.find((p) => p.key === periodKey) ?? periods[0]
  const dated = type !== 'flotte'

  const costs = useCostReport(period.from, period.to)
  const fleet = useFleetReport()
  const fromServer = SERVER_REPORTS.includes(type)
  const loading = fromServer && (costs.loading || (type === 'synthese' && fleet.loading))
  const error = fromServer ? costs.error ?? (type === 'synthese' ? fleet.error : null) : null

  const table = useMemo<ReportTable | null>(() => {
    switch (type) {
      case 'flotte':
        return fleetTable(vehicles)
      case 'carburant':
        return fuelTable(fuelEntries, vehicles, missions, period)
      case 'depenses':
        return expenseTable(expenses, vehicles, period)
    }
    const c = costs.data
    if (!c) return null
    switch (type) {
      case 'engins':
        return costTable(c.byVehicle, c.totals, 'Engin', 'Type')
      case 'chantiers':
        return costTable(c.bySite, c.totals, 'Chantier', 'Détail')
      case 'mois':
        return costTable(c.byMonth, c.totals, 'Mois')
      case 'missions':
        return missionCostTable(c.missions)
      default:
        return synthesisTable(fleet.data, c, period.label)
    }
  }, [type, vehicles, missions, fuelEntries, expenses, period, costs.data, fleet.data])

  const title = REPORT_LABELS[type]
  const subtitle = [
    dated ? period.label : 'État à la date du jour',
    `Smart Fleet — Génie Sélect · Généré le ${formatDateTime(new Date().toISOString())}`,
  ].join(' · ')
  const slug = `rapport-${type}${dated ? `-${period.key}` : ''}-${today}`
  const ready = !loading && !error && table !== null

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-text">
          <h1>Rapports</h1>
          <div className="page-head-sub">
            Coûts par engin, par chantier et par période ; état du parc. Export CSV ou PDF.
          </div>
        </div>
        <div className="page-head-actions">
          <button
            className="btn btn-primary"
            disabled={!ready || table.rows.length === 0}
            onClick={() => table && downloadCsv(`${slug}.csv`, table)}
          >
            <Download size={16} />
            CSV
          </button>
          <button
            className="btn btn-secondary"
            disabled={!ready || table.rows.length === 0}
            onClick={() => table && openPrintable(title, subtitle, table)}
          >
            <Printer size={16} />
            Imprimer ou PDF
          </button>
        </div>
      </div>

      <Toolbar>
        <SelectField value={type} onChange={(v) => setType(v as ReportType)} label="Rapport">
          {(Object.keys(REPORT_LABELS) as ReportType[]).map((t) => (
            <option key={t} value={t}>
              {REPORT_LABELS[t]}
            </option>
          ))}
        </SelectField>
        {dated && (
          <SelectField value={periodKey} onChange={setPeriodKey} label="Période">
            {periods.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </SelectField>
        )}
      </Toolbar>

      {COST_TILES.includes(type) && costs.data && !costs.loading && !costs.error && (
        <div style={{ marginBottom: 'var(--sp-5)' }}>
          <TileGrid>
            <Tile Icon={Fuel} tone="warning" value={formatFCFA(costs.data.totals.fuel)} label="Carburant" hint="Pleins" />
            <Tile Icon={Receipt} value={formatFCFA(costs.data.totals.expenses)} label="Dépenses saisies" />
            <Tile
              Icon={Wrench}
              tone="info"
              value={formatFCFA(costs.data.totals.workshop)}
              label="Atelier"
              hint="Interventions clôturées"
            />
            <Tile Icon={Wallet} tone="success" value={formatFCFA(costs.data.totals.total)} label="Coût d’exploitation" hint={period.label} />
          </TileGrid>
        </div>
      )}

      {error ? (
        <div className="notice is-danger" role="alert">
          <span>
            Rapport indisponible : {error}{' '}
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                costs.reload()
                fleet.reload()
              }}
            >
              Réessayer
            </button>
          </span>
        </div>
      ) : (
        <Panel
          flush
          title={title}
          footer={
            ready ? (
              <span>
                {table.rows.length} ligne{table.rows.length > 1 ? 's' : ''} · {dated ? period.label : 'à la date du jour'}
              </span>
            ) : undefined
          }
        >
          {loading || !table ? (
            <Blank Icon={FileText} title="Calcul du rapport…" text="Les chiffres arrivent du serveur." />
          ) : table.rows.length === 0 ? (
            <Blank
              Icon={FileText}
              title={`Rien à afficher — ${dated ? period.label : 'parc vide'}`}
              text={dated ? 'Choisissez une période plus large.' : 'Aucun engin dans le parc.'}
            />
          ) : (
            <ListTable
              columns={table.columns.map((c, i) => ({ key: String(i), label: c.label, numeric: numericColumn(c) }))}
            >
              {[...table.rows, ...(table.footer ? [table.footer] : [])].map((r, i) => {
                const isTotal = Boolean(table.footer) && i === table.rows.length
                return (
                  <Row key={i}>
                    {r.map((v, j) => {
                      const col = table.columns[j]
                      const shown = displayCell(v, col.kind)
                      return (
                        <Cell key={j} label={col.label} numeric={numericColumn(col)} primary={j === 0 || isTotal}>
                          {isTotal && shown === '—' ? '' : shown}
                        </Cell>
                      )
                    })}
                  </Row>
                )
              })}
            </ListTable>
          )}
        </Panel>
      )}
    </div>
  )
}
