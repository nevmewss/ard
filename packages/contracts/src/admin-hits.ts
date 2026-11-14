export type AdminHitsOrder = string[]

export type AdminHitsRequest = { hits: string[] }

export type AdminHitsResponse =
  { hits: AdminHitsOrder } | { error: 'invalid_request' } | { error: 'unauthorized' } | { error: 'not_found' }
