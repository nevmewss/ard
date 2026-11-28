import { expect, test } from 'vitest'
import { visitAttribution } from '../src/visit-attribution.ts'

const SHOP = 'https://shop.example/'

const fresh = (value: unknown): unknown => (typeof value === 'object' && value !== null ? { ...value } : value)

test.each([
  {
    name: 'all eight keys are taken from the query',
    pageUrl:
      'https://shop.example/?utm_source=meta&utm_medium=cpc&utm_campaign=c1&utm_content=a1&utm_term=t1&gclid=G1&fbclid=F1&ttclid=T1',
    expected: {
      utm_source: 'meta',
      utm_medium: 'cpc',
      utm_campaign: 'c1',
      utm_content: 'a1',
      utm_term: 't1',
      gclid: 'G1',
      fbclid: 'F1',
      ttclid: 'T1',
    },
  },
  {
    name: 'other parameters and a forged referer parameter are ignored',
    pageUrl: 'https://shop.example/catalog/men?utm_source=meta&utm_id=77&page=2&referer=https%3A%2F%2Fevil.example%2F',
    expected: { utm_source: 'meta' },
  },
  {
    name: 'a padded value is trimmed and an empty one is dropped',
    pageUrl: 'https://shop.example/?utm_source=%20meta%20&fbclid=',
    expected: { utm_source: 'meta' },
  },
  {
    name: 'a percent-encoded value with a plus is decoded',
    pageUrl: 'https://shop.example/?utm_campaign=%D0%BB%D1%96%D1%82%D0%BE+2026',
    expected: { utm_campaign: 'літо 2026' },
  },
  {
    name: 'marks after the hash are not read',
    pageUrl: 'https://shop.example/catalog/men#utm_source=meta',
    expected: {},
  },
])('VA-1 $name', ({ pageUrl, expected }) => {
  expect(visitAttribution({ saved: {}, pageUrl, referrer: '' })).toEqual(expected)
})

test.each([
  {
    name: 'a string is an empty saved',
    saved: 'utm_source=meta',
    pageUrl: 'https://shop.example/catalog/men',
    referrer: '',
    expected: {},
  },
  {
    name: 'null is an empty saved and the query still counts',
    saved: null,
    pageUrl: 'https://shop.example/?utm_source=meta',
    referrer: '',
    expected: { utm_source: 'meta' },
  },
  {
    name: 'only trimmed non-empty strings of known keys survive',
    saved: { utm_source: ' meta ', evil: 'x', gclid: '', fbclid: 5, ttclid: null },
    pageUrl: 'https://shop.example/catalog/men',
    referrer: '',
    expected: { utm_source: 'meta' },
  },
  {
    name: 'a blank saved referer does not block the external referrer',
    saved: { referer: '   ' },
    pageUrl: SHOP,
    referrer: 'https://google.com/',
    expected: { referer: 'https://google.com/' },
  },
  {
    name: 'a number is an empty saved and the query still counts',
    saved: 42,
    pageUrl: 'https://shop.example/?fbclid=F1',
    referrer: '',
    expected: { fbclid: 'F1' },
  },
  {
    name: 'undefined is an empty saved',
    saved: undefined,
    pageUrl: 'https://shop.example/catalog/men',
    referrer: '',
    expected: {},
  },
])('VA-7 $name', ({ saved, pageUrl, referrer, expected }) => {
  expect(visitAttribution({ saved: fresh(saved), pageUrl, referrer })).toEqual(expected)
})

test.each([
  {
    name: 'new utm marks erase the saved set and keep only the visit marks',
    saved: { utm_source: 'meta', utm_campaign: 'c1', fbclid: 'F1', referer: 'https://instagram.com/' },
    pageUrl: 'https://shop.example/?utm_source=tiktok&ttclid=T2',
    referrer: '',
    expected: { utm_source: 'tiktok', ttclid: 'T2' },
  },
  {
    name: 'a single new utm mark erases the saved set and the visit referer replaces the saved one',
    saved: { utm_source: 'meta', utm_medium: 'cpc', referer: 'https://instagram.com/' },
    pageUrl: 'https://shop.example/catalog/men?utm_campaign=c2',
    referrer: 'https://www.google.com/',
    expected: { utm_campaign: 'c2', referer: 'https://www.google.com/' },
  },
  {
    name: 'the same marks as saved still give the visit set without the saved referer',
    saved: { utm_source: 'meta', fbclid: 'F1', referer: 'https://instagram.com/' },
    pageUrl: 'https://shop.example/?utm_source=meta&fbclid=F1',
    referrer: '',
    expected: { utm_source: 'meta', fbclid: 'F1' },
  },
])('VA-8 $name', ({ saved, pageUrl, referrer, expected }) => {
  expect(visitAttribution({ saved: fresh(saved), pageUrl, referrer })).toEqual(expected)
})

