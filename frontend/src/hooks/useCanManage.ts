import { useAuthStore } from '@/store/authStore'
import { canManage } from '@/utils/roles'

/** Vrai si le compte connecté peut agir sur la flotte (pas la direction générale). */
export function useCanManage(): boolean {
  return useAuthStore((s) => canManage(s.user?.role))
}
