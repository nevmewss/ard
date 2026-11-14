import { productsWord, type EditableProduct, type ListEdit } from './admin-list-edit.ts'
import { isPriceOutlier, priceProblem } from './admin-price.ts'

export type ShiftAction = 'minus' | 'plus' | 'minusPercent' | 'plusPercent'

export type WizardOptions = { site: string; action: ShiftAction; amount: number }

export type WizardRow = {
  sku: string
  before: number
  after: number
  changed: boolean
  problem: 'nonPositive' | null
  warning: boolean
}

export type WizardNote = { action: ShiftAction; amount: number; group: string; undo: boolean }

export function shiftPrice(value: number, action: ShiftAction, amount: number): number {
  if (action === 'minus') {
    return value - amount
  }
  if (action === 'plus') {
    return value + amount
  }
  return Math.round((value * (action === 'plusPercent' ? 100 + amount : 100 - amount)) / 100)
}

export function wizardPlan(
  products: (EditableProduct & { section: string })[],
  options: WizardOptions,
  medians: Record<string, number>
): { rows: WizardRow[]; edits: ListEdit[] } {
  const rows = products.map(product => {
    const before = product.sites.find(item => item.site === options.site)!.price
    const after = shiftPrice(before, options.action, options.amount)
    const changed = after !== before
    const median = medians[product.section]
    return {
      sku: product.sku,
      before,
      after,
      changed,
      problem: changed ? priceProblem(after) : null,
      warning: changed && isPriceOutlier(after, median) && !isPriceOutlier(before, median),
    }
  })
  const ordered = [...rows.filter(row => row.problem), ...rows.filter(row => !row.problem)]
  const edits = ordered
    .filter(row => row.changed)
    .map((row): ListEdit => ({ sku: row.sku, site: options.site, field: 'price', value: row.after }))
  return { rows: ordered, edits }
}

export function wizardUndo(products: EditableProduct[], edits: ListEdit[]): ListEdit[] {
  return edits.flatMap((edit): ListEdit[] => {
    if (edit.site === null || edit.field !== 'price') {
      return []
    }
    const site = products.find(product => product.sku === edit.sku)?.sites.find(item => item.site === edit.site)
    return site ? [{ sku: edit.sku, site: edit.site, field: 'price', value: site.price }] : []
  })
}

export function wizardAction(note: WizardNote, count: number): string {
  const direction = note.action === 'minus' || note.action === 'minusPercent' ? 'дешевле' : 'дороже'
  const unit = note.action === 'minus' || note.action === 'plus' ? 'грн' : '%'
  const what = `цена ${direction} на ${note.amount} ${unit}, ${note.group}, ${count} ${productsWord(count)}`
  return note.undo ? `Вернул мастер цен (отмена - ${what})` : `Мастер цен - ${what}`
}
