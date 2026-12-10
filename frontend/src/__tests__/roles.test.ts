import { describe, it, expect } from 'vitest'
import type { UserRole } from '@/types'
import { canManage, homeFor, roleLabel, validateNewAccount, ROLE_LABELS } from '@/utils/roles'
import { permissionService } from '@/services/PermissionService'

const ROLES: UserRole[] = ['admin', 'gestionnaire', 'conducteur', 'dg']

describe('Quatre profils', () => {
  it('affiche le vocabulaire de la fiche de mission', () => {
    expect(ROLE_LABELS.gestionnaire).toBe('Chef de projet')
    expect(ROLE_LABELS.conducteur).toBe('Opérateur')
    expect(roleLabel('DG')).toBe('Direction générale')
    expect(roleLabel('GESTIONNAIRE')).toBe('Chef de projet')
    expect(roleLabel('INCONNU')).toBe('INCONNU')
    expect(roleLabel(undefined)).toBe('')
  })

  it("seuls l'administrateur et le chef de projet agissent sur la flotte", () => {
    expect(ROLES.filter(canManage)).toEqual(['admin', 'gestionnaire'])
    expect(canManage(undefined)).toBe(false)
  })

  it("l'opérateur arrive sur son écran terrain, les autres sur le tableau de bord", () => {
    expect(homeFor('conducteur')).toBe('/conducteur')
    expect(homeFor('dg')).toBe('/dashboard')
    expect(homeFor('gestionnaire')).toBe('/dashboard')
  })

  it("la direction générale n'a aucune permission d'écriture", () => {
    const dg = permissionService.getPermissionsForRole('dg')
    expect(dg.length).toBeGreaterThan(0)
    for (const p of dg) expect(p).toMatch(/\.view|^dashboard\.|^analytics\./)
    expect(permissionService.hasPermission('dg', 'mission.create')).toBe(false)
    expect(permissionService.hasPermission('dg', 'mission.validate')).toBe(false)
    expect(permissionService.hasPermission('dg', 'vehicle.create')).toBe(false)
  })
})

describe('Nouveau compte', () => {
  const ok = { name: 'Awa Konan', email: 'awa@genie-select.ci', password: 'provisoire', role: 'dg' as const }

  it('accepte un compte complet', () => {
    expect(validateNewAccount(ok)).toBeNull()
  })

  it('refuse un champ manquant ou invalide', () => {
    expect(validateNewAccount({ ...ok, name: ' ' })).toMatch(/nom/)
    expect(validateNewAccount({ ...ok, email: 'awa@' })).toMatch(/email/)
    expect(validateNewAccount({ ...ok, password: 'court' })).toMatch(/8 caractères/)
    expect(validateNewAccount({ ...ok, role: '' })).toMatch(/rôle/)
  })

  it("renvoie la création d'un opérateur vers l'écran Opérateurs", () => {
    expect(validateNewAccount({ ...ok, role: 'conducteur' })).toMatch(/écran Opérateurs/)
  })
})
