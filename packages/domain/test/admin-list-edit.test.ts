import { describe, expect, test } from 'vitest'
import { applyListEdits, listEditJournal } from '../src/admin-list-edit.ts'
import type { EditableProduct, ListEdit, ListJournalEntry } from '../src/admin-list-edit.ts'

function product210(): EditableProduct {
  return {
    sku: '210',
    title: 'Парфуми №210',
    isTop: false,
    sites: [
      { site: 's-one', price: 166 },
      { site: 's-two', price: 170 },
      { site: 's-three', price: 190 },
    ],
  }
}

function product0210(): EditableProduct {
  return {
    sku: '0210',
    title: 'Пробник №0210',
    isTop: false,
    sites: [
      { site: 's-one', price: 50 },
      { site: 's-two', price: 60 },
      { site: 's-three', price: 55 },
    ],
  }
}

function productX1(): EditableProduct {
  return {
    sku: 'X1',
    title: 'Парфуми X1',
    isTop: false,
    sites: [
      { site: 's-one', price: 100 },
      { site: 's-two', price: 100 },
      { site: 's-three', price: 100 },
    ],
  }
}

function productT(index: number): EditableProduct {
  return {
    sku: `T${index}`,
    title: `Парфуми T${index}`,
    isTop: false,
    sites: [
      { site: 's-one', price: 100 },
      { site: 's-two', price: 100 },
    ],
  }
}

function allProducts(): EditableProduct[] {
  return [product210(), product0210(), productX1()]
}

function journal(edits: ListEdit[], products: EditableProduct[] = allProducts()): ListJournalEntry[] {
  const after = products.map(item => applyListEdits(item, edits))
  return listEditJournal(products, after, edits)
}

function siteOf(item: EditableProduct, slug: string) {
  const found = item.sites.find(entry => entry.site === slug)
  if (!found) {
    throw new Error(`no site ${slug}`)
  }
  return found
}

describe('applyListEdits', () => {
  test('LE-1 an isTop edit sets the common flag and leaves the prices', () => {
    const result = applyListEdits(product210(), [{ sku: '210', site: null, field: 'isTop', value: true }])

    expect(result).toEqual({ ...product210(), isTop: true })
  })

  test('LE-1 an edit of another sku is skipped', () => {
    const result = applyListEdits(product210(), [{ sku: '0210', site: 's-one', field: 'price', value: 50 }])

    expect(result).toEqual(product210())
  })

  test('LE-1 an edit of a site the product does not have is skipped', () => {
    const result = applyListEdits(product210(), [{ sku: '210', site: 's-nine', field: 'price', value: 50 }])

    expect(result).toEqual(product210())
  })

  test('LE-1 of several price edits of one site the last wins and other sites are not touched', () => {
    const result = applyListEdits(product210(), [
      { sku: '210', site: 's-one', field: 'price', value: 180 },
      { sku: '210', site: 's-two', field: 'price', value: 175 },
      { sku: '210', site: 's-one', field: 'price', value: 190 },
    ])

    expect(siteOf(result, 's-one').price).toBe(190)
    expect(siteOf(result, 's-two').price).toBe(175)
    expect(siteOf(result, 's-three').price).toBe(190)
    expect(result.isTop).toBe(false)
  })

  test('LE-3 input and edits are left as they were, the result is a new object and extra fields pass', () => {
    const input = { ...product210(), brand: 'Tom Ford' }
    const edits: ListEdit[] = [{ sku: '210', site: 's-one', field: 'price', value: 180 }]
    const inputSnapshot = JSON.parse(JSON.stringify(input))
    const editsSnapshot = JSON.parse(JSON.stringify(edits))

    const result = applyListEdits(input, edits)

    expect(input).toEqual(inputSnapshot)
    expect(edits).toEqual(editsSnapshot)
    expect(result).not.toBe(input)
    expect(result.brand).toBe('Tom Ford')
    expect(siteOf(result, 's-one').price).toBe(180)
  })
})

const priceAndTop: ListEdit[] = [
  { sku: '0210', site: 's-two', field: 'price', value: 65 },
  { sku: '210', site: 's-one', field: 'price', value: 175 },
  { sku: '210', site: null, field: 'isTop', value: true },
]

