import type { AdminSettingChange, AdminSettingEntry, AdminSettingsResponse } from '@limans/contracts/admin-settings'

export type SettingsSaved = { settings: AdminSettingEntry[] } | 'invalid' | 'failed'

export function useAdminSettings() {
  const api = useAdminApi()
  const sitesStore = useSitesStore()

  async function load(): Promise<AdminSettingEntry[]> {
    const response = await api<AdminSettingsResponse>('/settings')
    // only a buyer gets the site list here, the sites route is closed to him
    if ('sites' in response && response.sites) {
      sitesStore.sites = response.sites
      sitesStore.selected = response.sites.map(site => site.slug)
      sitesStore.loaded = true
    }
    return 'settings' in response ? response.settings : []
  }

  async function save(changes: AdminSettingChange[]): Promise<SettingsSaved> {
    try {
      const response = await api<AdminSettingsResponse>('/settings', { method: 'PUT', body: { changes } })
      return 'settings' in response ? { settings: response.settings } : 'failed'
    } catch (error) {
      return apiErrorBody<{ error?: string }>(error)?.error === 'invalid_settings' ? 'invalid' : 'failed'
    }
  }

  return { load, save }
}
