import type { AdminSite } from '@limans/contracts/admin-journal'

export const useSitesStore = defineStore('sites', () => {
  const sites = ref<AdminSite[]>([])
  const selected = ref<string[]>([])
  const loaded = ref(false)

  return { sites, selected, loaded }
})
