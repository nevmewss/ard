import type { CatalogResponse } from '@limans/contracts/catalog'

let pending: Promise<CatalogResponse> | null = null

export function loadCatalog() {
  const store = useCatalogStore()

  if (store.catalog) {
    return Promise.resolve(store.catalog)
  }

  if (!pending) {
    pending = $fetch<CatalogResponse>('/api/catalog')
      .then(catalog => {
        store.catalog = catalog
        useSettingsStore().settings = catalog.settings
        return catalog
      })
      .finally(() => {
        pending = null
      })
  }

  return pending
}

export function reloadCatalog() {
  const store = useCatalogStore()
  return $fetch<CatalogResponse>('/api/catalog')
    .then(catalog => {
      store.catalog = catalog
      useSettingsStore().settings = catalog.settings
    })
    .catch(() => null)
}

export async function useCatalog<T>(key: string, select: (catalog: CatalogResponse) => T) {
  const store = useCatalogStore()
  const stock = useStockStore()

  const { data, error } = await useAsyncData(key, async () => {
    if (import.meta.client) {
      await loadCatalog()
      return null
    }
    // the server does not fill the store, Pinia would put the whole catalog into the page HTML
    const catalog = await $fetch<CatalogResponse>('/api/catalog')
    return select({ ...catalog, products: catalog.products.filter(product => !stock.hiddenSet.has(product.sku)) })
  })

  if (import.meta.server && error.value) {
    throw createError({ status: 503, statusText: 'Catalog is unavailable', fatal: true })
  }

  return computed(() => (store.catalog ? select({ ...store.catalog, products: store.shownProducts }) : data.value))
}
