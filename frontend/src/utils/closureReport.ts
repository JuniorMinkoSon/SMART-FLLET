import type { CounterReading, Driver, Mission, Vehicle } from '@/types'
import type { MissionCost } from '@/utils/expenses'
import type { ReportCell, ReportTable } from '@/utils/reports'
import { CHECK_ITEMS, RESULT_LABELS } from '@/utils/checklist'
import { formatAmount, formatDateTime, formatNumber, formatPeriod } from '@/utils/format'

/**
 * Rapport de clôture d'une mission (CDC §5.3.1) : relevés de départ et de
 * retour, écarts, état de l'engin et coût réel. Null tant que l'engin n'est
 * pas rentré : il n'y a rien à clôturer.
 */
export function closureReport(input: {
  mission: Mission
  vehicle?: Vehicle
  driver?: Driver
  cost: MissionCost
  consumption: string | null
}): { title: string; subtitle: string; table: ReportTable } | null {
  const { mission, vehicle, driver, cost, consumption } = input
  const { departure: dep, arrival: arr } = mission
  if (!dep || !arr) return null

  const check = (r: CounterReading, key: (typeof CHECK_ITEMS)[number]['key']) =>
    r.checklist ? (r.checklist[key] ? 'Bon' : 'Défaut') : 'Non renseigné'
  const rows: ReportCell[][] = [
    ['Date', formatDateTime(dep.time), formatDateTime(arr.time), ''],
    ['Kilométrage', `${formatNumber(dep.km)} km`, `${formatNumber(arr.km)} km`, `${formatNumber(arr.km - dep.km)} km`],
    [
      'Heures moteur',
      `${formatNumber(dep.engineHours)} h`,
      `${formatNumber(arr.engineHours)} h`,
      `${formatNumber(arr.engineHours - dep.engineHours)} h`,
    ],
    ['Carburant', `${dep.fuelLevel} %`, `${arr.fuelLevel} %`, `${dep.fuelLevel - arr.fuelLevel} %`],
    ...CHECK_ITEMS.map(({ key, label }) => [label, check(dep, key), check(arr, key), '']),
    ['Verdict', dep.result && RESULT_LABELS[dep.result], arr.result && RESULT_LABELS[arr.result], ''],
    ['Observation', dep.anomaly, arr.anomaly, ''],
    ['Coût : carburant', '', '', formatAmount(cost.fuel)],
    ['Coût : autres dépenses', '', '', formatAmount(cost.expenses)],
    ['Budget prévu', '', '', mission.budget > 0 ? formatAmount(mission.budget) : 'Non fixé'],
  ]
  if (consumption) rows.push(['Consommation', '', '', consumption])

  const text = (label: string) => ({ label, kind: 'text' as const })
  return {
    title: `Rapport de clôture — mission ${mission.code}`,
    subtitle: [
      mission.site,
      mission.client,
      vehicle && `${vehicle.code} (${vehicle.type})`,
      driver && `Opérateur : ${driver.name}`,
      formatPeriod(mission.startDate, mission.endDate),
      mission.status === 'cloturee' ? 'Clôturée' : 'À valider',
    ].filter(Boolean).join(' · '),
    table: {
      columns: [text('Rubrique'), text('Départ'), text('Retour'), text('Écart / montant')],
      rows,
      footer: ['Coût réel', '', '', formatAmount(cost.total) + (cost.ratio !== undefined ? ` (${cost.ratio} % du budget)` : '')],
    },
  }
}
