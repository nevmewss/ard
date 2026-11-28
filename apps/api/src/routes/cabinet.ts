import type {
  CabinetConfirmationResponse,
  CabinetConfirmResponse,
  CabinetError,
  CabinetGiftResponse,
  CabinetLine,
  CabinetMeResponse,
  CabinetOk,
  CabinetOrder,
  CabinetPlayResponse,
  CabinetStatusResponse,
  CabinetWin,
} from '@limans/contracts/cabinet'
import {
  averageCheck,
  cabinetPlates,
  cabinetTotalRows,
  cabinetSource,
  canonicalSource,
  giftVolume,
  isFinalStatus,
  phoneLast9,
  shownFopDiscount,
  statusGroup,
  type OwnOrderSums,
} from '@limans/domain/cabinet'
import { phoneDigits, isValidPhone } from '@limans/domain/phone'
import { volumeFromSku } from '@limans/domain/volume'
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { z } from 'zod'
import {
  confirmOrder,
  fetchConfirmation,
  fetchOrders,
  fetchStatus,
  loginWithCode,
  requestCode,
  type OpencartOrder,
} from '../cabinet/opencart.ts'
import {
  CABINET_COOKIE,
  clearCabinetCookie,
  refreshCabinetCookie,
  sessionFromCookie,
  setCabinetCookie,
} from '../cabinet/session-cookie.ts'
import {
  closeCabinetSession,
  closeCabinetSessionById,
  extendCabinetSession,
  openCabinetSession,
  type CabinetSession,
} from '../cabinet/sessions.ts'
import { currentWin, giftForOrder, receivedGifts, recordWin, type Win } from '../cabinet/wins.ts'
import { db } from '../db/client.ts'
import { images, orders, products } from '../db/schema.ts'
import { env } from '../env.ts'
import { siteFromHeader, type Site } from '../middleware/site.ts'

type CabinetEnv = { Variables: { site: Site; source: string } }

const phoneSchema = z.string().transform(phoneDigits).refine(isValidPhone)
const codeRequestSchema = z.object({ phone: phoneSchema })
const loginRequestSchema = z.object({ phone: phoneSchema, code: z.string() })
const linkTokenSchema = z.string().min(1).max(128)
const confirmRequestSchema = z.object({ token: linkTokenSchema })

const configured = createMiddleware<CabinetEnv>(async (c, next) => {
  const source = cabinetSource(c.get('site').slug)
  if (!env.OPENCART_ACCOUNT_KEY || !source) {
    return c.json({ error: 'cabinet_unavailable' } satisfies CabinetError, 503)
  }
  c.set('source', source)
  await next()
})

/** The order row a retry with this attemptId would update, so its gift counts as free for it. */
async function orderIdOfAttempt(siteId: number, attemptId: string): Promise<number | null> {
  const [saved] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.siteId, siteId), eq(orders.attemptId, attemptId)))
  return saved?.id ?? null
}

function winView(win: Win): CabinetWin {
  return { month: win.month, volumeMl: win.volumeMl, used: win.orderId !== null }
}

async function catalogOf(siteId: number, skus: string[]) {
  const found = new Map<string, { volumeMl: number | null; image: string | null }>()
  if (skus.length === 0) {
    return found
  }
  // An sku is unique only among active rows, so the active row goes last and its photo wins below.
  const rows = await db
    .select({ id: products.id, sku: products.sku })
    .from(products)
    .where(inArray(products.sku, skus))
    .orderBy(asc(products.isActive))
  if (rows.length === 0) {
    return found
  }
  const imageRows = await db
    .select({ productId: images.productId, siteId: images.siteId, path: images.path })
    .from(images)
    .where(
      and(
        inArray(
          images.productId,
          rows.map(row => row.id)
        ),
        or(eq(images.siteId, siteId), isNull(images.siteId))
      )
    )
  const imageOf = new Map<number, (typeof imageRows)[number]>()
  for (const image of imageRows) {
    if (image.siteId !== null || !imageOf.has(image.productId)) {
      imageOf.set(image.productId, image)
    }
  }
  for (const row of rows) {
    const image = imageOf.get(row.id)
    found.set(row.sku, {
      volumeMl: volumeFromSku(row.sku),
      image: image ? `/images/360/${image.path}` : (found.get(row.sku)?.image ?? null),
    })
  }
  return found
}

