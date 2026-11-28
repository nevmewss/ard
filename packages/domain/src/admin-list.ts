import { normalizeSearchText } from './search.ts'

export type AdminListProduct = {
  sku: string
  title: string
  brand: string
  section: string
  isTop: boolean
}

export type AdminListFilters = {
  section: string | null
  query: string
  topOnly: boolean
  outOfStockOnly: boolean
}

export type AdminListStock = Record<string, { state: 'inStock' | 'out' | 'disabled' }> | null

function matchesQuery(product: AdminListProduct, needle: string): boolean {
  return [product.title, product.brand, product.sku].some(field => normalizeSearchText(field).includes(needle))
}

export function hiddenByStock(product: Pick<AdminListProduct, 'sku'>, stock: AdminListStock): boolean {
  const state = stock?.[product.sku]?.state
  return state === 'out' || state === 'disabled'
}

export function filterAdminList<T extends AdminListProduct>(
  products: T[],
  filters: AdminListFilters,
  stock: AdminListStock
): T[] {
  const needle = normalizeSearchText(filters.query)
  return products.filter(
    product =>
      (filters.section === null || product.section === filters.section) &&
      (!needle || matchesQuery(product, needle)) &&
      (!filters.topOnly || product.isTop) &&
      (!filters.outOfStockOnly || hiddenByStock(product, stock))
  )
}

function withoutLeadingZeros(digits: string): string {
  return digits.replace(/^0+/, '')
}

export function sortAdminList<T extends Pick<AdminListProduct, 'sku'>>(products: T[], query: string): T[] {
  const digits = normalizeSearchText(query).replace(/^№/, '')

  if (!/^\d+$/.test(digits)) {
    return products
  }

  const number = withoutLeadingZeros(digits)
  const rank = (sku: string) => {
    if (sku === digits) {
      return 0
    }
    if (withoutLeadingZeros(sku) === number) {
      return 1
    }
    return sku.includes(digits) ? 2 : 3
  }

  return products
    .map(product => ({ product, rank: rank(product.sku) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ product }) => product)
}
