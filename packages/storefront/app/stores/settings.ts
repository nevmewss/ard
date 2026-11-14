import type { CatalogResponse } from '@limans/contracts/catalog'

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<CatalogResponse['settings'] | null>(null)

  return { settings }
})