describe('listEditJournal', () => {
  test('LE-4 LE-6 LE-10 a price edit gives one site entry with the plain-number row', () => {
    expect(journal([{ sku: '210', site: 's-one', field: 'price', value: 180 }])).toEqual([
      {
        scope: 's-one',
        action: 'Поменял цену, товар 210',
        products: [{ sku: '210', title: 'Парфуми №210', changes: [{ field: 'цена', before: '166', after: '180' }] }],
      },
    ])
  })

  test('LE-4 LE-10 entries go common first, then sites in the order of their first edit', () => {
    const result = journal(priceAndTop)

    expect(result.map(entry => entry.scope)).toEqual(['common', 's-two', 's-one'])
    expect(result[0]?.products).toEqual([
      { sku: '210', title: 'Парфуми №210', changes: [{ field: 'топ', before: 'нет', after: 'да' }] },
    ])
    expect(result[1]?.products).toEqual([
      { sku: '0210', title: 'Пробник №0210', changes: [{ field: 'цена', before: '60', after: '65' }] },
    ])
    expect(result[2]?.products).toEqual([
      { sku: '210', title: 'Парфуми №210', changes: [{ field: 'цена', before: '166', after: '175' }] },
    ])
  })

  test('LE-4 edits of two sites of one product give two entries, one per site', () => {
    const result = journal([
      { sku: '210', site: 's-one', field: 'price', value: 180 },
      { sku: '210', site: 's-two', field: 'price', value: 175 },
    ])

    expect(result).toHaveLength(2)
    expect(result[0]?.scope).toBe('s-one')
    expect(result[0]?.products).toEqual([
      { sku: '210', title: 'Парфуми №210', changes: [{ field: 'цена', before: '166', after: '180' }] },
    ])
    expect(result[1]?.scope).toBe('s-two')
    expect(result[1]?.products).toEqual([
      { sku: '210', title: 'Парфуми №210', changes: [{ field: 'цена', before: '170', after: '175' }] },
    ])
  })

  test.each<[string, ListEdit[]]>([
    [
      'a price changed and changed back',
      [
        { sku: '210', site: 's-one', field: 'price', value: 180 },
        { sku: '210', site: 's-one', field: 'price', value: 166 },
      ],
    ],
    ['isTop set to the value it has', [{ sku: '210', site: null, field: 'isTop', value: false }]],
  ])('LE-4 %s gives no entry', (_name, edits) => {
    expect(journal(edits)).toEqual([])
  })

  test('LE-4 LE-6 a product whose edit changed nothing is left out of the entry and of the action', () => {
    const result = journal([
      { sku: '210', site: 's-one', field: 'price', value: 166 },
      { sku: '0210', site: 's-one', field: 'price', value: 55 },
    ])

    expect(result).toEqual([
      {
        scope: 's-one',
        action: 'Поменял цену, товар 0210',
        products: [{ sku: '0210', title: 'Пробник №0210', changes: [{ field: 'цена', before: '50', after: '55' }] }],
      },
    ])
  })

  test('LE-4 products go in the order of their first edit under the label, not in the set', () => {
    const result = journal([
      { sku: '210', site: null, field: 'isTop', value: true },
      { sku: '0210', site: 's-one', field: 'price', value: 60 },
      { sku: '210', site: 's-one', field: 'price', value: 180 },
    ])

    const entry = result.find(item => item.scope === 's-one')
    expect(entry?.products.map(item => item.sku)).toEqual(['0210', '210'])
    expect(entry?.action).toBe('Поменял цену, товары 0210, 210')
  })

  test('LE-4 an edit that changed nothing still sets the position of its product under the label', () => {
    const result = journal([
      { sku: '210', site: 's-one', field: 'price', value: 166 },
      { sku: '0210', site: 's-one', field: 'price', value: 60 },
      { sku: '210', site: 's-one', field: 'price', value: 180 },
    ])

    expect(result).toHaveLength(1)
    expect(result[0]?.products.map(item => item.sku)).toEqual(['210', '0210'])
  })

  test('LE-4 LE-10 a price edit of the third site is written without a thousands separator', () => {
    expect(journal([{ sku: '210', site: 's-three', field: 'price', value: 2000 }])).toEqual([
      {
        scope: 's-three',
        action: 'Поменял цену, товар 210',
        products: [{ sku: '210', title: 'Парфуми №210', changes: [{ field: 'цена', before: '190', after: '2000' }] }],
      },
    ])
  })

  test('LE-6 an isTop edit of two products gives one common entry in the order of the edits', () => {
    const result = journal([
      { sku: '0210', site: null, field: 'isTop', value: true },
      { sku: '210', site: null, field: 'isTop', value: true },
    ])

    expect(result).toEqual([
      {
        scope: 'common',
        action: 'Поменял топ, товары 0210, 210',
        products: [
          { sku: '0210', title: 'Пробник №0210', changes: [{ field: 'топ', before: 'нет', after: 'да' }] },
          { sku: '210', title: 'Парфуми №210', changes: [{ field: 'топ', before: 'нет', after: 'да' }] },
        ],
      },
    ])
  })

  test('LE-6 the words of the action come from the rows of its own entry', () => {
    const result = journal([
      { sku: '210', site: 's-one', field: 'price', value: 180 },
      { sku: '210', site: null, field: 'isTop', value: true },
    ])

    expect(result.map(entry => [entry.scope, entry.action])).toEqual([
      ['common', 'Поменял топ, товар 210'],
      ['s-one', 'Поменял цену, товар 210'],
    ])
  })

  test.each([
    [4, 'Поменял цену, 4 товара'],
    [5, 'Поменял цену, 5 товаров'],
    [11, 'Поменял цену, 11 товаров'],
    [12, 'Поменял цену, 12 товаров'],
    [21, 'Поменял цену, 21 товар'],
    [22, 'Поменял цену, 22 товара'],
    [30, 'Поменял цену, 30 товаров'],
    [114, 'Поменял цену, 114 товаров'],
  ])('LE-6 %i products give a counted action', (count, action) => {
    const products = Array.from({ length: count }, (_, index) => productT(index + 1))
    const edits: ListEdit[] = products.map(item => ({ sku: item.sku, site: 's-one', field: 'price', value: 120 }))

    expect(journal(edits, products)[0]?.action).toBe(action)
  })

  test('LE-9 before, after and edits are left as they were', () => {
    const before = allProducts()
    const edits: ListEdit[] = priceAndTop.map(edit => ({ ...edit }))
    const after = before.map(item => applyListEdits(item, edits))
    const beforeSnapshot = JSON.parse(JSON.stringify(before))
    const afterSnapshot = JSON.parse(JSON.stringify(after))
    const editsSnapshot = JSON.parse(JSON.stringify(edits))

    listEditJournal(before, after, edits)

    expect(before).toEqual(beforeSnapshot)
    expect(after).toEqual(afterSnapshot)
    expect(edits).toEqual(editsSnapshot)
  })
})