/** Our own sums by OpenCart order number: the gateway sends the full sum, so OpenCart knows our FOP discount only after the manager recalculates the order. */
async function ownOrderSums(siteId: number, numbers: string[]) {
  const found = new Map<string, OwnOrderSums>()
  if (numbers.length === 0) {
    return found
  }
  const rows = await db
    .select({ orderNumber: sql<string>`${orders.orderNumber}`, total: orders.total, fopDiscount: orders.fopDiscount })
    .from(orders)
    .where(and(eq(orders.siteId, siteId), inArray(orders.orderNumber, numbers)))
  for (const row of rows) {
    found.set(row.orderNumber, { total: row.total, fopDiscount: row.fopDiscount })
  }
  return found
}

async function viewContext(siteId: number, list: OpencartOrder[]) {
  const catalog = await catalogOf(siteId, [
    ...new Set(list.flatMap(order => order.items.map(item => item.model.trim()))),
  ])
  const own = await ownOrderSums(
    siteId,
    list.map(order => order.number)
  )
  return { catalog, own }
}

type ViewContext = Awaited<ReturnType<typeof viewContext>>

function viewOf(order: OpencartOrder, { catalog, own }: ViewContext): CabinetOrder {
  return {
    number: order.number,
    source: canonicalSource(order.source),
    date: order.date,
    total: order.total,
    statusId: order.status_id,
    statusGroup: statusGroup(order.status_id),
    isFinal: isFinalStatus(order.status_id),
    paymentCode: order.payment_code,
    isPaid: order.is_paid,
    fopDiscount: order.fop_discount,
    shownFopDiscount: shownFopDiscount(
      {
        paymentCode: order.payment_code,
        total: order.total,
        fopDiscount: order.fop_discount,
        statusId: order.status_id,
      },
      own.get(order.number) ?? null
    ),
    totals: cabinetTotalRows(order.totals, order.fop_discount),
    buyerName: `${order.firstname} ${order.lastname}`.trim(),
    ttn: order.ttn,
    lines: order.items.map((item): CabinetLine => ({
      sku: item.model,
      title: item.name,
      quantity: item.quantity,
      price: item.price,
      volumeMl: catalog.get(item.model.trim())?.volumeMl ?? null,
      image: catalog.get(item.model.trim())?.image ?? null,
    })),
  }
}

async function orderViews(siteId: number, list: OpencartOrder[]): Promise<CabinetOrder[]> {
  const context = await viewContext(siteId, list)
  return list.map(order => viewOf(order, context))
}

async function orderView(siteId: number, order: OpencartOrder): Promise<CabinetOrder> {
  return viewOf(order, await viewContext(siteId, [order]))
}

/** Newest first. The dates are "YYYY-MM-DD HH:MM:SS", so they sort as text. */
function newestFirst(orders: OpencartOrder[]): OpencartOrder[] {
  return orders.toSorted(
    (a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number, 'en', { numeric: true })
  )
}

type Loaded = { kind: 'ok'; orders: OpencartOrder[] } | { kind: 'unauthorized' } | { kind: 'down' }

/** Every /orders call extends the OpenCart token, so it extends our session too. Orders of the other sites never leave this function. */
async function loadOrders(session: CabinetSession, source: string): Promise<Loaded> {
  const answer = await fetchOrders(session.opencartToken)
  if (answer.kind === 'token_dead') {
    await closeCabinetSessionById(session.id)
    return { kind: 'unauthorized' }
  }
  if (answer.kind === 'down') {
    return { kind: 'down' }
  }
  await extendCabinetSession(session.id)
  return { kind: 'ok', orders: newestFirst(answer.orders.filter(order => canonicalSource(order.source) === source)) }
}

