import { LEAD_KIND_LABELS } from '@limans/domain/admin-export'
import { opencartLabel, telegramLabel } from '@limans/domain/order-labels'
import type { OpencartState, OrderStatus } from '@limans/contracts/admin-orders'

export type ForwardState = {
  label: string
  color: 'success' | 'neutral' | 'warning' | 'error'
  hint: string
}

const orderOpencartStates: Record<OpencartState, ForwardState> = {
  created: { label: opencartLabel('created'), color: 'success', hint: 'Заказ создан в OpenCart' },
  test: { label: opencartLabel('test'), color: 'neutral', hint: 'Пробный заказ, в OpenCart не отправлялся' },
  unknown: {
    label: opencartLabel('unknown'),
    color: 'warning',
    hint: 'Шлюз не сказал, создан ли заказ. Проверьте его в OpenCart',
  },
  skipped: {
    label: opencartLabel('skipped'),
    color: 'error',
    hint: 'Пересылка в OpenCart была выключена, заказ есть только в Telegram',
  },
  failed: {
    label: opencartLabel('failed'),
    color: 'error',
    hint: 'OpenCart не принял заказ, он есть только в Telegram',
  },
}

const orderNotSent: ForwardState = { label: opencartLabel(null), color: 'error', hint: 'Заказ не дошёл до шлюза' }

export function orderForwardState(opencart: OpencartState | null): ForwardState {
  return opencart ? orderOpencartStates[opencart] : orderNotSent
}

export function leadForwardState(status: OrderStatus): ForwardState {
  return status === 'forwarded'
    ? { label: telegramLabel(status), color: 'success', hint: 'Заявка ушла в Telegram' }
    : { label: telegramLabel(status), color: 'error', hint: 'Заявка не дошла до Telegram' }
}

const SIMILAR_TO = /\(\s*аромат\s+(?:схожий|нагадує)\s*(?:на)?\s*(.+?)\s*\)/u

export function splitLineTitle(title: string): { name: string; similar: string | null } {
  const match = SIMILAR_TO.exec(title)
  return match
    ? { name: title.replace(SIMILAR_TO, '').replace(/\s+/g, ' ').trim(), similar: match[1]! }
    : { name: title, similar: null }
}

export const leadKindLabels = LEAD_KIND_LABELS

export function formatPhone(stored: string): string {
  const match = /^(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(stored)
  return match ? `+38 (${match[1]}) ${match[2]}-${match[3]}-${match[4]}` : stored
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
