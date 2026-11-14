import type {
  SuperSaleChange,
  SuperSaleProblem,
  SuperSaleProduct,
  SuperSaleResponse,
} from '@limans/contracts/admin-super-sale'

export type SuperSaleSaved =
  { products: SuperSaleProduct[] } | { problems: { sku: string; problem: SuperSaleProblem }[] } | null

type SuperSaleErrorBody = { error?: string; problems?: { sku: string; problem: SuperSaleProblem }[] }

export function useAdminSuperSale() {
  const api = useAdminApi()

  // null: the site has no super sale
  async function load(site: string): Promise<SuperSaleProduct[] | null> {
    try {
      const response = await api<SuperSaleResponse>('/super-sale', { query: { site } })
      return 'products' in response ? response.products : null
    } catch (error) {
      if (apiErrorBody<SuperSaleErrorBody>(error)?.error === 'no_super_sale') {
        return null
      }
      throw error
    }
  }

  async function save(site: string, changes: SuperSaleChange[]): Promise<SuperSaleSaved> {
    try {
      const response = await api<SuperSaleResponse>('/super-sale', { method: 'PUT', body: { site, changes } })
      return 'products' in response ? { products: response.products } : null
    } catch (error) {
      const body = apiErrorBody<SuperSaleErrorBody>(error)
      return body?.error === 'invalid_sale' && body.problems ? { problems: body.problems } : null
    }
  }

  return { load, save }
}
