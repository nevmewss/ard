import type { Address, PixelKey, Range, SettingKey } from '@limans/domain/site-settings'

export function useSettings() {
  const store = useSettingsStore()

  function range(key: SettingKey): [number, number] | null {
    const value = store.settings?.[key] as Range | undefined
    return value ? [value.min, value.max] : null
  }

  function number(key: SettingKey): number | null {
    const value = store.settings?.[key]
    return typeof value === 'number' ? value : null
  }

  function text(key: SettingKey): string {
    const value = store.settings?.[key]
    return typeof value === 'string' ? value : ''
  }

  function addresses(): Address[] {
    const value = store.settings?.['contacts.addresses']
    return Array.isArray(value) ? (value as Address[]) : []
  }

  function list(key: SettingKey): string[] {
    const value = store.settings?.[key]
    return Array.isArray(value) ? (value as string[]) : []
  }

  function pixelIds(key: PixelKey): string[] {
    const value = store.settings?.[key]
    return Array.isArray(value) ? (value as string[]) : []
  }

  return { range, number, text, list, addresses, pixelIds }
}
