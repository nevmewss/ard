import { describe, expect, test } from 'vitest'
import {
  PIXEL_KEYS,
  SETTINGS,
  formatSettingValue,
  isPixelKey,
  missingSettings,
  parsePixelIds,
  pixelChangeJournal,
  resolveSettings,
  settingProblem,
  type PixelKey,
} from '../src/site-settings.ts'

// Rule numbers are the numbers in docs/specs/site-pixels.md

const META_A = '1104238154433554'
const META_B = '1413855910857120'
const TT_1 = 'DAHF0DRC77U250DBOL5G'
const TT_2 = 'DAP9T13C77U9P1Q6CHT0'
const TT_3 = 'DB92VAJC77U57RLA36NG'

describe('PX-1 three own settings per site', () => {
  test('PX-1 the registry has "Пиксели Meta", "Пиксели TikTok" and "Google Tag Manager" as site keys, a site gets its own list in the stored order and no common value', () => {
    const meta = SETTINGS.find(setting => setting.key === 'pixels.meta')
    const tiktok = SETTINGS.find(setting => setting.key === 'pixels.tiktok')
    const gtm = SETTINGS.find(setting => setting.key === 'pixels.gtm')
    expect([meta?.label, meta?.scope, tiktok?.label, tiktok?.scope, gtm?.label, gtm?.scope]).toEqual([
      'Пиксели Meta',
      'site',
      'Пиксели TikTok',
      'site',
      'Google Tag Manager',
      'site',
    ])
    expect([...PIXEL_KEYS].sort()).toEqual(['pixels.gtm', 'pixels.meta', 'pixels.tiktok'])
    expect(isPixelKey('pixels.meta')).toBe(true)
    expect(isPixelKey('pixels.tiktok')).toBe(true)
    expect(isPixelKey('pixels.gtm')).toBe(true)
    expect(isPixelKey('home.visitors')).toBe(false)

    const resolved = resolveSettings(
      { 'pixels.meta': [META_A], 'pixels.tiktok': [TT_1] },
      { 'pixels.meta': [META_B, META_A], 'pixels.tiktok': [TT_3, TT_1, TT_2] }
    )

    expect(resolved['pixels.meta']).toEqual([META_B, META_A])
    expect(resolved['pixels.tiktok']).toEqual([TT_3, TT_1, TT_2])
    expect(resolveSettings({ 'pixels.meta': [META_A], 'pixels.tiktok': [TT_1] }, {})).toEqual({})
  })
})

test('PX-2 numbers split on spaces, commas and line breaks keep their order, TikTok letters become capital, Meta of 15-16 digits and TikTok of 20 characters are accepted', () => {
  expect(parsePixelIds('pixels.tiktok', 'dahf0drc77u250dbol5g, DAP9T13C77U9P1Q6CHT0')).toEqual([TT_1, TT_2])
  expect(parsePixelIds('pixels.meta', `${META_B}\n${META_A},  1234567890123456 ,\n\n`)).toEqual([
    META_B,
    META_A,
    '1234567890123456',
  ])
  expect(parsePixelIds('pixels.tiktok', `${TT_3},${TT_1}\n${TT_2}`)).toEqual([TT_3, TT_1, TT_2])
  expect(parsePixelIds('pixels.meta', ' , \n ,')).toEqual([])

  expect(settingProblem('pixels.meta', ['123456789012345'])).toBeNull()
  expect(settingProblem('pixels.meta', [META_A])).toBeNull()
  expect(settingProblem('pixels.tiktok', [TT_1])).toBeNull()
  expect(settingProblem('pixels.tiktok', ['00000000000000000000', 'ZZZZZZZZZZZZZZZZZZZZ'])).toBeNull()
})

test('PX-3 a number of another form or a repeat in one list cannot be saved and the count has no limit', () => {
  const wrong: [PixelKey, string][] = [
    ['pixels.meta', '12345678901234'],
    ['pixels.meta', '12345678901234567'],
    ['pixels.meta', '11042381544335a'],
    ['pixels.meta', '1104238 154433554'],
    ['pixels.meta', ''],
    ['pixels.tiktok', 'DAHF0DRC77U250DBOL5'],
    ['pixels.tiktok', 'DAHF0DRC77U250DBOL5GX'],
    ['pixels.tiktok', 'DAHF0DRC77U250DBOL-G'],
    ['pixels.tiktok', 'DAHF0DRC77U250DBOL5Г'],
  ]
  expect(wrong.map(([key, id]) => settingProblem(key, [id]))).toEqual(Array(wrong.length).fill('format'))
  expect(settingProblem('pixels.tiktok', [TT_1, 'SHORT'])).toBe('format')

  expect(settingProblem('pixels.meta', [META_A, META_B, META_A])).toBe('duplicate')
  expect(settingProblem('pixels.tiktok', [TT_1, TT_2, TT_1])).toBe('duplicate')

  const manyMeta = Array.from({ length: 40 }, (_, index) => String(1000000000000000 + index))
  const manyTikTok = Array.from({ length: 40 }, (_, index) => `A${String(index).padStart(19, '0')}`)
  expect(settingProblem('pixels.meta', manyMeta)).toBeNull()
  expect(settingProblem('pixels.tiktok', manyTikTok)).toBeNull()
})

test('PX-4 an empty list is a valid value for both kinds and a site without the rows is not named as missing', () => {
  expect(settingProblem('pixels.meta', [])).toBeNull()
  expect(settingProblem('pixels.tiktok', [])).toBeNull()
  expect(missingSettings({})).not.toContain('pixels.meta')
  expect(missingSettings({})).not.toContain('pixels.tiktok')
})

test('PX-8 a changed set gives one entry with the full lists, the same numbers in another order give none, an empty list is written "пусто"', () => {
  expect(pixelChangeJournal('Пиксели TikTok', [TT_1, TT_2, TT_3], [TT_1, TT_2])).toEqual({
    action: 'Поменял "Пиксели TikTok"',
    changes: [{ field: 'Пиксели TikTok', lists: { before: [TT_1, TT_2, TT_3], after: [TT_1, TT_2] } }],
  })
  expect(pixelChangeJournal('Пиксели Meta', [], [META_A])).toEqual({
    action: 'Поменял "Пиксели Meta"',
    changes: [{ field: 'Пиксели Meta', lists: { before: [], after: [META_A] } }],
  })
  expect(pixelChangeJournal('Пиксели Meta', [META_A, META_B], [META_B, META_A])).toBeNull()
  expect(formatSettingValue([])).toBe('пусто')
})
