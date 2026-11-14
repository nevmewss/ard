import type { AdminStockResponse } from '@limans/contracts/admin-stock'

export type AdminStock = Extract<AdminStockResponse, { states: unknown }>

export function useAdminStock() {
  const api = useAdminApi()

  async function load(): Promise<AdminStock | null> {
    try {
      const response = await api<AdminStockResponse>('/stock')
      return 'states' in response ? response : null
    } catch {
      return null
    }
  }

  return { load }
}
