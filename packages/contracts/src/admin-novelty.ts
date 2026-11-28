export type NoveltyProduct = {
  sku: string
  title: string
}

export type NoveltySite = {
  site: string
  products: NoveltyProduct[]
}

export type NoveltyRequest = { site: string; skus: string[] }

export type NoveltyResponse =
  | { sites: NoveltySite[] }
  | { error: 'invalid_request' }
  | { error: 'invalid_novelty'; unknown: string[] }
  | { error: 'no_novelty' }
  | { error: 'unauthorized' }
  | { error: 'not_found' }
