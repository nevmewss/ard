import type { SettingKey, SettingValue } from '@limans/domain/site-settings'

export type CatalogSection = {
  slug: string
  title: string
  // a combined section: no product has it as its own section, it shows the products of these sections
  parts?: string[]
}

export type CatalogCollection = {
  slug: string
  title: string
}

export type CatalogTile = {
  key: string
  image: string | null
  priceText: string
}

// a tile of the bottom menu of a site whose sections are switched in the admin
export type CatalogMenuItem = {
  section: string
  title: string
  volume: string
  note: string
  pageTitle: string
}

export type Gender = 'women' | 'men' | 'unisex'

export type CatalogProduct = {
  sku: string
  section: string
  volumeMl: number | null
  title: string
  brand: string
  descriptionHtml: string
  price: number
  salePrice?: number
  isTop: boolean
  inTicker?: true
  collections?: string[]
  aromaGroups: string[]
  gender?: Gender
  image: { original: string; small: string; width: number; height: number }
}

export type CatalogResponse = {
  sections: CatalogSection[]
  collections?: CatalogCollection[]
  tiles?: CatalogTile[]
  menu?: CatalogMenuItem[] // only at a site with sections in the admin, in its order, only sections with products
  products: CatalogProduct[]
  hits: string[]
  novelties?: string[]
  settings: Partial<Record<SettingKey, SettingValue>>
}
