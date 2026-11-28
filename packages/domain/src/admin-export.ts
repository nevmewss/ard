import type { LeadKind } from './lead.ts'
import { phoneDigits } from './phone.ts'

export function exportPhone(stored: string): string {
  return /^\d{10}$/.test(stored) ? `+38${stored}` : stored
}

export type ExportLine = { sku: string; title: string; price: number; quantity: number }

export function orderLinesText(lines: ExportLine[]): string {
  return lines
    .map(line => `${line.sku} - ${line.title} × ${line.quantity} = ${line.price * line.quantity} грн`)
    .join('\n')
}

export function exportFileName(input: { kind: 'orders' | 'leads'; site: string; from?: string; to?: string }): string {
  const period =
    input.from && input.to
      ? `${input.from}_${input.to}`
      : input.from
        ? `from-${input.from}`
        : input.to
          ? `to-${input.to}`
          : 'all'
  return `${input.kind}_${input.site}_${period}.xlsx`
}

export const LEAD_KIND_LABELS: Record<LeadKind, string> = {
  footer: 'Вопрос внизу сайта',
  chat: 'Чат',
  director: 'Сообщение директору',
  replace: 'Замена аромата',
  callback: 'Обратная связь',
  review: 'Отзыв',
  wholesale: 'Заявка оптовика',
  aroma: 'Получить аромат',
  testers: 'Тестовые ароматы',
  payment: 'Сообщение об оплате',
}

const STATUS_LABELS: Record<'orders' | 'leads', Record<string, string>> = {
  orders: { forwarded: 'в опенкарте', not_forwarded: 'не в опенкарте' },
  leads: { forwarded: 'в Telegram', not_forwarded: 'не в Telegram' },
}

function labelOf(labels: Record<string, string>, key: string): string | undefined {
  return Object.hasOwn(labels, key) ? labels[key] : undefined
}

export type ExportJournalInput = {
  kind: 'orders' | 'leads'
  sites: string[]
  from?: string
  to?: string
  status?: string
  leadKind?: string
  search: boolean
  rows: number
}

export function exportJournalAction(input: ExportJournalInput): string {
  const period =
    input.from && input.to
      ? `${input.from}..${input.to}`
      : input.from
        ? `с ${input.from}`
        : input.to
          ? `по ${input.to}`
          : 'весь период'
  const parts = [
    input.sites.length > 0 ? input.sites.join(', ') : 'все сайты',
    period,
    input.status ? (labelOf(STATUS_LABELS[input.kind], input.status) ?? input.status) : undefined,
    input.leadKind ? `тип ${labelOf(LEAD_KIND_LABELS, input.leadKind) ?? input.leadKind}` : undefined,
    input.search ? 'есть поиск' : undefined,
    `строк: ${input.rows}`,
  ].filter(part => part !== undefined)
  return `Выгрузил ${input.kind === 'orders' ? 'заказы' : 'заявки'} в Excel (${parts.join('; ')})`
}

export type SearchTerms = { orderNumber: string; phone: string | null }

export function searchTerms(query: string): SearchTerms | null {
  const text = query.trim()
  if (text === '') {
    return null
  }
  const digits = /^[\d\s+()-]+$/.test(text) ? phoneDigits(text) : ''
  return { orderNumber: text, phone: digits.length >= 4 ? digits : null }
}
