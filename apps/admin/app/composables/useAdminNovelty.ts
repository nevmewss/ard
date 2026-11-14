import type { NoveltyResponse, NoveltySite } from '@limans/contracts/admin-novelty'

export function useAdminNovelty() {
  const api = useAdminApi()

  async function load(): Promise<NoveltySite[]> {
    const response = await api<NoveltyResponse>('/novelty')
    return 'sites' in response ? response.sites : []
  }

  async function save(site: string, skus: string[]): Promise<NoveltySite | null> {
    try {
      const response = await api<NoveltyResponse>('/novelty', { method: 'PUT', body: { site, skus } })
      return 'sites' in response ? (response.sites.find(entry => entry.site === site) ?? null) : null
    } catch {
      return null
    }
  }

  return { load, save }
}
