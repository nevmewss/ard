import type { AdminProductRow } from '@limans/contracts/admin-products'
import type { ListEdit } from '@limans/domain/admin-list-edit'

export type ListField = ListEdit['field']

export type PendingEdits = Map<string, ListEdit>

export function listEditKey(edit: Pick<ListEdit, 'sku' | 'site' | 'field'>): string {
  return `${edit.site ?? 'common'}:${edit.field}:${edit.sku}`
}

export function normalizeListEdit(row: AdminProductRow, edit: ListEdit): ListEdit | null {
  if (edit.field === 'isTop') {
    return row.isTop === edit.value ? null : edit
  }
  const site = row.sites.find(item => item.site === edit.site)
  return site && (edit.field === 'inTicker' ? site.inTicker === true : site.price) !== edit.value ? edit : null
}
