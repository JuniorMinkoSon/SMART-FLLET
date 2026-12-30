import { printableHtml } from '@/utils/reports'
import type { ReportTable } from '@/utils/reports'

/** Ouvre la page imprimable (« Enregistrer en PDF » du navigateur). */
export function openPrintable(title: string, subtitle: string, table: ReportTable) {
  const win = window.open('', '_blank')
  if (!win) return
  win.document.write(
    printableHtml({ title, subtitle, table, logoUrl: `${window.location.origin}/logo-smartfleet.png` }),
  )
  win.document.close()
}