test.each([
  {
    name: 'a click mark does not replace a saved campaign and the referrer is ignored',
    saved: { utm_source: 'meta', utm_campaign: 'c1' },
    pageUrl: 'https://shop.example/?fbclid=F2',
    referrer: 'https://l.facebook.com/l.php?u=x&h=AT1',
    expected: { utm_source: 'meta', utm_campaign: 'c1' },
  },
  {
    name: 'two click marks do not replace a saved utm_term with a click mark',
    saved: { utm_term: 't1', gclid: 'G1' },
    pageUrl: 'https://shop.example/?gclid=G2&ttclid=T2',
    referrer: '',
    expected: { utm_term: 't1', gclid: 'G1' },
  },
  {
    name: 'a click mark replaces a saved set without utm and takes the visit referer',
    saved: { fbclid: 'F1', referer: 'https://instagram.com/' },
    pageUrl: 'https://shop.example/?ttclid=T2',
    referrer: 'https://www.tiktok.com/',
    expected: { ttclid: 'T2', referer: 'https://www.tiktok.com/' },
  },
  {
    name: 'a click mark of the same kind replaces the saved one and the saved referer goes',
    saved: { fbclid: 'F1', referer: 'https://instagram.com/' },
    pageUrl: 'https://shop.example/?fbclid=F2',
    referrer: '',
    expected: { fbclid: 'F2' },
  },
  {
    name: 'a blank saved utm_source does not count as a saved campaign',
    saved: { utm_source: ' ', referer: 'https://instagram.com/' },
    pageUrl: 'https://shop.example/?fbclid=F2',
    referrer: '',
    expected: { fbclid: 'F2' },
  },
])('VA-9 $name', ({ saved, pageUrl, referrer, expected }) => {
  expect(visitAttribution({ saved: fresh(saved), pageUrl, referrer })).toEqual(expected)
})

test.each([
  {
    name: 'a page without marks keeps everything saved',
    saved: { utm_source: 'meta', fbclid: 'F1' },
    pageUrl: 'https://shop.example/catalog/men#catalog',
    referrer: '',
    expected: { utm_source: 'meta', fbclid: 'F1' },
  },
  {
    name: 'an empty and a blank parameter do not erase the saved set',
    saved: { utm_source: 'meta' },
    pageUrl: 'https://shop.example/?utm_source=&utm_medium=%20',
    referrer: '',
    expected: { utm_source: 'meta' },
  },
  {
    name: 'an external referrer does not join a saved set',
    saved: { utm_source: 'meta' },
    pageUrl: 'https://shop.example/catalog/men',
    referrer: 'https://www.google.com/',
    expected: { utm_source: 'meta' },
  },
  {
    name: 'a saved referer is not replaced by an external referrer',
    saved: { referer: 'https://instagram.com/' },
    pageUrl: 'https://shop.example/catalog/men',
    referrer: 'https://www.google.com/',
    expected: { referer: 'https://instagram.com/' },
  },
  {
    name: 'an empty saved set takes the external referrer as the source',
    saved: {},
    pageUrl: 'https://shop.example/catalog/men',
    referrer: 'https://www.google.com/',
    expected: { referer: 'https://www.google.com/' },
  },
])('VA-10 $name', ({ saved, pageUrl, referrer, expected }) => {
  expect(visitAttribution({ saved: fresh(saved), pageUrl, referrer })).toEqual(expected)
})

test.each([
  {
    name: 'an external referrer is added next to the marks',
    pageUrl: 'https://shop.example/?utm_source=meta',
    referrer: 'https://instagram.com/',
    expected: { utm_source: 'meta', referer: 'https://instagram.com/' },
  },
  {
    name: 'the same host gives no referer',
    pageUrl: 'https://shop.example/catalog/men',
    referrer: 'https://shop.example/?utm_source=meta',
    expected: {},
  },
  {
    name: 'the same host in another letter case gives no referer',
    pageUrl: SHOP,
    referrer: 'https://SHOP.example/catalog/men',
    expected: {},
  },
  {
    name: 'a host that only starts with the site host is external',
    pageUrl: SHOP,
    referrer: 'https://shop.example.evil.test/',
    expected: { referer: 'https://shop.example.evil.test/' },
  },
  {
    name: 'the site host inside the referrer query does not make it internal',
    pageUrl: SHOP,
    referrer: 'https://facebook.com/?u=https://shop.example/',
    expected: { referer: 'https://facebook.com/?u=https://shop.example/' },
  },
  {
    name: 'an empty referrer gives no referer',
    pageUrl: SHOP,
    referrer: '',
    expected: {},
  },
])('VA-11 $name', ({ pageUrl, referrer, expected }) => {
  expect(visitAttribution({ saved: {}, pageUrl, referrer })).toEqual(expected)
})

test('VA-6 a referrer that is not an address is treated as absent', () => {
  expect(
    visitAttribution({ saved: {}, pageUrl: 'https://shop.example/?utm_source=meta', referrer: 'не адрес' })
  ).toEqual({ utm_source: 'meta' })
})

test('Errors a pageUrl that is not an address returns only the saved values and never throws', () => {
  const saved = { utm_source: 'meta' }

  expect(visitAttribution({ saved, pageUrl: 'не адрес', referrer: 'https://google.com/' })).toEqual({
    utm_source: 'meta',
  })
})
