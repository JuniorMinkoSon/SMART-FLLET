/*
 * Documents administratifs des engins : libellés et contrôles de saisie. Le
 * serveur calcule la situation (valide, expiré…) et refait tous les contrôles.
 */

export type DocumentType = 'CARTE_GRISE' | 'ASSURANCE' | 'VISITE_TECHNIQUE' | 'AUTRE'
export type DocumentStatus = 'VALIDE' | 'EXPIRE_BIENTOT' | 'EXPIRE' | 'REMPLACE'

export interface VehicleDocument {
  id: string
  type: DocumentType
  title: string
  reference?: string | null
  issuer?: string | null
  issueDate?: string | null
  expiryDate?: string | null
  status: DocumentStatus
  fileName?: string | null
  fileSize?: number | null
}

export interface DocumentInput {
  type: DocumentType | ''
  label: string
  reference: string
  issuer: string
  issueDate: string
  expiryDate: string
  file: File | null
}

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  CARTE_GRISE: 'Carte grise',
  ASSURANCE: 'Assurance',
  VISITE_TECHNIQUE: 'Visite technique',
  AUTRE: 'Autre',
}

export const MAX_FILE_BYTES = 5 * 1024 * 1024

export function expiryRequired(type: DocumentInput['type']): boolean {
  return type === 'ASSURANCE' || type === 'VISITE_TECHNIQUE'
}

/** Premier défaut de la saisie, ou null. */
export function validateDocument(d: DocumentInput): string | null {
  if (!d.type) return 'Choisissez le type de document.'
  if (d.type === 'AUTRE' && !d.label.trim()) return "Précisez de quel document il s'agit."
  if (expiryRequired(d.type) && !d.expiryDate) return "La date d'échéance est obligatoire : elle déclenche l'alerte."
  if (d.issueDate && d.expiryDate && d.expiryDate < d.issueDate) return "L'échéance précède la date d'émission."
  if (d.file && d.file.size > MAX_FILE_BYTES) return 'Le fichier dépasse 5 Mo.'
  return null
}

/** Champs vides omis : le serveur lirait une date vide comme une erreur. */
export function toFormData(vehicleId: string, d: DocumentInput): FormData {
  const form = new FormData()
  form.set('vehicleId', vehicleId)
  for (const key of ['type', 'label', 'reference', 'issuer', 'issueDate', 'expiryDate'] as const) {
    if (d[key].trim()) form.set(key, d[key].trim())
  }
  if (d.file) form.set('file', d.file)
  return form
}

export function formatFileSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} Ko`
    : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
}
