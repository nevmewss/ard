import { expect, test } from 'vitest'
import { cabinetSource, canonicalSource, giftVolume, legacySources } from '../src/cabinet.ts'

test('CB-9 gift volume is 5 ml up to 500 inclusive, 10 ml up to 900 inclusive, 100 ml above', () => {
  expect(giftVolume(500)).toBe(5)
  expect(giftVolume(500.5)).toBe(10)
  expect(giftVolume(900)).toBe(10)
  expect(giftVolume(900.01)).toBe(100)
})

test('EVELIN orders go to OpenCart as EVELIN since 09.12, the earlier ones under Stella count as EVELIN and are asked under it', () => {
  expect(cabinetSource('stella')).toBe('EVELIN')
  expect(canonicalSource('Stella')).toBe('EVELIN')
  expect(legacySources('EVELIN')).toEqual(['Stella'])
  expect(legacySources('EMILORA')).toEqual(['Parfumer-Gel'])
  expect(legacySources('Lux-Parfum')).toEqual([])
})
