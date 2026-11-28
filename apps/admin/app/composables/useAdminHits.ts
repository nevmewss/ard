import type { AdminHitsOrder, AdminHitsRequest, AdminHitsResponse } from '@limans/contracts/admin-hits'

export function useAdminHits() {
  const api = useAdminApi()

  async function load(): Promise<AdminHitsOrder | null> {
    const response = await api<AdminHitsResponse>('/hits')
    return 'hits' in response ? response.hits : null
  }

  async function save(request: AdminHitsRequest): Promise<AdminHitsOrder | null> {
    try {
      const response = await api<AdminHitsResponse>('/hits', { method: 'PUT', body: request })
      return 'hits' in response ? response.hits : null
    } catch {
      return null
    }
  }

  return { load, save }
}
