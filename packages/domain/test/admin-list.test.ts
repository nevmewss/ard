import { expect, test } from 'vitest'
import { filterAdminList, hiddenByStock } from '../src/admin-list.ts'
import type { AdminListFilters, AdminListProduct, AdminListStock } from '../src/admin-list.ts'

function freeze<T extends object>(value: T): T {
  return Object.freeze(value)
}

const p210: AdminListProduct = freeze({
  sku: '210',
  section: 'women',
  title: 'Парфуми №210 (аромат схожий на Lost Cherry) Жіночі 100 мл',
  brand: 'Tom Ford',
  isTop: false,
})

const p0210: AdminListProduct = freeze({
  sku: '0210',
  section: 'mini',
  title: 'Пробник №0210 (аромат схожий на Lost Cherry) Жіночий 5 мл',
  brand: 'Tom Ford',
  isTop: false,
})

const p144: AdminListProduct = freeze({
  sku: '144',
  section: 'women',
  title: "Парфуми №144 (аромат схожий на Eclat d'Arpège) Жіночі 100 мл",
  brand: 'Lanvin',
  isTop: true,
})

const p48: AdminListProduct = freeze({
  sku: '48',
  section: 'men',
  title: 'Парфуми №48 (аромат схожий на Sauvage) Чоловічі 100 мл',
  brand: 'Christian Dior',
  isTop: true,
})

const p00309: AdminListProduct = freeze({
  sku: '00309',
  section: 'mini',
  title: 'Пробник (аромат схожий на Baccarat Rouge) 10 мл',
  brand: 'Maison Francis Kurkdjian',
  isTop: false,
})

const p6: AdminListProduct = freeze({
  sku: '6',
  section: 'sets',
  title: 'Набір Парфуми № 6 Жіночий 100 мл',
  brand: 'Chanel',
  isTop: false,
})

const catalog: AdminListProduct[] = freeze([p210, p0210, p144, p48, p00309, p6])

const everything = ['210', '0210', '144', '48', '00309', '6']

function skus(products: AdminListProduct[]): string[] {
  return products.map(product => product.sku)
}

function filters(overrides: Partial<AdminListFilters> = {}): AdminListFilters {
  return { section: null, query: '', topOnly: false, outOfStockOnly: false, ...overrides }
}

test('LS-1 section null keeps every product', () => {
  expect(skus(filterAdminList(catalog, filters(), null))).toEqual(everything)
})

test('LS-1 a section slug keeps only products of that section', () => {
  expect(skus(filterAdminList(catalog, filters({ section: 'women' }), null))).toEqual(['210', '144'])
})

test('LS-1 a section slug nobody has gives an empty list', () => {
  expect(filterAdminList(catalog, filters({ section: 'oils' }), null)).toEqual([])
})

test('LS-1 a section slug is compared whole, a prefix of another slug matches nothing', () => {
  expect(filterAdminList(catalog, filters({ section: 'min' }), null)).toEqual([])
})

test.each([
  ['whitespace only query keeps every product', '   ', everything],
  ['empty query keeps every product', '', everything],
  ['brand is matched ignoring case', 'LANVIN', ['144']],
  ['brand with spaces around is matched', ' lanvin ', ['144']],
  ['title is matched ignoring case, a bracket is a plain character', 'sauvage) чоловічі', ['48']],
  ['title is matched by Cyrillic substring ignoring case', 'ПАРФУМИ', ['210', '144', '48', '6']],
  ['brand of several products matches all of them', 'tom ford', ['210', '0210']],
  ['number sign without a space matches a title with a space after it', '№6', ['6']],
  ['sku substring finds every volume of the aroma', '0309', ['00309']],
  ['sku substring matches both 210 and 0210', '210', ['210', '0210']],
  ['typographic apostrophe in the query matches a straight one in the title', 'd’arpège', ['144']],
  ['modifier apostrophe in the query matches a straight one', 'dʼarpège', ['144']],
  ['left quote in the query matches a straight apostrophe', 'd‘arpège', ['144']],
  ['backtick in the query matches a straight apostrophe', 'd`arpège', ['144']],
  ['spaces around the query and after the number sign are removed', '  №  48 ', ['48']],
  ['repeated spaces in the query collapse to one', 'lost  cherry', ['210', '0210']],
  ['a query nothing contains gives an empty list', 'не існує', []],
])('LS-2 %s', (_name, query, expected) => {
  expect(skus(filterAdminList(catalog, filters({ query }), null))).toEqual(expected)
})

