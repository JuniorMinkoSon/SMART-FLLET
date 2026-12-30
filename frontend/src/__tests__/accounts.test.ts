import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountRow, accountActions, passwordError, validatePasswordChange } from '@/utils/accounts'
import { consumeSessionExpired, useApiStore } from '@/store/apiStore'
import { useAuthStore } from '@/store/authStore'

const row = (id: string, role: string, enabled = true): AccountRow => ({
  id,
  name: id,
  email: `${id}@exemple.ci`,
  role,
  enabled,
})

describe('Mots de passe', () => {
  it('exige 8 caractères et refuse plus de 72 octets', () => {
    expect(passwordError('court')).toMatch(/8 caractères/)
    expect(passwordError('assez-long')).toBeNull()
    expect(passwordError('a'.repeat(72))).toBeNull()
    expect(passwordError('a'.repeat(73))).toMatch(/trop long/)
    // 40 « é » = 80 octets : refusé bien qu'il n'ait que 40 caractères.
    expect(passwordError('é'.repeat(40))).toMatch(/trop long/)
  })

  it('contrôle le changement de son mot de passe avant envoi', () => {
    const ok = { current: 'ancien-mdp', next: 'nouveau-mdp', confirm: 'nouveau-mdp' }
    expect(validatePasswordChange(ok)).toBeNull()
    expect(validatePasswordChange({ ...ok, current: '' })).toMatch(/actuel/)
    expect(validatePasswordChange({ ...ok, next: 'court', confirm: 'court' })).toMatch(/8 caractères/)
    expect(validatePasswordChange({ ...ok, next: 'ancien-mdp', confirm: 'ancien-mdp' })).toMatch(/différent/)
    expect(validatePasswordChange({ ...ok, confirm: 'autre-mdp' })).toMatch(/diffèrent/)
  })
})

describe('Actions sur les comptes', () => {
  it('ne propose rien sur son propre compte', () => {
    const rows = [row('moi', 'ADMIN'), row('autre', 'ADMIN')]
    expect(accountActions(rows[0], 'moi', rows)).toEqual({
      canReset: false,
      canToggle: false,
      canDelete: false,
      reason: 'Votre compte',
    })
  })

  it('protège le dernier administrateur actif', () => {
    const rows = [row('moi', 'GESTIONNAIRE'), row('admin', 'ADMIN'), row('ancien', 'ADMIN', false)]
    const a = accountActions(rows[1], 'moi', rows)
    expect(a.canToggle).toBe(false)
    expect(a.canDelete).toBe(false)
    expect(a.canReset).toBe(true)
    expect(a.reason).toMatch(/Dernier administrateur/)
    // L'administrateur désactivé, lui, peut être réactivé ou supprimé.
    expect(accountActions(rows[2], 'moi', rows).canToggle).toBe(true)
  })

  it('laisse tout faire sur les autres comptes', () => {
    const rows = [row('moi', 'ADMIN'), row('admin2', 'ADMIN'), row('dg', 'DG')]
    expect(accountActions(rows[1], 'moi', rows).canDelete).toBe(true)
    expect(accountActions(rows[2], 'moi', rows)).toMatchObject({ canToggle: true, reason: null })
  })
})

describe('Fin de session', () => {
  const user = { id: 'u1', name: 'Awa', email: 'awa@exemple.ci', role: 'gestionnaire' as const }
  const reply = (status: number) =>
    vi.fn().mockResolvedValue(new Response(status === 204 ? null : '{}', { status }))

  beforeEach(() => {
    useAuthStore.getState().setUser(user)
    useApiStore.getState().setToken('jeton')
    consumeSessionExpired()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('ramène à la connexion quand le serveur refuse la session', async () => {
    vi.stubGlobal('fetch', reply(401))
    await expect(useApiStore.getState().fetch('/vehicles')).rejects.toThrow()
    expect(useAuthStore.getState().user).toBeNull()
    expect(useApiStore.getState().token).toBeNull()
    expect(consumeSessionExpired()).toBe(true)
    // La marque ne sert qu'une fois.
    expect(consumeSessionExpired()).toBe(false)
  })

  it('des requêtes parallèles refusées ne laissent qu’une marque, lue une fois', async () => {
    vi.stubGlobal('fetch', reply(401))
    const api = useApiStore.getState()
    await Promise.allSettled([api.fetch('/vehicles'), api.fetch('/missions'), api.fetch('/alerts')])
    expect(consumeSessionExpired()).toBe(true)
    // Un 401 tardif d'une requête partie avant la fin de session.
    useApiStore.getState().expire()
    expect(consumeSessionExpired()).toBe(false)
  })

  it('une déconnexion voulue efface une marque restée en place', () => {
    vi.stubGlobal('fetch', reply(204))
    sessionStorage.setItem('sf-session-expired', '1')
    useApiStore.getState().signOut()
    expect(consumeSessionExpired()).toBe(false)
  })

  it("ne parle pas de session expirée après un mot de passe erroné", async () => {
    useApiStore.getState().setToken(null)
    useAuthStore.getState().setUser(null)
    vi.stubGlobal('fetch', reply(401))
    await expect(useApiStore.getState().fetch('/auth/login', { method: 'POST' })).rejects.toThrow()
    expect(consumeSessionExpired()).toBe(false)
  })

  it('ferme la session sur le serveur à la déconnexion', () => {
    const fetchMock = reply(204)
    vi.stubGlobal('fetch', fetchMock)
    useApiStore.getState().signOut()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/auth\/logout$/),
      expect.objectContaining({ method: 'POST', headers: { Authorization: 'Bearer jeton' } }),
    )
    expect(useAuthStore.getState().user).toBeNull()
    expect(useApiStore.getState().token).toBeNull()
    expect(consumeSessionExpired()).toBe(false)
  })
})
