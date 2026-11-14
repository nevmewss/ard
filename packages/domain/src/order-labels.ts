export type OpencartState = 'created' | 'test' | 'skipped' | 'failed' | 'unknown'

type SendStatus = 'new' | 'forwarded' | 'failed'

const NOT_IN_OPENCART = 'Не в опенкарте'

const OPENCART_LABELS: Record<OpencartState, string> = {
  created: 'В опенкарте',
  test: 'Пробный',
  skipped: NOT_IN_OPENCART,
  failed: NOT_IN_OPENCART,
  unknown: 'Неизвестно',
}

export function shownOpencart(status: SendStatus, opencart: OpencartState | null): OpencartState | null {
  return status === 'forwarded' ? (opencart ?? 'unknown') : null
}

export function opencartLabel(shown: OpencartState | null): string {
  return shown ? OPENCART_LABELS[shown] : NOT_IN_OPENCART
}

export function telegramLabel(status: SendStatus): string {
  return status === 'forwarded' ? 'В Telegram' : 'Не в Telegram'
}