function sourceOrders(orders: OpencartOrder[]) {
  return orders.map(order => ({
    source: canonicalSource(order.source),
    total: order.total,
    statusId: order.status_id,
  }))
}

export const cabinetRoute = new Hono<CabinetEnv>()
  .use(siteFromHeader)
  .use(configured)
  .post('/code', async c => {
    const parsed = codeRequestSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies CabinetError, 400)
    }
    const answer = await requestCode(c.get('source'), `+38${parsed.data.phone}`)
    return answer === 'sent'
      ? c.json({ ok: true } satisfies CabinetOk)
      : c.json({ error: 'try_later' } satisfies CabinetError, 502)
  })
  .post('/login', async c => {
    const parsed = loginRequestSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies CabinetError, 400)
    }
    if (!/^\d{4}$/.test(parsed.data.code)) {
      return c.json({ error: 'wrong_code' } satisfies CabinetError, 401)
    }
    const answer = await loginWithCode(c.get('source'), `+38${parsed.data.phone}`, parsed.data.code)
    if (answer.kind === 'refused') {
      return c.json({ error: 'wrong_code' } satisfies CabinetError, 401)
    }
    if (answer.kind === 'down') {
      return c.json({ error: 'try_later' } satisfies CabinetError, 502)
    }

    const previous = getCookie(c, CABINET_COOKIE)
    if (previous) {
      await closeCabinetSession(previous)
    }
    const token = await openCabinetSession({
      siteId: c.get('site').id,
      phone9: phoneLast9(parsed.data.phone),
      opencartToken: answer.token,
    })
    setCabinetCookie(c, token)
    return c.json({ ok: true } satisfies CabinetOk)
  })
  .post('/logout', async c => {
    const token = getCookie(c, CABINET_COOKIE)
    if (token) {
      await closeCabinetSession(token)
    }
    clearCabinetCookie(c)
    return c.json({ ok: true } satisfies CabinetOk)
  })
  .get('/me', async c => {
    const site = c.get('site')
    const session = await sessionFromCookie(c, site.id)
    if (!session) {
      return c.json({ error: 'unauthorized' } satisfies CabinetError, 401)
    }
    const source = c.get('source')
    const loaded = await loadOrders(session, source)
    if (loaded.kind === 'unauthorized') {
      clearCabinetCookie(c)
      return c.json({ error: 'unauthorized' } satisfies CabinetError, 401)
    }
    if (loaded.kind === 'down') {
      return c.json({ error: 'try_later' } satisfies CabinetError, 502)
    }

    const views = await orderViews(site.id, loaded.orders)
    const average = averageCheck(views, source)
    const win = await currentWin(session.phone9, site.id)
    refreshCabinetCookie(c)
    return c.json({
      phone: `0${session.phone9}`,
      name: views.find(view => view.buyerName)?.buyerName ?? '',
      orders: views,
      currentNumber: loaded.orders[0] && !isFinalStatus(loaded.orders[0].status_id) ? loaded.orders[0].number : null,
      plates: cabinetPlates(views, await receivedGifts(session.phone9, site.id)),
      averageCheck: average,
      giftVolumeMl: average === null ? null : giftVolume(average),
      game: { available: average !== null && win === null, win: win ? winView(win) : null },
    } satisfies CabinetMeResponse)
  })
  .post('/play', async c => {
    const site = c.get('site')
    const session = await sessionFromCookie(c, site.id)
    if (!session) {
      return c.json({ error: 'unauthorized' } satisfies CabinetError, 401)
    }
    const existing = await currentWin(session.phone9, site.id)
    if (existing) {
      return c.json({ win: winView(existing) } satisfies CabinetPlayResponse)
    }

    const source = c.get('source')
    const loaded = await loadOrders(session, source)
    if (loaded.kind === 'unauthorized') {
      clearCabinetCookie(c)
      return c.json({ error: 'unauthorized' } satisfies CabinetError, 401)
    }
    if (loaded.kind === 'down') {
      return c.json({ error: 'try_later' } satisfies CabinetError, 502)
    }
    refreshCabinetCookie(c)
    const average = averageCheck(sourceOrders(loaded.orders), source)
    if (average === null) {
      return c.json({ error: 'game_unavailable' } satisfies CabinetError, 403)
    }
    const win = await recordWin(session.phone9, site.id, giftVolume(average))
    return c.json({ win: winView(win) } satisfies CabinetPlayResponse)
  })
  .get('/gift', async c => {
    const site = c.get('site')
    const session = await sessionFromCookie(c, site.id)
    if (!session) {
      return c.json({ error: 'unauthorized' } satisfies CabinetError, 401)
    }
    const attemptId = z.uuid().safeParse(c.req.query('attemptId'))
    const attemptOrderId = attemptId.success ? await orderIdOfAttempt(site.id, attemptId.data) : null
    const win = await giftForOrder(session.phone9, site.id, attemptOrderId)
    return c.json({ phone: `0${session.phone9}`, volumeMl: win?.volumeMl ?? null } satisfies CabinetGiftResponse)
  })
  .get('/status', async c => {
    const attemptId = z.uuid().safeParse(c.req.query('attemptId'))
    if (!attemptId.success) {
      return c.json({ statusGroup: null } satisfies CabinetStatusResponse)
    }
    const [saved] = await db
      .select({ tildaNumber: orders.tildaNumber })
      .from(orders)
      .where(and(eq(orders.siteId, c.get('site').id), eq(orders.attemptId, attemptId.data)))
    if (!saved?.tildaNumber) {
      return c.json({ statusGroup: null } satisfies CabinetStatusResponse)
    }
    const answer = await fetchStatus(c.get('source'), saved.tildaNumber)
    return c.json({
      statusGroup: answer.kind === 'ok' ? statusGroup(answer.statusId) : null,
    } satisfies CabinetStatusResponse)
  })
  .get('/confirmation', async c => {
    const token = linkTokenSchema.safeParse(c.req.query('token'))
    if (!token.success) {
      return c.json({ state: 'dead' } satisfies CabinetConfirmationResponse)
    }
    const answer = await fetchConfirmation(c.get('source'), token.data)
    if (answer.kind !== 'ok') {
      return c.json({ state: answer.kind === 'refused' ? 'dead' : 'down' } satisfies CabinetConfirmationResponse)
    }
    if (!answer.order.confirmed && isFinalStatus(answer.order.status_id)) {
      return c.json({ state: 'dead' } satisfies CabinetConfirmationResponse)
    }
    const order = await orderView(c.get('site').id, answer.order)
    return c.json(
      answer.order.confirmed
        ? ({ state: 'already_confirmed', order } satisfies CabinetConfirmationResponse)
        : ({ state: 'order', order } satisfies CabinetConfirmationResponse)
    )
  })
  .post('/confirm', async c => {
    const parsed = confirmRequestSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ state: 'dead' } satisfies CabinetConfirmResponse)
    }
    const source = c.get('source')
    const current = await fetchConfirmation(source, parsed.data.token)
    if (current.kind !== 'ok') {
      return c.json({ state: current.kind === 'refused' ? 'dead' : 'down' } satisfies CabinetConfirmResponse)
    }
    if (!current.order.confirmed && isFinalStatus(current.order.status_id)) {
      return c.json({ state: 'dead' } satisfies CabinetConfirmResponse)
    }
    const answer = await confirmOrder(source, parsed.data.token)
    if (answer.kind !== 'ok') {
      return c.json({ state: answer.kind === 'refused' ? 'dead' : 'down' } satisfies CabinetConfirmResponse)
    }
    const order = await orderView(c.get('site').id, answer.order)
    return c.json({ state: 'confirmed', order } satisfies CabinetConfirmResponse)
  })
