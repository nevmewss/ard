import type { StockState } from '@limans/domain/stock'

export type AdminStockResponse =
  { at: string | null; states: Record<string, StockState> | null } | { error: 'unauthorized' }
