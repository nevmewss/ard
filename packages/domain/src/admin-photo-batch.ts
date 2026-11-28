import { productsWord } from './admin-list-edit.ts'

export type PhotoMatchRow = {
  fileName: string
  sku: string | null
  problem: 'notFound' | 'duplicate' | null
}

export function skuFromFileName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim()
}

export function matchPhotoFiles(fileNames: string[], skus: Iterable<string>): { rows: PhotoMatchRow[]; found: number } {
  const known = new Set(skus)
  const named = fileNames.map(fileName => {
    const sku = skuFromFileName(fileName)
    return { fileName, sku: known.has(sku) ? sku : null }
  })
  const counts = new Map<string, number>()
  for (const { sku } of named) {
    if (sku !== null) {
      counts.set(sku, (counts.get(sku) ?? 0) + 1)
    }
  }
  const rows = named.map(({ fileName, sku }): PhotoMatchRow => {
    if (sku === null) {
      return { fileName, sku, problem: 'notFound' }
    }
    return { fileName, sku, problem: counts.get(sku)! > 1 ? 'duplicate' : null }
  })
  return { rows, found: rows.filter(row => row.problem === null).length }
}

export function photoBatchAction(skus: string[], undo: boolean): string {
  const named =
    skus.length > 3
      ? `${skus.length} ${productsWord(skus.length)}`
      : `${skus.length === 1 ? 'товар' : 'товары'} ${skus.join(', ')}`
  return `${undo ? 'Вернул' : 'Заменил'} фото пачкой, ${named}`
}
