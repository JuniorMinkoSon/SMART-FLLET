import { ReactNode } from 'react'
import { Search, Inbox } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/* =============================================================================
   Briques d'interface partagées.

   Chaque écran de gestion se compose des mêmes trois éléments : un PageHead,
   un Toolbar, un Panel. Une page qui a besoin d'autre chose est le signe qu'il
   manque une brique ici — pas qu'il faut du CSS local.
   ============================================================================= */

/* -------------------------------------------------------------------------- */
/*  En-tête de page                                                           */
/* -------------------------------------------------------------------------- */

export function PageHead({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="page-head">
      <div className="page-head-text">
        <h1>{title}</h1>
        {subtitle && <div className="page-head-sub">{subtitle}</div>}
      </div>
      {actions && <div className="page-head-actions">{actions}</div>}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Barre d'outils                                                            */
/* -------------------------------------------------------------------------- */

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="toolbar">{children}</div>
}

export function ToolbarSpacer() {
  return <div className="toolbar-spacer" />
}

export function SearchField({
  value,
  onChange,
  placeholder = 'Rechercher…',
  label,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  /** Nommé pour les lecteurs d'écran : « Rechercher » seul ne dit pas quoi. */
  label: string
}) {
  return (
    <div className="search-field">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
    </div>
  )
}

export interface ChipOption<T extends string> {
  value: T
  label: string
  count?: number
}

/**
 * Filtre à choix unique. La valeur vide est l'option « tout », toujours en tête.
 * Au-delà de six options la lecture se dégrade : utiliser SelectField.
 */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: ChipOption<T>[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={`chip ${opt.value === value ? 'is-active' : ''}`}
          aria-pressed={opt.value === value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
          {opt.count !== undefined && <span className="chip-count">{opt.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function SelectField({
  value,
  onChange,
  label,
  children,
}: {
  value: string
  onChange: (v: string) => void
  label: string
  children: ReactNode
}) {
  return (
    <select
      className="select-field"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
    >
      {children}
    </select>
  )
}

/* -------------------------------------------------------------------------- */
/*  Panneau                                                                   */
/* -------------------------------------------------------------------------- */

export function Panel({
  title,
  action,
  footer,
  flush,
  children,
}: {
  title?: string
  action?: ReactNode
  footer?: ReactNode
  /** Sans rembourrage : pour un tableau qui doit toucher les bords. */
  flush?: boolean
  children: ReactNode
}) {
  return (
    <div className="panel">
      {(title || action) && (
        <div className="panel-head">
          {title && <div className="panel-title">{title}</div>}
          {action}
        </div>
      )}
      {flush ? children : <div className="panel-body">{children}</div>}
      {footer && <div className="panel-foot">{footer}</div>}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Tuiles de mesure                                                          */
/* -------------------------------------------------------------------------- */

type TileTone = 'accent' | 'info' | 'success' | 'warning' | 'danger'

export function TileGrid({ children }: { children: ReactNode }) {
  return <div className="tile-grid">{children}</div>
}

export function Tile({
  value,
  label,
  hint,
  Icon,
  tone = 'accent',
}: {
  value: ReactNode
  label: string
  hint?: string
  Icon?: LucideIcon
  tone?: TileTone
}) {
  return (
    <div className="tile">
      {Icon && (
        <div className={`tile-icon is-${tone}`} aria-hidden="true">
          <Icon size={20} />
        </div>
      )}
      <div className="tile-body">
        <div className="tile-value">{value}</div>
        <div className="tile-label">{label}</div>
        {hint && <div className="tile-hint">{hint}</div>}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Liste responsive                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Tableau sur grand écran, cartes sous 900px — la bascule est purement CSS.
 * Chaque Cell doit porter son `label` : c'est lui qui redevient visible en
 * vue carte, où l'en-tête de colonne a disparu.
 */
export function ListTable({
  columns,
  children,
}: {
  columns: { key: string; label: string; numeric?: boolean }[]
  children: ReactNode
}) {
  // Le panneau masque ce qui dépasse : sans ce conteneur, les dernières
  // colonnes d'un tableau large étaient coupées, sans moyen de les voir.
  return (
    <div className="list-table-scroll">
      <table className="list-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.numeric ? 'cell-num' : undefined} scope="col">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Row({
  onClick,
  children,
}: {
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <tr className={onClick ? 'is-clickable' : undefined} onClick={onClick}>
      {children}
    </tr>
  )
}

export function Cell({
  label,
  numeric,
  primary,
  children,
}: {
  /** Libellé de la colonne, réaffiché en vue carte. */
  label: string
  numeric?: boolean
  primary?: boolean
  children: ReactNode
}) {
  const cls = [numeric ? 'cell-num' : '', primary ? 'cell-primary' : '']
    .filter(Boolean)
    .join(' ')
  return (
    <td data-label={label} className={cls || undefined}>
      {children}
    </td>
  )
}

/** Cellule d'identité : initiale, titre, précision secondaire. */
export function Identity({
  title,
  meta,
  initial,
}: {
  title: string
  meta?: string
  initial?: string
}) {
  return (
    <div className="cell-identity">
      {initial && <div className="avatar-sm" aria-hidden="true">{initial}</div>}
      <div className="cell-identity-text">
        <div className="cell-identity-title">{title}</div>
        {meta && <div className="cell-identity-meta">{meta}</div>}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Statut                                                                    */
/* -------------------------------------------------------------------------- */

export type PillTone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger'

export function Pill({ tone = 'neutral', children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={`pill ${tone === 'neutral' ? '' : `is-${tone}`}`}>{children}</span>
}

/* -------------------------------------------------------------------------- */
/*  État vide                                                                 */
/* -------------------------------------------------------------------------- */

export function Blank({
  title,
  text,
  action,
  Icon = Inbox,
}: {
  title: string
  text?: string
  action?: ReactNode
  Icon?: LucideIcon
}) {
  return (
    <div className="blank">
      <div className="blank-icon" aria-hidden="true">
        <Icon size={26} />
      </div>
      <div className="blank-title">{title}</div>
      {text && <div className="blank-text">{text}</div>}
      {action && <div style={{ marginTop: 'var(--sp-2)' }}>{action}</div>}
    </div>
  )
}
