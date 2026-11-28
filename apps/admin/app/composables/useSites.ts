import type { AdminSitesResponse } from '@limans/contracts/admin-journal'

export function useSites() {
  const store = useSitesStore()
  const api = useAdminApi()

  async function load() {
    if (store.loaded) {
      return
    }
    const response = await api<AdminSitesResponse>('/sites').catch(() => null)
    if (response && 'sites' in response) {
      store.sites = response.sites
      store.selected = response.sites.map(site => site.slug)
      store.loaded = true
    }
  }

  const narrowed = computed(() => store.selected.length < store.sites.length)

  function siteTitle(slug: string): string {
    if (slug === 'common') {
      return 'Общее'
    }
    return store.sites.find(site => site.slug === slug)?.title ?? slug
  }

  return { load, narrowed, siteTitle }
}
