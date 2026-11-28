import type {
  AdminCard,
  AdminCardDeleteResponse,
  AdminCardField,
  AdminCardOptions,
  AdminCardResponse,
  AdminCardSite,
  AdminCardSaveResponse,
  AdminCardUpdate,
  AdminOpencartResponse,
} from '@limans/contracts/admin-product-card'
import type { AdminProductRow, AdminProductsResponse } from '@limans/contracts/admin-products'

export type CardDraft = Omit<AdminCard, 'sites'> & {
  sites: (Omit<AdminCardSite, 'price'> & { price: number | null })[]
}
export type ProductCardLoaded = { product: CardDraft; options: AdminCardOptions; sources?: AdminProductRow[] }
export type ProductCardSaved =
  { product: AdminCard } | { field: AdminCardField } | { takenBy: string } | { notInOpencart: true } | null
export type ProductCardRemoved = 'removed' | 'gone' | 'failed'

export function useProductCard() {
  const api = useAdminApi()
  const sitesStore = useSitesStore()

  async function load(sku: string): Promise<ProductCardLoaded | null> {
    try {
      const response = await api<AdminCardResponse>(`/products/${encodeURIComponent(sku)}`)
      return 'product' in response ? response : null
    } catch (error) {
      if (apiErrorBody<{ error?: string }>(error)?.error === 'not_found') {
        return null
      }
      throw error
    }
  }

  function emptyCard(): CardDraft {
    return {
      sku: '',
      title: '',
      section: '',
      brand: '',
      aromaGroups: [],
      collections: [],
      descriptionHtml: '',
      isTop: false,
      photo: null,
      sites: sitesStore.sites.map(site => ({
        site: site.slug,
        price: null,
        photo: null,
      })),
    }
  }

  async function loadNew(): Promise<ProductCardLoaded | null> {
    const list = await api<AdminProductsResponse>('/products')
    const first = 'products' in list ? list.products[0] : undefined
    const card = first ? await load(first.sku) : null
    return card && 'products' in list ? { product: emptyCard(), options: card.options, sources: list.products } : null
  }

  async function submit(path: string, method: 'PATCH' | 'POST', body: AdminCardUpdate): Promise<ProductCardSaved> {
    try {
      const response = await api<AdminCardSaveResponse>(path, { method, body })
      return 'product' in response ? { product: response.product } : null
    } catch (error) {
      const problem = apiErrorBody<AdminCardSaveResponse>(error)
      if (problem && 'error' in problem && problem.error === 'sku_taken') {
        return { takenBy: problem.title }
      }
      if (problem && 'error' in problem && problem.error === 'not_in_opencart') {
        return { notInOpencart: true }
      }
      return problem && 'field' in problem ? { field: problem.field } : null
    }
  }

  function save(sku: string, body: AdminCardUpdate) {
    return submit(`/products/${encodeURIComponent(sku)}`, 'PATCH', body)
  }

  function create(body: AdminCardUpdate) {
    return submit('/products', 'POST', body)
  }

  async function remove(sku: string): Promise<ProductCardRemoved> {
    try {
      const response = await api<AdminCardDeleteResponse>(`/products/${encodeURIComponent(sku)}`, {
        method: 'DELETE',
      })
      return 'ok' in response ? 'removed' : 'failed'
    } catch (error) {
      return apiErrorBody<{ error?: string }>(error)?.error === 'not_found' ? 'gone' : 'failed'
    }
  }

  async function isKnownInOpencart(sku: string): Promise<boolean | null> {
    try {
      const response = await api<AdminOpencartResponse>('/opencart', { query: { sku } })
      return 'known' in response ? response.known : null
    } catch {
      return null
    }
  }

  return { load, loadNew, save, create, remove, isKnownInOpencart }
}
