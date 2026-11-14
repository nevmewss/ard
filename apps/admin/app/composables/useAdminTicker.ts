import type { AdminTickerResponse, AdminTickerSwitch } from '@limans/contracts/admin-ticker'

export function useAdminTicker() {
  const api = useAdminApi()

  async function load(): Promise<AdminTickerSwitch[]> {
    const response = await api<AdminTickerResponse>('/ticker')
    return 'sites' in response ? response.sites : []
  }

  async function save(site: string, enabled: boolean): Promise<boolean> {
    try {
      const response = await api<AdminTickerResponse>('/ticker', { method: 'PUT', body: { site, enabled } })
      return 'sites' in response
    } catch {
      return false
    }
  }

  return { load, save }
}
