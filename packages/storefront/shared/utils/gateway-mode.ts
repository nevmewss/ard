export type GatewayMode = 'live' | 'test'

export function gatewayMode(value: unknown): GatewayMode {
  return value === 'live' ? 'live' : 'test'
}
