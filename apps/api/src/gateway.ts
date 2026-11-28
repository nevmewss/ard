import type { OpencartState } from '@limans/contracts/admin-orders'
import { env } from './env.ts'

export type GatewayResult =
  { ok: true; orderNumber: string | null; tildaNumber: string | null; opencart: OpencartState } | { ok: false }

function parseAnswer(text: string): Record<string, unknown> | null {
  try {
    const answer: unknown = JSON.parse(text)
    return typeof answer === 'object' && answer !== null ? (answer as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function numberOf(answer: Record<string, unknown> | null, field: 'orderNumber' | 'tildaNumber'): string | null {
  const value = answer?.[field]
  if (typeof value === 'number') {
    return String(value)
  }
  return typeof value === 'string' && value ? value : null
}

function opencartOf(answer: Record<string, unknown> | null, sentBody: Record<string, unknown>): OpencartState {
  const opencart = answer?.opencart
  if (typeof opencart !== 'object' || opencart === null) {
    return sentBody.env === 'test' ? 'test' : 'unknown'
  }
  const { ok, orderId, skipped } = opencart as Record<string, unknown>
  if (ok === true && orderId) {
    return 'created'
  }
  if (skipped === true) {
    return answer?.test === true ? 'test' : 'skipped'
  }
  return 'failed'
}

export async function sendToGateway(body: Record<string, unknown>): Promise<GatewayResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), env.GATEWAY_TIMEOUT_MS)
  try {
    const sentBody = env.GATEWAY_LIVE ? body : { ...body, env: 'test' }
    const response = await fetch(env.GATEWAY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sentBody),
      signal: controller.signal,
    })
    const answer = parseAnswer(await response.text())
    if (!response.ok || answer?.ok === false) {
      return { ok: false }
    }
    return {
      ok: true,
      orderNumber: numberOf(answer, 'orderNumber'),
      tildaNumber: numberOf(answer, 'tildaNumber'),
      opencart: opencartOf(answer, sentBody),
    }
  } catch {
    return { ok: false }
  } finally {
    clearTimeout(timer)
  }
}
