export type StockView = { hidden: string[]; caps: Record<string, number> }
export type CartItem = { sku: string; quantity: number }
export type StockState =
  { state: 'inStock'; quantity: number | null } | { state: 'disabled'; quantity: number | null } | { state: 'out' }

type StockRecord = { inStock: boolean; quantity: number | null }

function parseQuantity(value: unknown): number | null {
  if (typeof value === 'string' && value.trim() === '') {
    return null
  }
  if (typeof value !== 'number' && typeof value !== 'string') {
    return null
  }
  const quantity = Number(value)
  return Number.isFinite(quantity) ? quantity : null
}

function recordsBySku(payload: unknown): Map<string, StockRecord[]> | null {
  if (typeof payload !== 'object' || payload === null) {
    return null
  }
  const entries = (payload as { products?: unknown }).products
  if (!Array.isArray(entries)) {
    return null
  }

  const records = new Map<string, StockRecord[]>()
  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null) {
      continue
    }
    const { model, quantity, available } = entry as { model?: unknown; quantity?: unknown; available?: unknown }
    if (model === undefined || model === null) {
      continue
    }
    const sku = String(model).trim()
    if (!sku) {
      continue
    }
    const parsed = parseQuantity(quantity)
    const inStock = available !== false && !(parsed !== null && parsed <= 0)
    records.set(sku, [...(records.get(sku) ?? []), { inStock, quantity: parsed }])
  }

  return records.size > 0 ? records : null
}

function largestQuantity(records: StockRecord[]): number | null {
  const quantities = records.flatMap(record => (record.quantity === null ? [] : [record.quantity]))
  return quantities.length > 0 ? Math.max(...quantities) : null
}

export function skuInFeed(payload: unknown, sku: string): boolean | null {
  const records = recordsBySku(payload)
  return records ? records.has(sku.trim()) : null
}

export function stockView(skus: string[], payload: unknown): StockView | null {
  const records = recordsBySku(payload)
  if (!records) {
    return null
  }

  const hidden: string[] = []
  const caps: Record<string, number> = {}

  for (const sku of skus) {
    const skuRecords = records.get(sku)
    if (!skuRecords) {
      continue
    }
    const available = skuRecords.filter(record => record.inStock)
    if (available.length === 0) {
      hidden.push(sku)
      continue
    }
    const cap = largestQuantity(available)
    if (cap !== null) {
      caps[sku] = cap
    }
  }

  return { hidden, caps }
}

export function stockStates(payload: unknown): Record<string, StockState> | null {
  const records = recordsBySku(payload)
  if (!records) {
    return null
  }

  const states: Record<string, StockState> = {}
  for (const [sku, skuRecords] of records) {
    const available = skuRecords.filter(record => record.inStock)
    if (available.length > 0) {
      states[sku] = { state: 'inStock', quantity: largestQuantity(available) }
      continue
    }
    const quantity = largestQuantity(skuRecords)
    states[sku] = quantity !== null && quantity <= 0 ? { state: 'out' } : { state: 'disabled', quantity }
  }

  return states
}

export function cartAgainstStock(
  items: CartItem[],
  view: StockView | null
): { items: CartItem[]; short: Record<string, number>; gone: string[] } {
  if (!view) {
    return { items: items.map(item => ({ ...item })), short: {}, gone: [] }
  }

  const hidden = new Set(view.hidden)
  const kept: CartItem[] = []
  const short: Record<string, number> = {}
  const gone: string[] = []

  for (const item of items) {
    if (hidden.has(item.sku)) {
      gone.push(item.sku)
      continue
    }
    const cap = view.caps[item.sku]
    if (cap !== undefined && item.quantity > cap) {
      kept.push({ sku: item.sku, quantity: cap })
      short[item.sku] = cap
    } else {
      kept.push({ ...item })
    }
  }

  return { items: kept, short, gone }
}

export const STATIC_STOCK_MIN = 20
export const STATIC_STOCK_MAX = 100

// a stock of its own for a product not tied to OpenCart: the same number for the same SKU every time (ST-15)
export function staticStock(sku: string): number {
  let hash = 2166136261
  for (const char of sku) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619) >>> 0
  }
  return STATIC_STOCK_MIN + (hash % (STATIC_STOCK_MAX - STATIC_STOCK_MIN + 1))
}
