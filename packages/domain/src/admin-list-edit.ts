export type ListEdit =
  | { sku: string; site: string; field: 'price'; value: number }
  | { sku: string; site: string; field: 'inTicker'; value: boolean }
  | { sku: string; site: null; field: 'isTop'; value: boolean }

export type EditableSite = { site: string; price: number; inTicker?: boolean }

export type EditableProduct = { sku: string; title: string; isTop: boolean; sites: EditableSite[] }

export type ListJournalEntry = {
  scope: string
  action: string
  products: { sku: string; title: string; changes: { field: string; before: string; after: string }[] }[]
}

type Field = ListEdit['field']

const COMMON_SCOPE = 'common'
const FIELDS: Field[] = ['price', 'isTop', 'inTicker']
const FIELD_NAMES: Record<Field, string> = { price: 'цена', isTop: 'топ', inTicker: 'в ленте' }

export function applyListEdits<T extends EditableProduct>(product: T, edits: ListEdit[]): T {
  const next: T = { ...product, sites: product.sites.map(site => ({ ...site })) }
  for (const edit of edits.filter(item => item.sku === product.sku)) {
    if (edit.site === null) {
      next.isTop = edit.value
      continue
    }
    const site = next.sites.find(item => item.site === edit.site)
    if (site && edit.field === 'inTicker') {
      site.inTicker = edit.value
    } else if (site && edit.field === 'price') {
      site.price = edit.value
    }
  }
  return next
}

function valueText(value: number | boolean): string {
  return typeof value === 'boolean' ? (value ? 'да' : 'нет') : String(value)
}

function storedValue(product: EditableProduct, scope: string, field: Field): number | boolean | undefined {
  if (scope === COMMON_SCOPE) {
    return product.isTop
  }
  const site = product.sites.find(item => item.site === scope)
  return field === 'inTicker' ? (site?.inTicker ?? false) : site?.price
}

export function productsWord(count: number): string {
  const tens = count % 100
  const ones = count % 10
  if (tens >= 11 && tens <= 14) {
    return 'товаров'
  }
  if (ones === 1) {
    return 'товар'
  }
  return ones >= 2 && ones <= 4 ? 'товара' : 'товаров'
}

function fieldsText(fields: Set<string>): string {
  const parts: string[] = []
  if (fields.has('цена')) {
    parts.push('цену')
  }
  if (fields.has('топ')) {
    parts.push('топ')
  }
  if (fields.has('в ленте')) {
    parts.push('ленту')
  }
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} и ${parts.at(-1)}` : parts.join('')
}

function productsText(skus: string[]): string {
  if (skus.length > 3) {
    return `${skus.length} ${productsWord(skus.length)}`
  }
  return `${skus.length === 1 ? 'товар' : 'товары'} ${skus.join(', ')}`
}

export function listEditJournal(
  before: EditableProduct[],
  after: EditableProduct[],
  edits: ListEdit[]
): ListJournalEntry[] {
  const scopes = [
    ...new Set([
      ...(edits.some(edit => edit.site === null) ? [COMMON_SCOPE] : []),
      ...edits.flatMap(edit => (edit.site === null ? [] : [edit.site])),
    ]),
  ]
  return scopes.flatMap(scope => {
    const scoped = edits.filter(edit => (edit.site ?? COMMON_SCOPE) === scope)
    const skus = [...new Set(scoped.map(edit => edit.sku))]
    const products = skus.flatMap(sku => {
      const was = before.find(product => product.sku === sku)
      const now = after.find(product => product.sku === sku)
      if (!was || !now) {
        return []
      }
      const edited = new Set(scoped.filter(edit => edit.sku === sku).map(edit => edit.field))
      const changes = FIELDS.filter(
        field => edited.has(field) && storedValue(was, scope, field) !== storedValue(now, scope, field)
      ).map(field => ({
        field: FIELD_NAMES[field],
        before: valueText(storedValue(was, scope, field)!),
        after: valueText(storedValue(now, scope, field)!),
      }))
      return changes.length ? [{ sku, title: now.title, changes }] : []
    })
    if (!products.length) {
      return []
    }
    const fields = new Set(products.flatMap(product => product.changes.map(change => change.field)))
    return [
      {
        scope,
        action: `Поменял ${fieldsText(fields)}, ${productsText(products.map(product => product.sku))}`,
        products,
      },
    ]
  })
}
