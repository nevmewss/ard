import { describe, expect, test } from 'vitest'
import { shiftPrice, wizardAction, wizardPlan, wizardUndo } from '../src/admin-price-wizard.ts'
import type { ShiftAction, WizardNote, WizardOptions } from '../src/admin-price-wizard.ts'
import type { EditableProduct, ListEdit } from '../src/admin-list-edit.ts'

type WizardProduct = EditableProduct & { section: string }

const MEDIANS = Object.freeze({ women: 166 })

function makeProduct(sku: string, sOne: number, sTwo: number): WizardProduct {
  return {
    sku,
    title: `Товар ${sku}`,
    section: 'women',
    isTop: false,
    sites: [
      { site: 's-one', price: sOne },
      { site: 's-two', price: sTwo },
    ],
  }
}

function productA(): WizardProduct {
  return makeProduct('A', 166, 150)
}
function productB(): WizardProduct {
  return makeProduct('B', 172, 172)
}
function productC(): WizardProduct {
  return makeProduct('C', 160, 160)
}
function productD(): WizardProduct {
  return makeProduct('D', 180, 100)
}
function productE(): WizardProduct {
  return makeProduct('E', 300, 166)
}
function productF(): WizardProduct {
  return makeProduct('F', 0, 50)
}

function group(): WizardProduct[] {
  return [productA(), productB(), productC(), productD()]
}

function options(overrides: Partial<WizardOptions>): WizardOptions {
  return { site: 's-one', action: 'minus', amount: 4, ...overrides }
}

function plan(products: WizardProduct[], overrides: Partial<WizardOptions>) {
  return wizardPlan(products, options(overrides), { ...MEDIANS })
}

function priceEdit(sku: string, site: string, value: number): ListEdit {
  return { sku, site, field: 'price', value }
}

describe('shiftPrice', () => {
  test.each<[number, ShiftAction, number, number]>([
    [166, 'minus', 4, 162],
    [166, 'plus', 4, 170],
    [166, 'minusPercent', 10, 149],
    [45, 'minusPercent', 10, 41],
    [33, 'plusPercent', 15, 38],
    [5, 'minus', 10, -5],
    [45, 'minusPercent', 30, 32],
    [170, 'plusPercent', 15, 196],
    [115, 'minusPercent', 10, 104],
  ])('PW-1 %i %s %i gives %i', (value, action, amount, expected) => {
    expect(shiftPrice(value, action, amount)).toBe(expected)
  })
})

