export type SuperSaleProduct = {
  sku: string
  title: string
  price: number
  salePrice: number
  active: boolean
}

export type SuperSaleChange = { sku: string; salePrice: number | null }

export type SuperSaleProblem = 'unknown_product' | 'type' | 'not_positive' | 'not_below_price'

export type SuperSaleRequest = { site: string; changes: SuperSaleChange[] }

export type SuperSaleResponse =
  | { products: SuperSaleProduct[] }
  | { error: 'invalid_request' }
  | { error: 'invalid_sale'; problems: { sku: string; problem: SuperSaleProblem }[] }
  | { error: 'no_super_sale' }
  | { error: 'unauthorized' }
  | { error: 'not_found' }
