import { expect, test } from 'vitest'
import { searchProducts, volumePair } from '../src/search.ts'
import type { SearchableProduct } from '../src/search.ts'

function freeze<T extends object>(value: T): T {
  return Object.freeze(value)
}

const search210 = freeze({
  sku: '210',
  section: 'women',
  title: 'Парфуми №210 (аромат схожий на Lost Cherry) Жіночі 100 мл',
  brand: 'Tom Ford',
  aromaGroups: freeze(['Східні']),
  descriptionHtml: '<p>Початкові ноти - Вишня / Мигдаль</p>',
})

const search0210 = freeze({
  sku: '0210',
  section: 'mini',
  title: 'Пробник №0210 (аромат схожий на Lost Cherry) Жіночий 5 мл',
  brand: 'Tom Ford',
  aromaGroups: freeze(['Східні']),
  descriptionHtml: '<p>Початкові ноти - Вишня / Мигдаль</p>',
})

const search144 = freeze({
  sku: '144',
  section: 'women',
  title: "Парфуми №144 (аромат схожий на Eclat d'Arpège) Жіночі 100 мл",
  brand: 'Lanvin',
  aromaGroups: freeze(['Квіткові']),
  descriptionHtml: '<p>Бергамот<br />Бузок</p>',
})

const search48 = freeze({
  sku: '48',
  section: 'men',
  title: 'Парфуми №48 (аромат схожий на Sauvage) Чоловічі 100 мл',
  brand: 'Christian Dior',
  aromaGroups: freeze(['Фужерні']),
  descriptionHtml: '<p>Група аромату - Дерев’яні</p><p>Ваніль&nbsp;Мускус &amp; Амбра</p>',
})

const search00600 = freeze({
  sku: '00600',
  section: 'oils',
  title: 'Преміальні масла Extrait',
  brand: 'Extrait Oils',
  aromaGroups: freeze(['Амброві']),
  descriptionHtml: '<p>Олія</p>',
})

const searchCatalog: SearchableProduct[] = freeze([search210, search0210, search144, search48, search00600])

function volumeProduct(sku: string, section: string, title: string): SearchableProduct {
  return freeze({ sku, section, title, brand: '', aromaGroups: freeze([]), descriptionHtml: '' })
}

const volume0210 = volumeProduct('0210', 'mini', 'Пробник №0210 (аромат схожий на Lost Cherry) Жіночий 5 мл')
const volume00210 = volumeProduct('00210', 'mini10', 'Пробник №00210 (аромат схожий на Lost Cherry) Жіночий 10 мл')
const volume210 = volumeProduct('210', 'women', 'Парфуми №210 (аромат схожий на Lost Cherry) Жіночі 100 мл')
const volume0309 = volumeProduct('0309', 'mini', 'Парфуми №0309 (аромат схожий The Queen of Sheba) Жіночі 5 мл')
const volume00309 = volumeProduct(
  '00309',
  'women',
  'Пробник №00309 (аромат схожий на The Queen of Sheba) Жіночий 10 мл'
)
const volume02 = volumeProduct('02', 'mini', 'Пробник №02 Чоловічий 5 мл')
const volume002 = volumeProduct('002', 'mini10', 'Пробник №002 Чоловічий 10 мл')
const volume0144 = volumeProduct('0144', 'mini', 'Пробник №0144 Жіночий 5 мл')
const volumeSet1 = volumeProduct('SET-1', 'sets', 'Набір')
const volumeSet1Variant = volumeProduct('0SET-1', 'sets', 'Набір 2')

const volumeCatalog: SearchableProduct[] = freeze([
  volume0210,
  volume00210,
  volume210,
  volume0309,
  volume00309,
  volume02,
  volume002,
  volume0144,
  volumeSet1,
  volumeSet1Variant,
])

