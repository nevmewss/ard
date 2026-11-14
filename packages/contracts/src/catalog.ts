import type { SettingKey, SettingValue } from '@limans/domain/site-settings'

export type CatalogSection = {
  slug: string
  title: string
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
  products: CatalogProduct[]
  hits: string[]
  novelties?: string[]
  settings: Partial<Record<SettingKey, SettingValue>>
}
