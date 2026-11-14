export type JournalChange = {
  scope?: string
  field: string
  before?: string
  after?: string
  lists?: { before: string[]; after: string[] }
}

export type JournalProduct = { sku: string; title: string; changes: JournalChange[] }

export type JournalEntry = {
  id: number
  at: string
  login: string
  name: string
  action: string
  scope: 'none' | 'common' | 'site'
  site: string | null
  products: JournalProduct[]
  changes: JournalChange[]
}

export type JournalResponse =
  | { entries: JournalEntry[]; total: number; pageSize: number }
  | { error: 'invalid_request' }
  | { error: 'unauthorized' }
  | { error: 'owners_only' }
  | { error: 'not_found' }

export type AdminSite = { slug: string; title: string }

export type AdminSitesResponse = { sites: AdminSite[] } | { error: 'unauthorized' } | { error: 'not_found' }
