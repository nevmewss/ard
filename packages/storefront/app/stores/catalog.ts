import type { CatalogResponse } from '@limans/contracts/catalog'

export const useCatalogStore = defineStore('catalog', () => {
  const stock = useStockStore()
  const catalog = ref<CatalogResponse | null>(null)
  const shownProducts = computed(() =>
    (catalog.value?.products ?? []).filter(product => !stock.hiddenSet.has(product.sku))
  )

  return { catalog, shownProducts }
})
