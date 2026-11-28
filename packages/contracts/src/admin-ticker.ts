export type AdminTickerSwitch = { site: string; enabled: boolean }

export type AdminTickerResponse =
  { sites: AdminTickerSwitch[] } | { error: 'invalid_request' } | { error: 'unauthorized' } | { error: 'not_found' }
