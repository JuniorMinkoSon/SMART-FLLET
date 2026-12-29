import { ReactNode } from 'react'
import { X, AlertTriangle } from 'lucide-react'
import { Blank, Pill, Tile } from './system'
import type { PillTone } from './system'
import {
  VehicleStatus,
  MissionStatus,
  VEHICLE_STATUS_LABELS,
  MISSION_STATUS_LABELS,
  Driver,
} from '@/types'

/* -------------------------------------------------------------------------- */
/*  Badges de statut — une seule implémentation pour véhicules / missions /   */
/*  conducteurs. Toujours tolérante à une valeur inconnue.                    */
/* -------------------------------------------------------------------------- */

/**
 * Un statut se lit par sa couleur avant son texte. Le code de couleur est donc
 * sémantique et partagé par les trois familles : vert = rien à faire,
 * orange = en cours, jaune = demande une action, rouge = bloque, gris = inactif.
 * Un statut inconnu retombe sur le gris plutôt que de disparaître.
 */
const VEHICLE_TONES: Record<VehicleStatus, PillTone> = {
  disponible: 'success',
  reserve: 'info',
  en_mission: 'accent',
  controle: 'warning',
  maintenance: 'danger',
  hors_service: 'neutral',
}

const MISSION_TONES: Record<MissionStatus, PillTone> = {
  affectee: 'info',
  en_cours: 'accent',
  controle: 'warning',
  cloturee: 'success',
  annulee: 'neutral',
}

export function StatusBadge({ status }: { status: VehicleStatus | string }) {
  const label = VEHICLE_STATUS_LABELS[status as VehicleStatus] ?? String(status)
  return <Pill tone={VEHICLE_TONES[status as VehicleStatus] ?? 'neutral'}>{label}</Pill>
}

export function MissionBadge({ status }: { status: MissionStatus | string }) {
  const label = MISSION_STATUS_LABELS[status as MissionStatus] ?? String(status)
  return <Pill tone={MISSION_TONES[status as MissionStatus] ?? 'neutral'}>{label}</Pill>
}

const DRIVER_STATUS_LABELS: Record<Driver['status'], string> = {
  disponible: 'Disponible',
  reserve: 'Réservé',
  en_mission: 'En mission',
  indisponible: 'Indisponible',
}

const DRIVER_TONES: Record<Driver['status'], PillTone> = {
  disponible: 'success',
  reserve: 'info',
  en_mission: 'accent',
  indisponible: 'neutral',
}

export function DriverBadge({ status }: { status: Driver['status'] | string }) {
  const label = DRIVER_STATUS_LABELS[status as Driver['status']] ?? String(status)
  return <Pill tone={DRIVER_TONES[status as Driver['status']] ?? 'neutral'}>{label}</Pill>
}

/* -------------------------------------------------------------------------- */
/*  KPI                                                                       */
/* -------------------------------------------------------------------------- */

export function KPICard({
  value,
  label,
  hint,
}: {
  value: ReactNode
  label: string
  hint?: string
}) {
  return <Tile value={value} label={label} hint={hint} />
}

/* -------------------------------------------------------------------------- */
/*  Drawer / Modal                                                            */
/* -------------------------------------------------------------------------- */

interface DrawerProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export function Drawer({ open, title, onClose, children, footer }: DrawerProps) {
  if (!open) return null
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-header">
          <div className="drawer-title">{title}</div>
          <button className="close-btn" onClick={onClose} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-footer">{footer}</div>}
      </div>
    </>
  )
}

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export function Modal({ open, title, onClose, children, footer }: ModalProps) {
  if (!open) return null
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h3 style={{ marginBottom: 12 }}>{title}</h3>
        {children}
        {footer && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            {footer}
          </div>
        )}
      </div>
    </>
  )
}

/* -------------------------------------------------------------------------- */
/*  États : vide / chargement / erreur                                        */
/* -------------------------------------------------------------------------- */

/** Conservé pour les écrans déjà écrits ; rend le même bloc que Blank. */
export function EmptyState({
  message,
  title,
  action,
}: {
  message: string
  title?: string
  action?: ReactNode
}) {
  return <Blank title={title ?? 'Aucun résultat'} text={message} action={action} />
}

export function Loader({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="state-block" role="status" aria-live="polite">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  )
}

export function ErrorState({
  message = "Une erreur est survenue lors du chargement.",
  onRetry,
}: {
  message?: string
  onRetry?: () => void
}) {
  return (
    <div className="state-block error" role="alert">
      <AlertTriangle size={28} />
      <span>{message}</span>
      {onRetry && (
        <button className="btn btn-secondary btn-sm" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Ré-export : les écrans importent tout depuis '@/components/ui'.           */
/* -------------------------------------------------------------------------- */

export { PageHead, Toolbar, ToolbarSpacer, SearchField, Chips, SelectField, Panel, TileGrid, Tile, ListTable, Row, Cell, Identity, Pill, Blank } from './system'
export type { ChipOption, PillTone } from './system'