test('LS-2 a dot in the query is searched literally, not as any character', () => {
  const dotted: AdminListProduct = freeze({ ...p210, sku: 'D1', title: 'Парфуми A.B', brand: 'X' })
  const plain: AdminListProduct = freeze({ ...p210, sku: 'D2', title: 'Парфуми AxB', brand: 'X' })

  expect(skus(filterAdminList(freeze([dotted, plain]), filters({ query: 'a.b' }), null))).toEqual(['D1'])
})

test('LS-5 topOnly false keeps products regardless of the top flag', () => {
  expect(skus(filterAdminList(catalog, filters({ topOnly: false }), null))).toEqual(everything)
})

test('LS-5 topOnly true keeps only products with isTop true', () => {
  expect(skus(filterAdminList(catalog, filters({ topOnly: true }), null))).toEqual(['144', '48'])
})

test.each([
  ['section and topOnly are both required', { section: 'women', topOnly: true }, ['144']],
  [
    'query and topOnly are both required, the query is stronger than the tab and the other way round',
    { query: 'жіночі', topOnly: true },
    ['144'],
  ],
  ['section and query are both required', { section: 'mini', query: 'lost cherry' }, ['0210']],
  ['a product matching the query outside the section is dropped', { section: 'men', query: 'lost cherry' }, []],
])('LS-4 %s', (_name, overrides, expected) => {
  expect(skus(filterAdminList(catalog, filters(overrides), null))).toEqual(expected)
})

test('LS-4 order follows products, not the catalog order above', () => {
  const reversed: AdminListProduct[] = freeze([p6, p00309, p48, p144, p0210, p210])
  expect(skus(filterAdminList(reversed, filters(), null))).toEqual(['6', '00309', '48', '144', '0210', '210'])
})

test('LS-4 result holds the very objects of products, not copies', () => {
  const result = filterAdminList(catalog, filters({ section: 'women' }), null)
  expect(result[0]).toBe(p210)
  expect(result[1]).toBe(p144)
})

test('LS-4 extra fields of the row survive on the returned element', () => {
  const row = freeze({ ...p144, id: 7, extra: 'kept' })
  const result = filterAdminList(freeze([row]), filters(), null)
  expect(result).toHaveLength(1)
  expect(result[0]).toBe(row)
  expect(result[0]?.extra).toBe('kept')
})

test('Errors the input array and the stock are not mutated and the result is a different array', () => {
  const input: AdminListProduct[] = [p210, p144]
  const stockInput: Record<string, { state: 'inStock' | 'out' | 'disabled' }> = { '210': { state: 'out' } }
  const result = filterAdminList(input, filters({ outOfStockOnly: true }), stockInput)
  expect(result).not.toBe(input)
  expect(skus(input)).toEqual(['210', '144'])
  expect(stockInput).toEqual({ '210': { state: 'out' } })
})

function stockS(): AdminListStock {
  return {
    '210': { state: 'out' },
    '0210': { state: 'disabled' },
    '144': { state: 'out' },
    '48': { state: 'inStock' },
    '00309': { state: 'disabled' },
  }
}

test.each([
  [
    'out and disabled products are kept, in stock and unknown ones are dropped',
    true,
    'S',
    ['210', '0210', '144', '00309'],
  ],
  ['empty stock object gives an empty list', true, 'empty', []],
  ['null stock gives an empty list', true, 'null', []],
  ['outOfStockOnly false ignores the stock', false, 'S', everything],
])('LS-6 %s', (_name, outOfStockOnly, which, expected) => {
  const stock = which === 'S' ? stockS() : which === 'empty' ? {} : null
  expect(skus(filterAdminList(catalog, filters({ outOfStockOnly }), stock))).toEqual(expected)
})

test.each([
  ['section', { section: 'mini' }, ['0210', '00309']],
  ['query', { query: 'парфуми' }, ['210', '144']],
  ['topOnly, tabs are combined by and', { topOnly: true }, ['144']],
])('LS-4 out of stock tab with %s', (_name, overrides, expected) => {
  expect(skus(filterAdminList(catalog, filters({ outOfStockOnly: true, ...overrides }), stockS()))).toEqual(expected)
})

test.each([
  ['210', true, 'S'],
  ['144', true, 'S'],
  ['00309', true, 'S'],
  ['48', false, 'S'],
  ['6', false, 'S'],
  ['210', false, 'null'],
])('LS-8 product %s gives %s with stock %s', (sku, expected, which) => {
  const product = catalog.find(item => item.sku === sku)!
  expect(hiddenByStock(product, which === 'S' ? stockS() : null)).toBe(expected)
})
