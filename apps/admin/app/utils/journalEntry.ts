import type { JournalEntry, JournalProduct } from '@limans/contracts/admin-journal'

export function mentionsSku(product: JournalProduct, sku: string): boolean {
  return product.sku === sku || product.changes.some(change => change.field === 'артикул' && change.before === sku)
}

export function hasDetails(entry: JournalEntry): boolean {
  return (
    entry.changes.length > 0 || entry.products.length > 3 || entry.products.some(product => product.changes.length > 0)
  )
}
