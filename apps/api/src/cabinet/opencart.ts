import { legacySources } from '@limans/domain/cabinet'
import { z } from 'zod'
import { env } from '../env.ts'

const TIMEOUT_MS = 10_000

const orderSchema = z.object({
  number: z.coerce.string(),
  source: z.string(),
  date: z.string(),
  total: z.coerce.number(),
  status_id: z.coerce.number().int(),
  payment_code: z
    .string()
    .nullish()
    .transform(value => value ?? ''),
  is_paid: z.boolean(),
  fop_discount: z.coerce.number().default(0),
  firstname: z
    .string()
    .nullish()
    .transform(value => value ?? ''),
  lastname: z
    .string()
    .nullish()
    .transform(value => value ?? ''),
  ttn: z
    .string()
    .nullish()
    .transform(value => value ?? ''),
  totals: z
    .array(z.object({ code: z.string(), title: z.string(), value: z.coerce.number() }))
    .nullish()
    .transform(value => value ?? []),
  items: z
    .array(
      z.object({
        model: z.coerce.string(),
        name: z.string(),
        quantity: z.coerce.number().int(),
        price: z.coerce.number(),
      })
    )
    .default([]),
})

const ordersSchema = z.object({ orders: z.array(orderSchema) })
const statusSchema = z.object({
  order: z.object({ status_id: z.coerce.number().int(), total: z.coerce.number().nullish() }),
})
const confirmationSchema = z.object({ order: orderSchema.extend({ confirmed: z.boolean() }) })
const loginSchema = z.object({ token: z.string().min(1) })

export type OpencartOrder = z.infer<typeof orderSchema>

type Answer = { kind: 'ok'; body: unknown } | { kind: 'refused'; status: number } | { kind: 'down' }

async function call(path: string, init: { method: 'GET' | 'POST'; body?: unknown; token?: string }): Promise<Answer> {
  try {
    const response = await fetch(`${env.OPENCART_ACCOUNT_URL}/${path}`, {
      method: init.method,
      headers: {
        'Content-Type': 'application/json',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : { 'X-Api-Key': env.OPENCART_ACCOUNT_KEY ?? '' }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const text = await response.text()
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return { kind: 'down' }
    }
    if (typeof body !== 'object' || body === null) {
      return { kind: 'down' }
    }
    if ('error' in body || !response.ok || ('success' in body && body.success === false)) {
      // the text of OpenCart stays in our log, the buyer only ever sees our two codes
      console.error(`OpenCart account ${path} refused`, response.status, 'error' in body ? body.error : '')
      return response.status >= 500 ? { kind: 'down' } : { kind: 'refused', status: response.status }
    }
    return { kind: 'ok', body }
  } catch (error) {
    console.error(`OpenCart account ${path} unreachable`, error instanceof Error ? error.message : error)
    return { kind: 'down' }
  }
}

export async function requestCode(source: string, phone: string): Promise<'sent' | 'refused' | 'down'> {
  const answer = await call('code', { method: 'POST', body: { source, phone } })
  if (answer.kind === 'ok') {
    return 'sent'
  }
  return answer.kind === 'refused' ? 'refused' : 'down'
}

export async function loginWithCode(
  source: string,
  phone: string,
  code: string
): Promise<{ kind: 'ok'; token: string } | { kind: 'refused' } | { kind: 'down' }> {
  const answer = await call('login', { method: 'POST', body: { source, phone, code } })
  if (answer.kind === 'refused') {
    return { kind: 'refused' }
  }
  if (answer.kind === 'down') {
    return { kind: 'down' }
  }
  const parsed = loginSchema.safeParse(answer.body)
  return parsed.success ? { kind: 'ok', token: parsed.data.token } : { kind: 'down' }
}

export async function fetchOrders(
  token: string
): Promise<{ kind: 'ok'; orders: OpencartOrder[] } | { kind: 'token_dead' } | { kind: 'down' }> {
  const answer = await call('orders', { method: 'GET', token })
  if (answer.kind === 'refused') {
    return { kind: 'token_dead' }
  }
  if (answer.kind === 'down') {
    return { kind: 'down' }
  }
  const parsed = ordersSchema.safeParse(answer.body)
  if (!parsed.success) {
    console.error('OpenCart account orders did not match the contract', z.prettifyError(parsed.error))
    return { kind: 'down' }
  }
  return { kind: 'ok', orders: parsed.data.orders }
}

// a stopped key or a rate limit says nothing about the order or the link
function failureOf(answer: Exclude<Answer, { kind: 'ok' }>): { kind: 'refused' } | { kind: 'down' } {
  return answer.kind === 'refused' && ![401, 403, 429].includes(answer.status) ? { kind: 'refused' } : { kind: 'down' }
}

/**
 * OpenCart keeps an order under the source it came with: an EVELIN order made before 09.12 is a "Stella" one. A refusal
 * under the current name is asked again under the earlier ones, an answer or an outage stops there.
 */
async function withLegacy<T extends { kind: string }>(source: string, ask: (name: string) => Promise<T>): Promise<T> {
  let answer = await ask(source)
  for (const name of legacySources(source)) {
    if (answer.kind !== 'refused') {
      break
    }
    answer = await ask(name)
  }
  return answer
}

export const fetchStatus = (source: string, externalNumber: string) =>
  withLegacy(source, name => fetchSourceStatus(name, externalNumber))

async function fetchSourceStatus(
  source: string,
  externalNumber: string
): Promise<{ kind: 'ok'; statusId: number; total: number | null } | { kind: 'refused' } | { kind: 'down' }> {
  const answer = await call('status', {
    method: 'POST',
    body: { source, order_external_number: externalNumber },
  })
  if (answer.kind !== 'ok') {
    return failureOf(answer)
  }
  const parsed = statusSchema.safeParse(answer.body)
  if (!parsed.success) {
    console.error('OpenCart account status did not match the contract', z.prettifyError(parsed.error))
    return { kind: 'down' }
  }
  const { status_id: statusId, total } = parsed.data.order
  // the total is in whole hryvnias everywhere in the admin
  return { kind: 'ok', statusId, total: total === null || total === undefined ? null : Math.round(total) }
}

export type OpencartConfirmation = OpencartOrder & { confirmed: boolean }

async function tokenCall(
  path: 'confirmation' | 'confirm',
  source: string,
  token: string
): Promise<{ kind: 'ok'; order: OpencartConfirmation } | { kind: 'refused' } | { kind: 'down' }> {
  const answer = await call(path, { method: 'POST', body: { source, token } })
  if (answer.kind !== 'ok') {
    return failureOf(answer)
  }
  const parsed = confirmationSchema.safeParse(answer.body)
  if (!parsed.success) {
    console.error(`OpenCart account ${path} did not match the contract`, z.prettifyError(parsed.error))
    return { kind: 'down' }
  }
  return { kind: 'ok', order: parsed.data.order }
}

export const fetchConfirmation = (source: string, token: string) =>
  withLegacy(source, name => tokenCall('confirmation', name, token))

export const confirmOrder = (source: string, token: string) =>
  withLegacy(source, name => tokenCall('confirm', name, token))