test.each([
  { name: 'SR-1 an empty query gives no results', query: '', expected: [] },
  {
    name: 'SR-1 a query of only spaces gives no results because emptiness is checked after trimming',
    query: '   ',
    expected: [],
  },
  {
    name: 'SR-2 the brand field matches case-insensitively, in the order of products',
    query: 'TOM FORD',
    expected: [search210, search0210],
  },
  {
    name: 'SR-2 a query only matches the cleaned displayTitle, not the raw catalog title',
    query: 'lost cherry жіночі',
    expected: [search210],
  },
  {
    name: 'SR-3 repeated spaces in the query collapse to one and the ends are trimmed',
    query: '  lost   cherry  ',
    expected: [search210, search0210],
  },
  {
    name: 'SR-2 the sku field matches a query the title does not contain',
    query: '600',
    expected: [search00600],
  },
  {
    name: 'SR-2 the description field matches on its own',
    query: 'мигдаль',
    expected: [search210, search0210],
  },
  {
    name: 'SR-2 an aroma group matches on its own',
    query: 'амброві',
    expected: [search00600],
  },
  {
    name: 'SR-3 a right single quotation mark (’) in the query normalizes to the apostrophe used in the title',
    query: 'eclat d’arpège',
    expected: [search144],
  },
  {
    name: 'SR-3 a modifier letter apostrophe (ʼ) in the query normalizes to the apostrophe used in the title',
    query: 'eclat dʼarpège',
    expected: [search144],
  },
  {
    name: 'SR-3 a straight apostrophe in the query normalizes to match a right single quotation mark in the description',
    query: "дерев'яні",
    expected: [search48],
  },
  {
    name: 'SR-4 a space after № in the query is removed so it matches the glued catalog number',
    query: '№ 210',
    expected: [search210],
  },
  {
    name: 'SR-5 an &nbsp; entity in the description decodes to a space',
    query: 'ваніль мускус',
    expected: [search48],
  },
  {
    name: 'SR-5 an &amp; entity in the description decodes to &',
    query: 'мускус & амбра',
    expected: [search48],
  },
  {
    name: 'SR-5 a <br /> tag between words in the description becomes a space',
    query: 'бергамот бузок',
    expected: [search144],
  },
  {
    name: 'SR-5 a stripped tag does not glue the words around it together',
    query: 'бергамотбузок',
    expected: [],
  },
  {
    name: 'SR-5 the tag name itself is not searchable text',
    query: 'br',
    expected: [],
  },
  {
    name: 'SR-5 the entity name itself is not searchable text',
    query: 'nbsp',
    expected: [],
  },
  {
    name: 'SR-2 a transliterated query does not match a Latin brand name',
    query: 'том форд',
    expected: [],
  },
])('$name', ({ query, expected }) => {
  const result = searchProducts(searchCatalog, query)
  expect(result.map(product => product.sku)).toEqual(expected.map(product => product.sku))
  expect(result.every((product, index) => product === expected[index])).toBe(true)
})

test.each([
  {
    name: 'SR-6 a 5 ml product pairs with the 10 ml product of the same fragrance',
    product: volume0210,
    expected: volume00210,
  },
  {
    name: 'SR-6 a 10 ml product pairs with the 5 ml product of the same fragrance',
    product: volume00210,
    expected: volume0210,
  },
  {
    name: 'SR-6 pairing works by sku even when the 10 ml product sits in a different section and the 5 ml one is titled Парфуми',
    product: volume0309,
    expected: volume00309,
  },
  {
    name: 'SR-6 the reverse pairing from a 10 ml product in a foreign section still finds the 5 ml one',
    product: volume00309,
    expected: volume0309,
  },
  {
    name: 'SR-6 a single-digit sku pairs unambiguously',
    product: volume02,
    expected: volume002,
  },
  {
    name: 'SR-7 a 100 ml product has no pair even though a 5 ml sku for it exists in products',
    product: volume210,
    expected: null,
  },
  {
    name: 'SR-7 a 5 ml product has no pair when its 10 ml sku is absent from products',
    product: volume0144,
    expected: null,
  },
  {
    name: 'SR-7 a product with a null volume has no pair even though a prefixed sku exists in products',
    product: volumeSet1,
    expected: null,
  },
])('$name', ({ product, expected }) => {
  const result = volumePair(product, volumeCatalog)
  if (expected === null) {
    expect(result).toBeNull()
  } else {
    expect(result).toBe(expected)
  }
})
