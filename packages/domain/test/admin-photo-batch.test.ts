import { describe, expect, test } from 'vitest'
import { matchPhotoFiles, photoBatchAction, skuFromFileName } from '../src/admin-photo-batch.ts'

const SKUS = Object.freeze(['2', '0013', '013', 'IMG 5'])

function skus(count: number): string[] {
  return Array.from({ length: count }, (_, index) => String(index + 1))
}

describe('skuFromFileName', () => {
  test.each([
    ['2.jpg', '2'],
    ['0013.webp', '0013'],
    [' 2 .PNG', '2'],
    ['2.jpg ', '2'],
    ['a.b.jpg', 'a.b'],
    ['IMG 5.jpg', 'IMG 5'],
    ['2', '2'],
    ['.jpg', ''],
  ])('PB-1 %j gives %j', (fileName, expected) => {
    expect(skuFromFileName(fileName)).toBe(expected)
  })
})

describe('matchPhotoFiles', () => {
  test('PB-2 PB-4 files naming active skus are found', () => {
    expect(matchPhotoFiles(['2.jpg', '0013.webp'], SKUS)).toEqual({
      rows: [
        { fileName: '2.jpg', sku: '2', problem: null },
        { fileName: '0013.webp', sku: '0013', problem: null },
      ],
      found: 2,
    })
  })

  test('PB-2 a sku is matched as a string, not as a number', () => {
    expect(matchPhotoFiles(['13.jpg', '0013.jpg', '013.jpg'], SKUS)).toEqual({
      rows: [
        { fileName: '13.jpg', sku: null, problem: 'notFound' },
        { fileName: '0013.jpg', sku: '0013', problem: null },
        { fileName: '013.jpg', sku: '013', problem: null },
      ],
      found: 2,
    })
  })

  test('PB-2 the match is case sensitive in the name and the extension case is ignored', () => {
    expect(matchPhotoFiles(['2.JPG', 'img 5.jpg', 'IMG 5.jpg'], SKUS)).toEqual({
      rows: [
        { fileName: '2.JPG', sku: '2', problem: null },
        { fileName: 'img 5.jpg', sku: null, problem: 'notFound' },
        { fileName: 'IMG 5.jpg', sku: 'IMG 5', problem: null },
      ],
      found: 2,
    })
  })

  test('PB-2 an empty name and a name without extension that names no sku are not found', () => {
    expect(matchPhotoFiles(['.jpg', 'readme', '2.jpg'], SKUS)).toEqual({
      rows: [
        { fileName: '.jpg', sku: null, problem: 'notFound' },
        { fileName: 'readme', sku: null, problem: 'notFound' },
        { fileName: '2.jpg', sku: '2', problem: null },
      ],
      found: 1,
    })
  })

  test('PB-3 PB-4 two files naming one sku are both duplicates, a third file is still found', () => {
    expect(matchPhotoFiles(['2.jpg', '2.png', '0013.jpg'], SKUS)).toEqual({
      rows: [
        { fileName: '2.jpg', sku: '2', problem: 'duplicate' },
        { fileName: '2.png', sku: '2', problem: 'duplicate' },
        { fileName: '0013.jpg', sku: '0013', problem: null },
      ],
      found: 1,
    })
  })

  test('PB-3 two files with the same full name are duplicates and nothing is found', () => {
    expect(matchPhotoFiles(['2.jpg', '2.jpg'], SKUS)).toEqual({
      rows: [
        { fileName: '2.jpg', sku: '2', problem: 'duplicate' },
        { fileName: '2.jpg', sku: '2', problem: 'duplicate' },
      ],
      found: 0,
    })
  })

  test('PB-3 two files naming a sku that is not in the list are not found, not duplicates', () => {
    expect(matchPhotoFiles(['x.jpg', 'x.png'], SKUS)).toEqual({
      rows: [
        { fileName: 'x.jpg', sku: null, problem: 'notFound' },
        { fileName: 'x.png', sku: null, problem: 'notFound' },
      ],
      found: 0,
    })
  })

  test('PB-2 skus given as a Set are accepted', () => {
    expect(matchPhotoFiles(['2.jpg'], new Set(['2']))).toEqual({
      rows: [{ fileName: '2.jpg', sku: '2', problem: null }],
      found: 1,
    })
  })
})

describe('photoBatchAction', () => {
  test.each([
    [['2'], false, 'Заменил фото пачкой, товар 2'],
    [['2', '210', '0210'], false, 'Заменил фото пачкой, товары 2, 210, 0210'],
    [['2', '210', '0210', '3'], true, 'Вернул фото пачкой, 4 товара'],
    [skus(5), false, 'Заменил фото пачкой, 5 товаров'],
    [skus(21), false, 'Заменил фото пачкой, 21 товар'],
    [skus(11), true, 'Вернул фото пачкой, 11 товаров'],
  ])('PB-5 skus %j, undo %j gives %j', (list, undo, expected) => {
    expect(photoBatchAction(list, undo)).toBe(expected)
  })
})
