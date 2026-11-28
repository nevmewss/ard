import { describe, expect, test } from 'vitest'
import { photoPath, photoPathBelongs, safeSkuPart } from '../src/admin-photo-path.ts'

describe('safeSkuPart', () => {
  test.each([
    ['0074', '0074'],
    ['PU.a/b-1_', 'PUab1'],
    ['../..', ''],
    ['Арт7', '7'],
  ])('PP-1 %j gives %j', (sku, expected) => {
    expect(safeSkuPart(sku)).toBe(expected)
  })
})

describe('photoPath', () => {
  test.each([
    ['0074', 12, null, '0074-12-a1b2c3d4e5f6.webp'],
    ['0074', 12, 's-one', 's-one/0074-12-a1b2c3d4e5f6.webp'],
    ['../a b.c', 5, null, 'abc-5-a1b2c3d4e5f6.webp'],
    ['--', 5, null, '5-a1b2c3d4e5f6.webp'],
  ])('PP-2 sku %j, product %j, site %j gives %j', (sku, productId, site, expected) => {
    expect(photoPath({ sku, productId, site, hash: 'a1b2c3d4e5f6' })).toBe(expected)
  })
})

describe('photoPathBelongs', () => {
  test.each([
    ['0074-12-a1b2c3d4e5f6.webp', null, '0074', true],
    ['0074-12.jpg', null, '0074', true],
    ['12-a1b2c3d4e5f6.webp', null, '0074', true],
    ['s-one/0074-12.webp', 's-one', '0074', true],
    ['s-one/0074-12-a1b2c3d4e5f6.webp', 's-one', '0074', true],
    ['a.b/0074-12.webp', 'a.b', '0074', true],
    ['axb/0074-12.webp', 'a.b', '0074', false],
    ['0074-13-a1b2c3d4e5f6.webp', null, '0074', false],
    ['0074-112.jpg', null, '0074', false],
    ['s-one/0074-12.webp', null, '0074', false],
    ['0074-12.webp', 's-one', '0074', false],
    ['other/0074-12.webp', 's-one', '0074', false],
    ['s-one/x/0074-12.webp', 's-one', '0074', false],
    ['../0074-12.webp', null, '0074', false],
    ['00-74-12.jpg', null, '0074', false],
    ['-12-a1b2c3d4e5f6.webp', null, '0074', false],
    ['0074-12-A1B2C3D4E5F6.webp', null, '0074', false],
    ['0074-12-a1b2c3.webp', null, '0074', false],
    ['0074-12.gif', null, '0074', false],
    ['0074.jpg', null, '0074', true],
    ['s-one/0074.webp', 's-one', '0074', true],
    ['0074.webp', 's-one', '0074', false],
    ['0075.jpg', null, '0074', false],
    ['074.jpg', null, '0074', false],
    ['0074.gif', null, '0074', false],
    ['a-b.jpg', null, 'a-b', false],
    ['..jpg', null, '.', false],
  ])('PP-3 path %j on side %j for sku %j gives %j', (path, site, sku, expected) => {
    expect(photoPathBelongs(path, { sku, productId: 12, site })).toBe(expected)
  })
})
