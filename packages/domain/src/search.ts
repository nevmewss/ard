import { displayTitle } from './title.ts'
import { volumeFromSku } from './volume.ts'

export type SearchableProduct = {
  sku: string
  section: string
  title: string
  brand: string
  aromaGroups: string[]
  descriptionHtml: string
}

const entities: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&lt;': '<',
  '&gt;': '>',
}

export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’ʼ‘`]/g, "'")
    .replace(/№\s+/g, '№')
    .replace(/\s+/g, ' ')
    .trim()
}

function htmlToText(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/&(nbsp|amp|quot|#39|lt|gt);/g, entity => entities[entity]!)
}

function searchFields(product: SearchableProduct): string[] {
  return [
    product.title,
    displayTitle(product.title),
    product.brand,
    product.sku,
    ...product.aromaGroups,
    htmlToText(product.descriptionHtml),
  ].map(normalizeSearchText)
}

export function searchProducts<T extends SearchableProduct>(products: T[], query: string): T[] {
  const needle = normalizeSearchText(query)

  if (!needle) {
    return []
  }

  return products.filter(product => searchFields(product).some(field => field.includes(needle)))
}

export function volumePair<T extends SearchableProduct>(product: T, products: T[]): T | null {
  const volume = volumeFromSku(product.sku)

  if (volume !== 5 && volume !== 10) {
    return null
  }

  const pairSku = volume === 5 ? `0${product.sku}` : product.sku.slice(1)

  return products.find(candidate => candidate.sku === pairSku) ?? null
}
