import { STATUS_DONE, STATUS_FAILED, STATUS_REFUNDED, type StatusGroup } from './cabinet.ts'
import type { PwaPlatform } from './pwa.ts'

export type PwaCounts = {
  pressed: number
  inapp: number
  installed: number
  opened: number
  registered: number
  granted: number
  denied: number
  unanswered: number
}

export type PwaDevice = 'iphone' | 'android' | 'computer'

// the storefront sets platform from the user agent, anything that is neither android nor ios counts as a computer
export const PWA_DEVICE_PLATFORM: Record<PwaDevice, PwaPlatform> = {
  iphone: 'ios',
  android: 'android',
  computer: 'other',
}

export const pwaDeviceOf = (platform: PwaPlatform): PwaDevice =>
  platform === 'ios' ? 'iphone' : platform === 'android' ? 'android' : 'computer'

export type PwaShares = { granted: number | null; denied: number | null; unanswered: number | null }

// one decimal, null when nobody registered in the period
export function pwaPercent(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part * 1000) / whole) / 10
}

// the shares are taken of the registered devices, 200 registered, 120 granted, 30 denied, 50 unanswered give 60.0, 15.0, 25.0
export function pwaShares(counts: Pick<PwaCounts, 'registered' | 'granted' | 'denied' | 'unanswered'>): PwaShares {
  return {
    granted: pwaPercent(counts.granted, counts.registered),
    denied: pwaPercent(counts.denied, counts.registered),
    unanswered: pwaPercent(counts.unanswered, counts.registered),
  }
}

export type PwaOrderStatus = Exclude<StatusGroup, 'unknown'>

// the OpenCart status_id of each group, the reverse of statusGroup in cabinet.ts
export const PWA_ORDER_STATUS_IDS: Record<PwaOrderStatus, number> = {
  new: 1,
  processing: 2,
  shipped: 22,
  arrived: 19,
  done: STATUS_DONE,
  failed: STATUS_FAILED,
  refunded: STATUS_REFUNDED,
}

export const PWA_ORDER_STATUS_LABELS: Record<StatusGroup, string> = {
  new: 'Ожидание',
  processing: 'Обработка',
  shipped: 'Отправлен',
  arrived: 'Прибыл',
  done: 'Сделка завершена',
  failed: 'Неудавшийся',
  refunded: 'Полный возврат',
  unknown: 'Другой',
}