describe('wizardPlan', () => {
  test('PW-9 PW-5 s-one minus: every product gives a row, edits follow the rows', () => {
    const result = plan(group(), {})

    expect(result.rows).toEqual([
      { sku: 'A', before: 166, after: 162, changed: true, problem: null, warning: false },
      { sku: 'B', before: 172, after: 168, changed: true, problem: null, warning: false },
      { sku: 'C', before: 160, after: 156, changed: true, problem: null, warning: false },
      { sku: 'D', before: 180, after: 176, changed: true, problem: null, warning: false },
    ])
    expect(result.edits).toEqual([
      priceEdit('A', 's-one', 162),
      priceEdit('B', 's-one', 168),
      priceEdit('C', 's-one', 156),
      priceEdit('D', 's-one', 176),
    ])
  })

  test('PW-9 PW-5 s-two plus takes the price of that site only', () => {
    const result = plan(group(), { site: 's-two', action: 'plus', amount: 10 })

    expect(result.rows.map(row => [row.sku, row.before, row.after])).toEqual([
      ['A', 150, 160],
      ['B', 172, 182],
      ['C', 160, 170],
      ['D', 100, 110],
    ])
    expect(result.edits).toEqual([
      priceEdit('A', 's-two', 160),
      priceEdit('B', 's-two', 182),
      priceEdit('C', 's-two', 170),
      priceEdit('D', 's-two', 110),
    ])
  })

  test('PW-9 PW-3 a product whose price does not move is unchanged, has no problem and no edit', () => {
    const result = plan([...group(), productF()], { action: 'minusPercent', amount: 10 })

    expect(result.rows.map(row => [row.sku, row.before, row.after])).toEqual([
      ['A', 166, 149],
      ['B', 172, 155],
      ['C', 160, 144],
      ['D', 180, 162],
      ['F', 0, 0],
    ])
    expect(result.rows.map(row => row.changed)).toEqual([true, true, true, true, false])
    expect(result.rows[4]?.problem).toBeNull()
    expect(result.edits.map(item => item.sku)).toEqual(['A', 'B', 'C', 'D'])
  })

  test('PW-3 PW-5 rows with a problem come first in the order of products, edits follow, a problem row keeps its edit', () => {
    const result = plan([productD(), productA(), productB(), productC()], { action: 'minus', amount: 166 })

    expect(result.rows.map(row => [row.sku, row.after, row.problem])).toEqual([
      ['A', 0, 'nonPositive'],
      ['C', -6, 'nonPositive'],
      ['D', 14, null],
      ['B', 6, null],
    ])
    expect(result.edits.map(item => item.sku)).toEqual(['A', 'C', 'D', 'B'])
    expect(result.edits[0]).toEqual({ sku: 'A', site: 's-one', field: 'price', value: 0 })
  })

  test('PW-4 a price that stays within the bounds does not warn, one that left them warns', () => {
    const result = plan(group(), { action: 'plus', amount: 40 })

    expect(result.rows.map(row => [row.sku, row.after, row.warning])).toEqual([
      ['A', 206, false],
      ['B', 212, false],
      ['C', 200, false],
      ['D', 220, true],
    ])
  })

  test('PW-4 a warning and a problem do not exclude each other', () => {
    const result = plan(group(), { action: 'minus', amount: 166 })

    expect(result.rows.map(row => [row.sku, row.problem, row.warning])).toEqual([
      ['A', 'nonPositive', true],
      ['C', 'nonPositive', true],
      ['B', null, true],
      ['D', null, true],
    ])
  })

  test('PW-4 a price that was already far from the median before the shift does not warn', () => {
    const result = plan([productE()], {})

    expect(result.rows).toEqual([{ sku: 'E', before: 300, after: 296, changed: true, problem: null, warning: false }])
  })

  test('PW-11 wizardPlan leaves its input products as they were', () => {
    const products = group()
    const snapshot = JSON.parse(JSON.stringify(products))

    plan(products, { action: 'minus', amount: 166 })

    expect(products).toEqual(snapshot)
  })
})

describe('wizardUndo', () => {
  test('PW-10 only the edited products return to their price before, in the order of the edits', () => {
    const edits = [priceEdit('C', 's-one', 156), priceEdit('A', 's-one', 162)]

    expect(wizardUndo(group(), edits)).toEqual([priceEdit('C', 's-one', 160), priceEdit('A', 's-one', 166)])
  })

  test('PW-10 the price of the site of the edit comes back, not of another site', () => {
    const { edits } = plan(group(), { site: 's-two', action: 'plus', amount: 10 })

    expect(wizardUndo(group(), edits)).toEqual([
      priceEdit('A', 's-two', 150),
      priceEdit('B', 's-two', 172),
      priceEdit('C', 's-two', 160),
      priceEdit('D', 's-two', 100),
    ])
  })

  test('PW-11 wizardUndo leaves products and edits as they were', () => {
    const products = group()
    const edits = [priceEdit('C', 's-one', 156), priceEdit('A', 's-one', 162)]
    const productsSnapshot = JSON.parse(JSON.stringify(products))
    const editsSnapshot = JSON.parse(JSON.stringify(edits))

    wizardUndo(products, edits)

    expect(products).toEqual(productsSnapshot)
    expect(edits).toEqual(editsSnapshot)
  })
})

describe('wizardAction', () => {
  test.each<[WizardNote, number, string]>([
    [
      { action: 'minus', amount: 4, group: 'все 100 мл', undo: false },
      142,
      'Мастер цен - цена дешевле на 4 грн, все 100 мл, 142 товара',
    ],
    [
      { action: 'plusPercent', amount: 20, group: 'все 10 мл', undo: false },
      21,
      'Мастер цен - цена дороже на 20 %, все 10 мл, 21 товар',
    ],
    [
      { action: 'minusPercent', amount: 5, group: 'выбранные', undo: true },
      5,
      'Вернул мастер цен (отмена - цена дешевле на 5 %, выбранные, 5 товаров)',
    ],
    [
      { action: 'plus', amount: 3, group: 'все 5 мл', undo: false },
      12,
      'Мастер цен - цена дороже на 3 грн, все 5 мл, 12 товаров',
    ],
  ])('PW-7 %#', (note, count, expected) => {
    expect(wizardAction(note, count)).toBe(expected)
  })
})
