import type { SettingKey, SettingProblem, SettingValue } from '@limans/domain/site-settings'
import type { AdminSite } from './admin-journal.ts'

export type AdminSettingEntry = {
  key: SettingKey
  common: SettingValue | null
  sites: Record<string, SettingValue>
}

export type AdminSettingChange = {
  key: string
  site: string | null
  value: SettingValue | null
}

export type AdminSettingsRequest = { changes: AdminSettingChange[] }

export type AdminSettingsResponse =
  | { settings: AdminSettingEntry[]; sites?: AdminSite[] }
  | { error: 'invalid_request' }
  | { error: 'invalid_settings'; problems: { key: SettingKey; site: string | null; problem: SettingProblem }[] }
  | { error: 'unauthorized' }
  | { error: 'owners_only' }
  | { error: 'buyers_pixels_only' }
  | { error: 'not_found' }
