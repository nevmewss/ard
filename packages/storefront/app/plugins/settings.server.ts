import type { CatalogResponse } from '@limans/contracts/catalog'

export default defineNuxtPlugin(async () => {
  const store = useSettingsStore()
  store.settings = await $fetch<CatalogResponse['settings']>('/api/settings').catch(() => null)
})
