import type { OrderRequest } from '@limans/domain/order'

export const useAttributionStore = defineStore('attribution', () => {
  const marks = ref<OrderRequest['attribution']>({})

  // the cookie and the page memory keep the entry marks as they came, the app replaces only what is sent
  function forSend(): OrderRequest['attribution'] {
    return isAppMode() ? { ...marks.value, utm_source: 'pwa' } : marks.value
  }

  return { marks, forSend }
})
