import { expect, test } from 'vitest'
import { trafficSource } from '../src/traffic-source.ts'
import type { AttributionKey } from '../src/order.ts'

type Attribution = Partial<Record<AttributionKey, string>>

const META = Object.freeze({ label: 'Реклама Meta', unknown: false })
const TIKTOK = Object.freeze({ label: 'Реклама TikTok', unknown: false })
const GOOGLE = Object.freeze({ label: 'Реклама Google', unknown: false })
const DIRECT = Object.freeze({ label: 'Напрямую', unknown: false })

test.each([
  { name: 'meta', utm: 'meta', expected: META },
  { name: 'a padded and capitalised facebook', utm: ' Facebook ', expected: META },
  { name: 'upper case ig', utm: 'IG', expected: META },
  { name: 'fb', utm: 'fb', expected: META },
  { name: 'instagram', utm: 'instagram', expected: META },
  { name: 'mixed case TikTok', utm: 'TikTok', expected: TIKTOK },
  { name: 'upper case GOOGLE', utm: 'GOOGLE', expected: GOOGLE },
])('TS-1 utm_source $name', ({ utm, expected }) => {
  const attribution: Attribution = { utm_source: utm }

  expect(trafficSource({ attribution })).toEqual(expected)
})

test.each([
  { name: 'a padded unknown source', utm: ' Snapchat ', expected: { label: 'Реклама: Snapchat', unknown: true } },
  {
    name: 'a source that only starts like a known one',
    utm: 'tiktok-ads',
    expected: { label: 'Реклама: tiktok-ads', unknown: true },
  },
])('TS-2 $name', ({ utm, expected }) => {
  const attribution: Attribution = { utm_source: utm }

  expect(trafficSource({ attribution })).toEqual(expected)
})

test.each([
  { name: 'google beats fbclid', attribution: { utm_source: 'google', fbclid: 'x' }, expected: GOOGLE },
  {
    name: 'meta beats gclid and ttclid',
    attribution: { utm_source: 'meta', gclid: 'x', ttclid: 'y' },
    expected: META,
  },
  {
    name: 'an unknown source beats fbclid',
    attribution: { utm_source: 'snapchat', fbclid: 'x' },
    expected: { label: 'Реклама: snapchat', unknown: true },
  },
  {
    name: 'a blank utm_source is absent, ttclid decides',
    attribution: { utm_source: '   ', ttclid: 'x' },
    expected: TIKTOK,
  },
  {
    name: 'meta beats the referer',
    attribution: { utm_source: 'meta', referer: 'https://google.com/' },
    expected: META,
  },
])('TS-3 $name', ({ attribution, expected }) => {
  expect(trafficSource({ attribution })).toEqual(expected)
})

test.each([
  { name: 'fbclid', attribution: { fbclid: 'x' }, expected: META },
  { name: 'ttclid', attribution: { ttclid: 'x' }, expected: TIKTOK },
  { name: 'gclid', attribution: { gclid: 'x' }, expected: GOOGLE },
  {
    name: 'all three, keys in the reverse order',
    attribution: { gclid: 'x', ttclid: 'y', fbclid: 'z' },
    expected: META,
  },
  { name: 'gclid and ttclid', attribution: { gclid: 'x', ttclid: 'y' }, expected: TIKTOK },
  { name: 'fbclid beats the referer', attribution: { fbclid: 'x', referer: 'https://google.com/' }, expected: META },
])('TS-4 $name', ({ attribution, expected }) => {
  expect(trafficSource({ attribution })).toEqual(expected)
})

test.each([
  { name: 'm. prefix', referer: 'https://m.facebook.com/', label: 'facebook.com' },
  {
    name: 'www. prefix, capitals, path and query',
    referer: 'https://www.Instagram.com/p/abc?x=1',
    label: 'instagram.com',
  },
  { name: 'l. prefix with a port', referer: 'https://l.facebook.com:443/l.php?u=x', label: 'facebook.com' },
  { name: 'lm. prefix', referer: 'https://lm.facebook.com/', label: 'facebook.com' },
  { name: 'l. prefix on instagram', referer: 'https://l.instagram.com/?u=x', label: 'instagram.com' },
  { name: 'only one prefix is cut, l.m.', referer: 'https://l.m.facebook.com/', label: 'm.facebook.com' },
  { name: 'only the prefix with a dot is cut', referer: 'https://lamoda.ua/', label: 'lamoda.ua' },
  { name: 'only one prefix is cut, m.www.', referer: 'https://m.www.example.com/', label: 'www.example.com' },
])('TS-5 referer $name', ({ referer, label }) => {
  expect(trafficSource({ attribution: { referer } })).toEqual({ label, unknown: false })
})

test('TS-5 a referer that is not an address is the same as no referer', () => {
  expect(trafficSource({ attribution: { referer: 'не адрес' } })).toEqual(DIRECT)
})

test.each([
  { name: 'an empty attribution without pageUrl', input: { attribution: {} } },
  {
    name: 'campaign and medium give no source',
    input: { attribution: { utm_campaign: 'spring', utm_medium: 'cpc' } },
  },
  { name: 'empty and blank values', input: { attribution: { utm_source: '', fbclid: ' ', referer: '' } } },
])('TS-6 $name is direct', ({ input }) => {
  expect(trafficSource(input)).toEqual(DIRECT)
})

test.each([
  {
    name: 'utm_source from the query, case folded',
    input: { attribution: {}, pageUrl: 'https://shop.example/?utm_source=Meta&utm_campaign=x' },
    expected: META,
  },
  {
    name: 'an unknown utm_source from the query',
    input: { attribution: {}, pageUrl: 'https://shop.example/?utm_source=snapchat' },
    expected: { label: 'Реклама: snapchat', unknown: true },
  },
  {
    name: 'gclid from the query',
    input: { attribution: {}, pageUrl: 'https://shop.example/?gclid=abc' },
    expected: GOOGLE,
  },
  {
    name: 'a page without marks',
    input: { attribution: {}, pageUrl: 'https://shop.example/catalog/dior' },
    expected: DIRECT,
  },
  {
    name: 'the host of the page is not a source',
    input: { attribution: {}, pageUrl: 'https://facebook.com/?x=1' },
    expected: DIRECT,
  },
  { name: 'a pageUrl that is not an address', input: { attribution: {}, pageUrl: 'не адрес' }, expected: DIRECT },
  {
    name: 'pageUrl is not read when the attribution has any value',
    input: { attribution: { utm_campaign: 'x' }, pageUrl: 'https://shop.example/?utm_source=meta' },
    expected: DIRECT,
  },
  {
    name: 'the referer wins over pageUrl',
    input: { attribution: { referer: 'https://m.facebook.com/' }, pageUrl: 'https://shop.example/?utm_source=tiktok' },
    expected: { label: 'facebook.com', unknown: false },
  },
])('TS-7 $name', ({ input, expected }) => {
  expect(trafficSource(input)).toEqual(expected)
})
