export type LeadResponse =
  | { ok: true }
  | { error: 'X-Site header is missing' }
  | { error: 'X-Gateway-Project header is missing' }
  | { error: 'invalid_lead'; fields: string[] }
  | { error: `Unknown site ${string}` }
  | { error: 'too_many_requests' }
  | { error: 'client_ip_missing' }
  | { error: 'gateway_failed' }
