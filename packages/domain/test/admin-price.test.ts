import { expect, test } from 'vitest'
import {
  cardPriceProblems,
  isPriceOutlier,
  priceBand,
  priceProblem,
  priceWarning,
  siteSectionMedians,
} from '../src/admin-price.ts'
import type { CardPriceProblem, PricedCard } from '../src/admin-price.ts'

type Product = { section: string; sites: { site: string; price: number }[] }

function siteRow(site: string, price: number): PricedCard['sites'][number] {
  return { site, price }
}

function mediansProducts(): Product[] {
  return [
    { section: 'women', sites: [siteRow('s-one', 1660), siteRow('s-two', 1000)] },
    { section: 'mini', sites: [siteRow('s-one', 40), siteRow('s-two', 90)] },
    { section: 'women', sites: [siteRow('s-one', 150), siteRow('s-two', 1200)] },
    { section: 'mini', sites: [siteRow('s-one', 45), siteRow('s-two', 100)] },
    { section: 'women', sites: [siteRow('s-one', 200), siteRow('s-two', 1100)] },
  ]
}

test.each<[number, 'nonPositive' | null]>([
  [1, null],
  [0, 'nonPositive'],
  [-5, 'nonPositive'],
])('PR-1 priceProblem(%d) is %s', (price, expected) => {
  expect(priceProblem(price)).toBe(expected)
})

test.each<[string, PricedCard, CardPriceProblem[]]>([
  ['good prices on every site', { sites: [siteRow('s-one', 166), siteRow('s-two', 170)] }, []],
  [
    'problem sites come in the order of sites, a good site is left out',
    { sites: [siteRow('s-two', 0), siteRow('s-one', -5), siteRow('s-three', 170)] },
    [
      { site: 's-two', problem: 'nonPositive', price: 0 },
      { site: 's-one', problem: 'nonPositive', price: -5 },
    ],
  ],
  [
    'a single bad price among good ones is reported alone',
    { sites: [siteRow('s-one', 166), siteRow('s-two', 0)] },
    [{ site: 's-two', problem: 'nonPositive', price: 0 }],
  ],
])('PR-8 %s', (_name, card, expected) => {
  expect(cardPriceProblems(card)).toEqual(expected)
})

test('PR-9 per site and section median, odd and even counts, unrounded', () => {
  expect(siteSectionMedians(mediansProducts())).toEqual({
    's-one': { women: 200, mini: 42.5 },
    's-two': { women: 1100, mini: 95 },
  })
})

test('PR-9 a product without a row of the site stays out of that site median, empty sites and sections are absent', () => {
  const products: Product[] = [
    { section: 'mini', sites: [siteRow('s-one', 40)] },
    { section: 'mini', sites: [siteRow('s-one', 45)] },
    { section: 'women', sites: [siteRow('s-two', 500)] },
  ]
  expect(siteSectionMedians(products)).toEqual({ 's-one': { mini: 42.5 }, 's-two': { women: 500 } })
})

test('PR-5 siteSectionMedians keeps the order and content of its input', () => {
  const products = mediansProducts()
  siteSectionMedians(products)
  expect(products).toEqual(mediansProducts())
  expect(products[0]?.sites[0]?.price).toBe(1660)
})

test.each<[number, number | undefined, boolean]>([
  [130, 200, true],
  [140, 200, false],
  [260, 200, false],
  [261, 200, true],
  [42, 32, true],
  [500, undefined, false],
  [500, 0, false],
])('PR-4 isPriceOutlier(%d, %s) is %s', (price, median, expected) => {
  expect(isPriceOutlier(price, median)).toBe(expected)
})

test.each<[number, number | null, number | undefined, boolean]>([
  [2099, 209, 200, true],
  [2099, 2099, 200, false],
  [209, 2099, 200, false],
  [2099, null, 200, true],
  [2099, 1500, 200, true],
])('PR-6 priceWarning(%d, %s, %s) is %s', (price, saved, median, expected) => {
  expect(priceWarning(price, saved, median)).toBe(expected)
})

test.each<[number, { low: number; high: number }]>([
  [200, { low: 140, high: 260 }],
  [220, { low: 154, high: 286 }],
  [35, { low: 24.5, high: 45.5 }],
])('PR-7 priceBand(%d) is %o', (median, expected) => {
  expect(priceBand(median)).toEqual(expected)
})

test.each([200, 1000])('PR-7 the band of %d agrees with isPriceOutlier at its edges', median => {
  const { low, high } = priceBand(median)
  expect(isPriceOutlier(low, median)).toBe(false)
  expect(isPriceOutlier(high, median)).toBe(false)
  expect(isPriceOutlier(low - 0.01, median)).toBe(true)
  expect(isPriceOutlier(high + 0.01, median)).toBe(true)
})
