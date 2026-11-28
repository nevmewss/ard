import type { StockResponse } from '@limans/contracts/stock'

const POLL_MS = 10_000

function sameSkus(a: string[], b: string[]): boolean {
  const set = new Set(a)
  return a.length === b.length && b.every(sku => set.has(sku))
}

function sameCaps(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(sku => a[sku] === b[sku])
}

export function startStockPolling() {
  const stock = useStockStore()

  async function poll() {
    const view = await $fetch<StockResponse>('/api/stock', { headers: visitHeaders() }).catch(() => null)
    if (!view) {
      return
    }
    if (!sameSkus(stock.hidden, view.hidden)) {
      stock.hidden = view.hidden
    }
    if (!sameCaps(stock.caps, view.caps)) {
      stock.caps = view.caps
    }
  }

  function pollIfVisible() {
    if (document.visibilityState === 'visible') {
      poll()
    }
  }

  startVisitActivity()
  poll()
  setInterval(pollIfVisible, POLL_MS)
  document.addEventListener('visibilitychange', pollIfVisible)
}
