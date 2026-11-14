import type { AdminAccountView } from '@limans/contracts/admin-auth'

export const useSessionStore = defineStore('session', () => {
  const account = ref<AdminAccountView | null>(null)
  const checked = ref(false)

  return { account, checked }
})
