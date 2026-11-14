import type { AdminListSaveResponse, AdminPriceProblem, AdminProductRow } from '@limans/contracts/admin-products'
import type { ListEdit } from '@limans/domain/admin-list-edit'
import type { WizardNote } from '@limans/domain/admin-price-wizard'

export type ProductListSaved =
  | { products: AdminProductRow[] }
  | { problems: { sku: string; problems: AdminPriceProblem[] }[] }
  | { failure: 'invalid_edits'; sku: string }
  | { failure: 'invalid_request' }
  | null

export function useProductListSave() {
  const api = useAdminApi()

  async function save(edits: ListEdit[], wizard?: WizardNote): Promise<ProductListSaved> {
    try {
      const response = await api<AdminListSaveResponse>('/products', { method: 'PATCH', body: { edits, wizard } })
      return 'error' in response ? null : { products: response.products }
    } catch (error) {
      const body = apiErrorBody<AdminListSaveResponse>(error)
      if (body && 'error' in body) {
        if (body.error === 'invalid_prices') {
          return { problems: body.products }
        }
        if (body.error === 'invalid_edits') {
          return { failure: 'invalid_edits', sku: body.sku }
        }
        if (body.error === 'invalid_request') {
          return { failure: 'invalid_request' }
        }
      }
      return null
    }
  }

  return { save }
}
