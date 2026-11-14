export type AdminProductSite = {
  site: string
  price: number
  inTicker?: true
}

export type AdminProductRow = {
  sku: string
  title: string
  section: string
  brand: string
  volumeMl: number | null
  image: string | null
  isTop: boolean
  sites: AdminProductSite[]
}

export type AdminSection = { slug: string; title: string }

export type AdminProductsResponse =
  { products: AdminProductRow[]; sections: AdminSection[] } | { error: 'unauthorized' } | { error: 'not_found' }

export type AdminPriceProblem = {
  site: string
  problem: 'nonPositive'
  price: number
}

export type AdminListSaveResponse =
  | { products: AdminProductRow[] }
  | { error: 'invalid_request' }
  | { error: 'invalid_edits'; sku: string }
  | { error: 'invalid_prices'; products: { sku: string; problems: AdminPriceProblem[] }[] }
  | { error: 'unauthorized' }
