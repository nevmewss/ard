export type AdminCardSite = {
  site: string
  price: number
  photo: string | null
}

export type AdminCard = {
  sku: string
  title: string
  section: string
  brand: string
  aromaGroups: string[]
  collections: string[]
  descriptionHtml: string
  isTop: boolean
  photo: string | null
  sites: AdminCardSite[]
}

export type AdminCardOptions = {
  sections: { slug: string; title: string }[]
  brands: string[]
  aromaGroups: string[]
  collections: { slug: string; title: string }[]
  sectionMedians: Record<string, Record<string, number>>
}

export type AdminCardSiteUpdate = {
  site: string
  price: number
  photo?: string | null
}

export type AdminCardUpdate = {
  sku: string
  title: string
  section: string
  brand: string
  aromaGroups: string[]
  collections?: string[]
  descriptionHtml: string
  isTop: boolean
  photo?: string | null
  sites: AdminCardSiteUpdate[]
}

export type AdminCardField =
  'sku' | 'title' | 'section' | 'brand' | 'aromaGroups' | 'collections' | 'sites' | 'prices' | 'photo'

export type AdminCardResponse =
  { product: AdminCard; options: AdminCardOptions } | { error: 'unauthorized' } | { error: 'not_found' }

export type AdminCardSaveResponse =
  | { product: AdminCard }
  | { error: 'invalid_request' }
  | { error: 'invalid_card'; field: AdminCardField }
  | { error: 'sku_taken'; title: string }
  | { error: 'not_in_opencart' }
  | { error: 'unauthorized' }
  | { error: 'not_found' }

export type AdminCardDeleteResponse = { ok: true } | { error: 'unauthorized' } | { error: 'not_found' }

export type AdminOpencartResponse = { known: boolean | null } | { error: 'invalid_request' } | { error: 'unauthorized' }
