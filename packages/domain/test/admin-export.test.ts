import { expect, test } from 'vitest'
import { exportFileName, exportJournalAction, exportPhone, orderLinesText, searchTerms } from '../src/admin-export.ts'
import type { ExportJournalInput, ExportLine } from '../src/admin-export.ts'

test.each([
  { name: 'ten digits become +38 and the digits', input: '0635818420', output: '+380635818420' },
  { name: 'nine digits are returned as they came', input: '635818420', output: '635818420' },
  { name: 'eleven digits are returned as they came', input: '06358184201', output: '06358184201' },
  { name: 'ten characters with a letter are returned as they came', input: '063581842a', output: '063581842a' },
  { name: 'an empty string stays empty', input: '', output: '' },
])('XP-1 exportPhone: $name', ({ input, output }) => {
  expect(exportPhone(input)).toBe(output)
})

function line(sku: string, title: string, price: number, quantity: number): ExportLine {
  return { sku, title, price, quantity }
}

test('XP-2 a line is sku, title, quantity and the price multiplied by the quantity', () => {
  expect(orderLinesText([line('A1', 'Парфуми', 120, 3)])).toBe('A1 - Парфуми × 3 = 360 грн')
})

test('XP-2 two lines are joined with a newline and nothing follows the last one', () => {
  const text = orderLinesText([line('A1', 'Парфуми', 100, 1), line('PREMIUM-SET', 'Набір', 116, 1)])

  expect(text).toBe('A1 - Парфуми × 1 = 100 грн\nPREMIUM-SET - Набір × 1 = 116 грн')
})

test('XP-2 the order of the lines is kept, not sorted', () => {
  const text = orderLinesText([line('B2', 'Другий', 10, 1), line('A1', 'Перший', 20, 2)])

  expect(text).toBe('B2 - Другий × 1 = 10 грн\nA1 - Перший × 2 = 40 грн')
})

test('XP-2 an empty list gives an empty string', () => {
  expect(orderLinesText([])).toBe('')
})

test.each([
  {
    name: 'both dates',
    input: { kind: 'orders' as const, site: 'alpha', from: '2026-09-01', to: '2026-09-30' },
    output: 'orders_alpha_2026-09-01_2026-09-30.xlsx',
  },
  {
    name: 'only from',
    input: { kind: 'leads' as const, site: 'all', from: '2026-09-01' },
    output: 'leads_all_from-2026-09-01.xlsx',
  },
  {
    name: 'only to',
    input: { kind: 'orders' as const, site: 'alpha', to: '2026-09-30' },
    output: 'orders_alpha_to-2026-09-30.xlsx',
  },
  {
    name: 'no dates',
    input: { kind: 'orders' as const, site: 'selected' },
    output: 'orders_selected_all.xlsx',
  },
])('XP-3 exportFileName: $name', ({ input, output }) => {
  expect(exportFileName(input)).toBe(output)
})

function journalInput(overrides: Partial<ExportJournalInput>): ExportJournalInput {
  return { kind: 'orders', sites: [], search: false, rows: 0, ...overrides }
}

test.each([
  {
    name: 'two sites, both dates, orders not forwarded, no search',
    input: journalInput({
      sites: ['alpha', 'beta'],
      from: '2026-09-01',
      to: '2026-09-30',
      status: 'not_forwarded',
      rows: 3,
    }),
    output: 'Выгрузил заказы в Excel (alpha, beta; 2026-09-01..2026-09-30; не в опенкарте; строк: 3)',
  },
  {
    name: 'leads, every site, lead kind chat, search, zero rows',
    input: journalInput({ kind: 'leads', sites: [], leadKind: 'chat', search: true, rows: 0 }),
    output: 'Выгрузил заявки в Excel (все сайты; весь период; тип Чат; есть поиск; строк: 0)',
  },
  {
    name: 'only from',
    input: journalInput({ sites: ['alpha'], from: '2026-09-01', rows: 1 }),
    output: 'Выгрузил заказы в Excel (alpha; с 2026-09-01; строк: 1)',
  },
  {
    name: 'only to',
    input: journalInput({ sites: ['alpha'], to: '2026-09-30', rows: 2 }),
    output: 'Выгрузил заказы в Excel (alpha; по 2026-09-30; строк: 2)',
  },
  {
    name: 'orders forwarded',
    input: journalInput({ sites: ['alpha'], status: 'forwarded', rows: 1 }),
    output: 'Выгрузил заказы в Excel (alpha; весь период; в опенкарте; строк: 1)',
  },
  {
    name: 'leads not forwarded, footer kind',
    input: journalInput({ kind: 'leads', sites: ['alpha'], status: 'not_forwarded', leadKind: 'footer', rows: 2 }),
    output: 'Выгрузил заявки в Excel (alpha; весь период; не в Telegram; тип Вопрос внизу сайта; строк: 2)',
  },
  {
    name: 'leads forwarded, director kind',
    input: journalInput({ kind: 'leads', sites: ['alpha'], status: 'forwarded', leadKind: 'director', rows: 1 }),
    output: 'Выгрузил заявки в Excel (alpha; весь период; в Telegram; тип Сообщение директору; строк: 1)',
  },
  {
    name: 'leads, replace kind',
    input: journalInput({ kind: 'leads', sites: ['alpha'], leadKind: 'replace', rows: 1 }),
    output: 'Выгрузил заявки в Excel (alpha; весь период; тип Замена аромата; строк: 1)',
  },
  {
    name: 'leads, callback kind',
    input: journalInput({ kind: 'leads', sites: ['alpha'], leadKind: 'callback', rows: 1 }),
    output: 'Выгрузил заявки в Excel (alpha; весь период; тип Обратная связь; строк: 1)',
  },
  {
    name: 'leads, review kind',
    input: journalInput({ kind: 'leads', sites: ['alpha'], leadKind: 'review', rows: 1 }),
    output: 'Выгрузил заявки в Excel (alpha; весь период; тип Отзыв; строк: 1)',
  },
])('XP-4 exportJournalAction: $name', ({ input, output }) => {
  expect(exportJournalAction(input)).toBe(output)
})

test.each([
  { name: 'only spaces', input: '   ', output: null },
  { name: 'trimmed order number, not a phone', input: ' GW-17 ', output: { orderNumber: 'GW-17', phone: null } },
  {
    name: 'four digits are both an order number and a phone',
    input: '4799',
    output: { orderNumber: '4799', phone: '4799' },
  },
  {
    name: 'a masked number with +38',
    input: '+38 (063) 581-84-20',
    output: { orderNumber: '+38 (063) 581-84-20', phone: '0635818420' },
  },
  {
    name: 'twelve digits starting with 38 lose the 38',
    input: '380635818420',
    output: { orderNumber: '380635818420', phone: '0635818420' },
  },
  {
    name: 'a partial masked number keeps its digits',
    input: '(063) 581',
    output: { orderNumber: '(063) 581', phone: '063581' },
  },
  { name: 'three digits are too few for a phone', input: '063', output: { orderNumber: '063', phone: null } },
  { name: 'digits inside text are not a phone', input: 'GW-1234', output: { orderNumber: 'GW-1234', phone: null } },
  {
    name: 'eight digits starting with 38 keep the 38',
    input: '38063581',
    output: { orderNumber: '38063581', phone: '38063581' },
  },
])('XP-5 searchTerms: $name', ({ input, output }) => {
  expect(searchTerms(input)).toEqual(output)
})
