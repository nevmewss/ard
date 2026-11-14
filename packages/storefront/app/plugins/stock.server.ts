import type { StockResponse } from '@limans/contracts/stock'

export default defineNuxtPlugin(async () => {
  const stock = useStockStore()
  const view = await $fetch<StockResponse>('/api/stock').catch(() => null)

  stock.hidden = view?.hidden ?? []
})
