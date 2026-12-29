import { describe, expect, it } from 'vitest'
import { formatFileSize, MAX_FILE_BYTES, toFormData, validateDocument } from '@/utils/documents'
import type { DocumentInput } from '@/utils/documents'

const base: DocumentInput = {
  type: 'ASSURANCE', label: '', reference: ' POL-1 ', issuer: '', issueDate: '', expiryDate: '2027-06-30', file: null,
}

describe('Documents des engins', () => {
  it('exige une échéance pour ce qui expire, un intitulé pour un autre document', () => {
    expect(validateDocument(base)).toBeNull()
    expect(validateDocument({ ...base, type: '' })).toMatch(/type/)
    expect(validateDocument({ ...base, expiryDate: '' })).toMatch(/échéance/)
    expect(validateDocument({ ...base, type: 'CARTE_GRISE', expiryDate: '' })).toBeNull()
    expect(validateDocument({ ...base, type: 'AUTRE', label: ' ' })).toMatch(/Précisez/)
  })

  it('refuse une échéance avant l’émission et un fichier trop lourd', () => {
    expect(validateDocument({ ...base, issueDate: '2027-07-01' })).toMatch(/précède/)
    const file = new File([new Uint8Array(MAX_FILE_BYTES + 1)], 'a.pdf')
    expect(validateDocument({ ...base, file })).toMatch(/5 Mo/)
  })

  it('n’envoie pas les champs vides', () => {
    const form = toFormData('v1', base)
    expect(Object.fromEntries(form.entries())).toEqual({
      vehicleId: 'v1', type: 'ASSURANCE', reference: 'POL-1', expiryDate: '2027-06-30',
    })
  })

  it('affiche une taille lisible', () => {
    expect(formatFileSize(200)).toBe('1 Ko')
    expect(formatFileSize(250_000)).toBe('244 Ko')
    expect(formatFileSize(1_600_000)).toBe('1,5 Mo')
  })
})
