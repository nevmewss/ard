import type {
  AdminPushTemplate,
  AdminPwaLeadPush,
  AdminPwaLeadOrder,
  AdminPwaLeadRow,
  AdminPwaOrderStats,
  AdminPwaSettings,
  AdminPwaStats,
  AdminPwaTableStats,
} from '@limans/contracts/admin-pwa'
import { STATUS_DONE, STATUS_FAILED, STATUS_REFUNDED, statusGroup, type GiftVolume } from '@limans/domain/cabinet'
import {
  pushGiftLabel,
  pushOfferText,
  pushScheduleText,
  type PushTemplateField,
  type PushTemplateInput,
  type PushTemplateProblem,
} from '@limans/domain/push-template'
import {
  PWA_DEVICE_PLATFORM,
  PWA_ORDER_STATUS_IDS,
  pwaDeviceOf,
  pwaPercent,
  pwaShares,
  type PwaDevice,
  type PwaOrderStatus,
} from '@limans/domain/pwa-stats'
import { and, asc, eq, inArray, or, sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { createHash } from 'node:crypto'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { db } from '../db/client.ts'
import {
  orders,
  pushDeliveries,
  pushSubscriptions,
  pushTemplates,
  pwaInstalls,
  pwaSettings,
  sites,
} from '../db/schema.ts'
import { env } from '../env.ts'
import { refreshShownOrders } from '../order-status-refresh.ts'
import { dayStart, writeJournal } from './journal.ts'
import { writeNew } from './photos.ts'
import { kyivToday } from './stats.ts'

export const PWA_LEADS_PAGE_SIZE = 50

const KYIV = 'Europe/Kyiv'
const IMAGE_MAX_WIDTH = 1024
const IMAGE_QUALITY = 82
const IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp'])

type TemplateRow = typeof pushTemplates.$inferSelect

function templateView(row: TemplateRow): AdminPushTemplate {
  return {
    ...row,
    gifts: row.gifts as GiftVolume[] | null,
    sendAt: row.sendAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function listTemplates(): Promise<AdminPushTemplate[]> {
  const rows = await db.select().from(pushTemplates).orderBy(asc(pushTemplates.id))
  return rows.map(templateView)
}

export type TemplateResult =
  | { ok: true; template: AdminPushTemplate }
  | { ok: false; error: 'not_found' }
  | { ok: false; error: 'invalid_template'; problems: { field: PushTemplateField; problem: PushTemplateProblem }[] }

function imageFile(path: string): string {
  return join(env.IMAGES_DIR, 'original', path.replace(/^\/images\/original\//, ''))
}

// the path comes from the browser, so a hand-made one must not point at a file that is not there
async function templateProblems(input: PushTemplateInput, stored: TemplateRow | null) {
  const problems: { field: PushTemplateField; problem: PushTemplateProblem }[] = []
  const sameSendAt = stored?.sendAt && input.sendAt && stored.sendAt.getTime() === new Date(input.sendAt).getTime()
  if (input.scheduleKind === 'once' && !sameSendAt && new Date(input.sendAt!) <= new Date()) {
    problems.push({ field: 'sendAt', problem: 'in_past' })
  }
  if (input.image !== null) {
    const exists = await access(imageFile(input.image)).then(
      () => true,
      () => false
    )
    if (!exists) {
      problems.push({ field: 'image', problem: 'invalid' })
    }
  }
  return problems
}

function templateChanges(before: TemplateRow, after: PushTemplateInput) {
  const candidates = [
    { field: 'Название', before: before.title, after: after.title },
    { field: 'Текст пуша', before: before.body, after: after.body },
    { field: 'Картинка', before: before.image ?? 'нет', after: after.image ?? 'нет' },
    { field: 'Что даёт пуш', before: pushOfferText(before), after: pushOfferText(after) },
    { field: 'Когда уходит', before: pushScheduleText(before), after: pushScheduleText(after) },
    { field: 'Включён', before: before.enabled ? 'да' : 'нет', after: after.enabled ? 'да' : 'нет' },
  ]
  return candidates.filter(change => change.before !== change.after)
}

function values(input: PushTemplateInput) {
  return {
    title: input.title,
    body: input.body,
    image: input.image,
    offerKind: input.offerKind,
    // ascending, so the same bottles in another order are no change and read the same everywhere
    gifts: input.gifts === null ? null : [...input.gifts].sort((a, b) => a - b),
    discountPercent: input.discountPercent,
    scheduleKind: input.scheduleKind,
    sendAt: input.sendAt === null ? null : new Date(input.sendAt),
    dailyTime: input.dailyTime,
    delayHours: input.delayHours,
    enabled: input.enabled,
  }
}

export async function createTemplate(
  input: PushTemplateInput,
  accountId: number
): Promise<Exclude<TemplateResult, { error: 'not_found' }>> {
  const problems = await templateProblems(input, null)
  if (problems.length > 0) {
    return { ok: false, error: 'invalid_template', problems }
  }
  const row = await db.transaction(async tx => {
    const [created] = await tx.insert(pushTemplates).values(values(input)).returning()
    await writeJournal({ accountId, action: `Создал шаблон пуша "${input.title}"`, scope: { kind: 'common' } }, tx)
    return created!
  })
  return { ok: true, template: templateView(row) }
}

export async function updateTemplate(id: number, input: PushTemplateInput, accountId: number): Promise<TemplateResult> {
  return db.transaction(async (tx): Promise<TemplateResult> => {
    const [stored] = await tx.select().from(pushTemplates).where(eq(pushTemplates.id, id)).for('update')
    if (!stored) {
      return { ok: false, error: 'not_found' }
    }
    const problems = await templateProblems(input, stored)
    if (problems.length > 0) {
      return { ok: false, error: 'invalid_template', problems }
    }
    const changes = templateChanges(stored, input)
    const [updated] = await tx
      .update(pushTemplates)
      .set({ ...values(input), updatedAt: new Date() })
      .where(eq(pushTemplates.id, id))
      .returning()
    // a template that only changed its switch is a "turned on" or "turned off" entry, the rest is a "changed" one
    const switchOnly = changes.length === 1 && changes[0]!.field === 'Включён'
    const action = switchOnly
      ? `${input.enabled ? 'Включил' : 'Выключил'} шаблон пуша "${input.title}"`
      : `Изменил шаблон пуша "${input.title}"`
    if (changes.length > 0) {
      await writeJournal({ accountId, action, scope: { kind: 'common' }, changes }, tx)
    }
    return { ok: true, template: templateView(updated!) }
  })
}

export async function deleteTemplate(id: number, accountId: number): Promise<boolean> {
  return db.transaction(async tx => {
    const [removed] = await tx.delete(pushTemplates).where(eq(pushTemplates.id, id)).returning()
    if (!removed) {
      return false
    }
    await writeJournal({ accountId, action: `Удалил шаблон пуша "${removed.title}"`, scope: { kind: 'common' } }, tx)
    return true
  })
}

export async function saveTemplateImage(bytes: Buffer): Promise<{ ok: true; path: string } | { ok: false }> {
  const format = await (async () => sharp(bytes).metadata())().then(
    metadata => metadata.format,
    () => undefined
  )
  if (!format || !IMAGE_FORMATS.has(format)) {
    return { ok: false }
  }
  const jpeg = await (async () =>
    sharp(bytes)
      .rotate()
      .resize({ width: IMAGE_MAX_WIDTH, withoutEnlargement: true })
      // a PNG with transparency has no alpha in JPEG, the push shows it on white
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: IMAGE_QUALITY })
      .toBuffer())().catch(() => null)
  if (!jpeg) {
    return { ok: false }
  }
  const hash = createHash('sha256').update(jpeg).digest('hex').slice(0, 12)
  const path = `/images/original/push/${hash}.jpg`
  await writeNew(imageFile(path), jpeg)
  return { ok: true, path }
}

export async function readPwaSettings(): Promise<AdminPwaSettings> {
  const [row] = await db.select().from(pwaSettings)
  if (!row) {
    throw new Error('pwa_settings has no row, the migration inserts it')
  }
  return { nameField: row.nameField, phoneField: row.phoneField, installPlace: row.installPlace }
}

const onOff = (value: boolean) => (value ? 'включено' : 'выключено')

export async function savePwaSettings(next: AdminPwaSettings, accountId: number): Promise<AdminPwaSettings> {
  return db.transaction(async tx => {
    const [stored] = await tx.select().from(pwaSettings).for('update')
    const changes = [
      { field: 'Имя при регистрации', before: onOff(stored!.nameField), after: onOff(next.nameField) },
      { field: 'Телефон при регистрации', before: onOff(stored!.phoneField), after: onOff(next.phoneField) },
      {
        field: 'Место кнопки "Установить"',
        before: stored!.installPlace === 'top' ? 'вверху' : 'внизу',
        after: next.installPlace === 'top' ? 'вверху' : 'внизу',
      },
    ].filter(change => change.before !== change.after)
    if (changes.length > 0) {
      await tx.update(pwaSettings).set(next).where(eq(pwaSettings.id, 1))
      await writeJournal({ accountId, action: 'Изменил настройки PWA', scope: { kind: 'common' }, changes }, tx)
    }
    return next
  })
}

export type PwaLeadFilters = {
  sites: string[]
  from?: string
  to?: string
  push?: AdminPwaLeadPush
  bought?: boolean
  device?: PwaDevice
  search?: string
  orderStatus?: PwaOrderStatus
  pushOrder?: boolean
  removed?: boolean
  page: number
}

// the install date: the install event, else the first open from the home screen (iPhone), else the phone answer "install";
// a row without it is not in the table, one that has it is
const installBase = sql`coalesce(${pwaInstalls.installedAt}, ${pwaInstalls.firstOpenAt}, case when ${pwaInstalls.promptResult} = 'accepted' then ${pwaInstalls.promptAt} end)`

// "Ні" in our own window counts as a refusal next to the browser's one
const pushAnswer = (state: 'granted' | 'denied') =>
  state === 'granted'
    ? sql`${pwaInstalls.pushState} = 'granted'`
    : sql`${pwaInstalls.pushState} in ('denied', 'declined')`

const pushNone = sql`coalesce(${pwaInstalls.pushState}, 'default') not in ('granted', 'denied', 'declined')`

// iPhone and Android never tell a site the app was deleted; the push service answers 404 or 410 on the next push instead
const removedAt = sql<Date | null>`(select max(${pushSubscriptions.disabledAt}) filter (where ${pushSubscriptions.disabledReason} = 'gone') from ${pushSubscriptions} where ${pushSubscriptions.siteId} = ${pwaInstalls.siteId} and ${pushSubscriptions.browserId} = ${pwaInstalls.browserId} having bool_and(${pushSubscriptions.disabledAt} is not null))`

// a device is a buyer when it has an order made in the app that reached the gateway, a deleted order is gone from the table
const hasAppOrder = sql`exists (select 1 from ${orders} where ${orders.siteId} = ${pwaInstalls.siteId} and ${orders.browserId} = ${pwaInstalls.browserId} and ${orders.fromApp} and ${orders.status} = 'forwarded')`

const firstAppOrder = (column: SQL) =>
  sql<
    string | null
  >`(select ${column} from ${orders} where ${orders.siteId} = ${pwaInstalls.siteId} and ${orders.browserId} = ${pwaInstalls.browserId} and ${orders.fromApp} order by ${orders.createdAt}, ${orders.id} limit 1)`

// the newest order of the device that the "bought" column counts; the order columns and the status filter read this one
const lastAppOrder = (column: SQL | PgColumn) =>
  sql`(select ${column} from ${orders} where ${orders.siteId} = ${pwaInstalls.siteId} and ${orders.browserId} = ${pwaInstalls.browserId} and ${orders.fromApp} and ${orders.status} = 'forwarded' order by ${orders.createdAt} desc, ${orders.id} desc limit 1)`

// the total OpenCart holds now (a manager may change the order on the phone), our own until OpenCart answered
const orderTotal = sql<number>`coalesce(${orders.opencartTotal}, ${orders.total})`

// an order took the push offer when the push delivery it claimed points at it
const tookPush = sql`exists (select 1 from ${pushDeliveries} where ${pushDeliveries.orderId} = ${orders.id})`

// one field: the exact order number, a part of the phone from 4 digits (+38 and punctuation do not count), a part of the name;
// the phone and the name are looked for in the registration and in the orders of the device made in the app
function searchCondition(search: string): SQL {
  const digits = search.replace(/\D/g, '')
  const phone = digits.startsWith('380') ? digits.slice(2) : digits
  // the Cyrillic "Т" sits on the same key as the Latin one in order numbers
  const orderNumber = search.replace(/[Тт]/g, 'T').toUpperCase()
  const name = search.toLowerCase()
  const deviceOrder = sql`${orders.siteId} = ${pwaInstalls.siteId} and ${orders.browserId} = ${pwaInstalls.browserId} and ${orders.fromApp}`
  const phoneIn = (column: SQL | PgColumn) => sql`strpos(regexp_replace(${column}, '[^0-9]', '', 'g'), ${phone}) > 0`
  const nameIn = (column: SQL | PgColumn) => sql`strpos(lower(${column}), ${name}) > 0`
  return or(
    sql`exists (select 1 from ${orders} where ${deviceOrder} and ${orders.status} = 'forwarded' and upper(${orders.orderNumber}) = ${orderNumber})`,
    /^[\d\s+()-]+$/.test(search) && phone.length >= 4
      ? sql`(${phoneIn(pwaInstalls.phone)} or exists (select 1 from ${orders} where ${deviceOrder} and ${phoneIn(orders.phone)}))`
      : undefined,
    sql`(${nameIn(pwaInstalls.name)} or exists (select 1 from ${orders} where ${deviceOrder} and ${nameIn(sql`${orders.name} || ' ' || ${orders.surname}`)}))`
  )!
}

// every number and the table go by the date of their own event, Kyiv days with both ends inside; the push and bought filters narrow only the table
function eventIn(column: SQL | PgColumn, filters: PwaLeadFilters): SQL {
  return and(
    sql`${column} is not null`,
    filters.from ? sql`${column} >= ${dayStart(filters.from, KYIV)}` : undefined,
    filters.to ? sql`${column} < ${dayStart(filters.to, KYIV, 1)}` : undefined
  )!
}

// a buyer of the chosen dates is shown by the day of the purchase, the install may be days earlier
const appOrderIn = (filters: PwaLeadFilters, push: boolean) =>
  sql`exists (select 1 from ${orders} where ${orders.siteId} = ${pwaInstalls.siteId} and ${orders.browserId} = ${pwaInstalls.browserId} and ${orders.fromApp} and ${orders.status} = 'forwarded' and ${orders.opencart} is distinct from 'test' and ${eventIn(orders.createdAt, filters)}${push ? sql` and ${tookPush}` : sql``})`

const siteCondition = (filters: PwaLeadFilters) =>
  filters.sites.length > 0 ? inArray(sites.slug, filters.sites) : undefined

// unlike push and bought, the device narrows the numbers too, so "installed" stays equal to the rows of the table
const deviceCondition = (filters: PwaLeadFilters) =>
  filters.device ? eq(pwaInstalls.platform, PWA_DEVICE_PLATFORM[filters.device]) : undefined

// test orders never reached OpenCart, so they are no purchase; the device filter takes the device the order came from
async function appOrderStats(filters: PwaLeadFilters): Promise<AdminPwaOrderStats> {
  const [row] = await db
    .select({
      bought: sql<number>`count(*)::int`,
      boughtPush: sql<number>`(count(*) filter (where ${tookPush}))::int`,
      averageCheck: sql<number | null>`round(avg(${orderTotal}))::int`,
    })
    .from(orders)
    .innerJoin(sites, eq(sites.id, orders.siteId))
    .where(
      and(
        eq(orders.fromApp, true),
        eq(orders.status, 'forwarded'),
        sql`${orders.opencart} is distinct from 'test'`,
        eventIn(orders.createdAt, filters),
        siteCondition(filters),
        filters.device
          ? sql`exists (select 1 from ${pwaInstalls} where ${pwaInstalls.siteId} = ${orders.siteId} and ${pwaInstalls.browserId} = ${orders.browserId} and ${pwaInstalls.platform} = ${PWA_DEVICE_PLATFORM[filters.device]})`
          : undefined
      )
    )
  return row!
}

export async function pwaStats(filters: PwaLeadFilters): Promise<AdminPwaStats> {
  const count = (condition: SQL) => sql<number>`(count(*) filter (where ${condition}))::int`
  const registered = eventIn(pwaInstalls.registeredAt, filters)
  const [counts] = await db
    .select({
      pressed: count(eventIn(pwaInstalls.pressedAt, filters)),
      inapp: count(eventIn(pwaInstalls.inappHintAt, filters)),
      installed: count(eventIn(installBase, filters)),
      opened: count(eventIn(pwaInstalls.firstOpenAt, filters)),
      registered: count(registered),
      granted: count(sql`${registered} and ${pushAnswer('granted')}`),
      denied: count(sql`${registered} and ${pushAnswer('denied')}`),
      unanswered: count(sql`${registered} and ${pushNone}`),
      consented: count(eventIn(pwaInstalls.grantedAt, filters)),
      removed: count(sql`${eventIn(pwaInstalls.grantedAt, filters)} and ${removedAt} is not null`),
      firstConsentDay: sql<string | null>`to_char(min(${pwaInstalls.grantedAt}) at time zone ${KYIV}, 'YYYY-MM-DD')`,
    })
    .from(pwaInstalls)
    .innerJoin(sites, eq(sites.id, pwaInstalls.siteId))
    .where(and(siteCondition(filters), deviceCondition(filters)))
  const { consented, removed, firstConsentDay, ...rest } = counts!
  return {
    counts: rest,
    shares: pwaShares(rest),
    consented,
    removed,
    days: periodDays(filters.from ?? firstConsentDay, filters.to),
    orders: await appOrderStats(filters),
    table: await tableOrderStats(filters),
  }
}

// the bar under the numbers: the orders of the table rows, as the table shows them; the status filter narrows the sum and
// the average check, the shares stay of all orders under the other filters, 100 push orders with 10 done give 10%
async function tableOrderStats(filters: PwaLeadFilters): Promise<AdminPwaTableStats> {
  const lastId = lastAppOrder(orders.id)
  const lastStatus = lastAppOrder(orders.opencartStatusId)
  const shown = filters.orderStatus
    ? sql`${lastStatus} = ${PWA_ORDER_STATUS_IDS[filters.orderStatus]}`
    : sql`${lastId} is not null`
  const withStatus = (statusId: number) => sql<number>`(count(*) filter (where ${lastStatus} = ${statusId}))::int`
  const [row] = await db
    .select({
      orders: sql<number>`count(${lastId})::int`,
      done: withStatus(STATUS_DONE),
      refunded: withStatus(STATUS_REFUNDED),
      failed: withStatus(STATUS_FAILED),
      shown: sql<number>`(count(*) filter (where ${shown}))::int`,
      sum: sql<number>`(coalesce(sum(${lastAppOrder(orderTotal)}) filter (where ${shown}), 0))::int`,
    })
    .from(pwaInstalls)
    .innerJoin(sites, eq(sites.id, pwaInstalls.siteId))
    .where(leadCondition({ ...filters, orderStatus: undefined }))
  const { orders: count, done, refunded, failed, shown: shownCount, sum } = row!
  return {
    orders: count,
    sum,
    averageCheck: shownCount === 0 ? null : Math.round(sum / shownCount),
    shares: {
      done: pwaPercent(done, count),
      refunded: pwaPercent(refunded, count),
      failed: pwaPercent(failed, count),
    },
  }
}

// Kyiv days of the period with both ends inside, days after today do not count, 14.11-25.11 gives 12
function periodDays(from: string | null, to: string | undefined): number {
  const today = kyivToday()
  const last = to && to < today ? to : today
  return from && from <= last ? (Date.parse(last) - Date.parse(from)) / 86_400_000 + 1 : 0
}

function leadCondition(filters: PwaLeadFilters) {
  const byOrder = filters.bought === true || filters.pushOrder === true
  return and(
    siteCondition(filters),
    deviceCondition(filters),
    byOrder ? appOrderIn(filters, filters.pushOrder === true) : eventIn(installBase, filters),
    filters.push === 'none' ? pushNone : filters.push ? pushAnswer(filters.push) : undefined,
    filters.bought === undefined ? undefined : filters.bought ? hasAppOrder : sql`not ${hasAppOrder}`,
    filters.search ? searchCondition(filters.search) : undefined,
    filters.orderStatus
      ? sql`${lastAppOrder(orders.opencartStatusId)} = ${PWA_ORDER_STATUS_IDS[filters.orderStatus]}`
      : undefined,
    filters.pushOrder === false ? sql`not ${appOrderIn(filters, true)}` : undefined,
    filters.removed === undefined ? undefined : sql`(${removedAt} is not null) = ${filters.removed}`
  )
}

export async function pwaLeads(filters: PwaLeadFilters) {
  const where = leadCondition(filters)
  const [counted] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(pwaInstalls)
    .innerJoin(sites, eq(sites.id, pwaInstalls.siteId))
    .where(where)
  const rows = await db
    .select({
      id: pwaInstalls.id,
      site: { slug: sites.slug, title: sites.title },
      name: sql<
        string | null
      >`coalesce(${pwaInstalls.name}, ${firstAppOrder(sql`btrim(${orders.name} || ' ' || ${orders.surname})`)})`,
      phone: sql<string | null>`coalesce(${pwaInstalls.phone}, ${firstAppOrder(sql`${orders.phone}`)})`,
      platform: pwaInstalls.platform,
      installedAt: sql<Date | null>`${installBase}`.mapWith(pwaInstalls.installedAt),
      registeredAt: pwaInstalls.registeredAt,
      pushState: pwaInstalls.pushState,
      removedAt: removedAt.mapWith(pushSubscriptions.disabledAt),
      bought: sql<boolean>`${hasAppOrder}`,
      lastOrderId: sql<number | null>`${lastAppOrder(orders.id)}`,
    })
    .from(pwaInstalls)
    .innerJoin(sites, eq(sites.id, pwaInstalls.siteId))
    .where(where)
    .orderBy(sql`${installBase} desc`, sql`${pwaInstalls.id} desc`)
    .limit(PWA_LEADS_PAGE_SIZE)
    .offset((filters.page - 1) * PWA_LEADS_PAGE_SIZE)
  const orderIds = rows.flatMap(row => (row.lastOrderId === null ? [] : [row.lastOrderId]))
  // the orders on the screen are asked of OpenCart right now, so a total changed on the phone shows at once
  await refreshShownOrders(orderIds)
  const lastOrders = await leadOrders(orderIds)
  return {
    rows: rows.map((row): AdminPwaLeadRow => ({
      id: row.id,
      site: row.site,
      name: row.name,
      phone: row.phone,
      device: pwaDeviceOf(row.platform),
      installedAt: row.installedAt?.toISOString() ?? null,
      registeredAt: row.registeredAt?.toISOString() ?? null,
      push:
        row.pushState === 'granted'
          ? 'granted'
          : row.pushState === 'denied' || row.pushState === 'declined'
            ? 'denied'
            : 'none',
      removedAt: row.removedAt?.toISOString() ?? null,
      bought: row.bought,
      order: row.lastOrderId === null ? null : lastOrders.get(row.lastOrderId)!,
    })),
    total: counted!.total,
    pageSize: PWA_LEADS_PAGE_SIZE,
  }
}

async function leadOrders(ids: number[]): Promise<Map<number, AdminPwaLeadOrder>> {
  if (ids.length === 0) {
    return new Map()
  }
  const rows = await db
    .select({
      id: orders.id,
      number: orders.orderNumber,
      total: orderTotal,
      statusId: orders.opencartStatusId,
      push: sql<boolean>`${tookPush}`,
    })
    .from(orders)
    .where(inArray(orders.id, ids))
  const deliveries = await db
    .select({
      orderId: pushDeliveries.orderId,
      offerKind: pushDeliveries.offerKind,
      gifts: pushDeliveries.gifts,
      discountPercent: pushDeliveries.discountPercent,
      wheelMl: pushDeliveries.wheelMl,
    })
    .from(pushDeliveries)
    .where(inArray(pushDeliveries.orderId, ids))
  const giftOf = new Map(deliveries.map(delivery => [delivery.orderId, pushGiftLabel(delivery)]))
  return new Map(
    rows.map(row => [
      row.id,
      {
        number: row.number,
        total: row.total,
        status: row.statusId === null ? null : statusGroup(row.statusId),
        push: row.push,
        gift: giftOf.get(row.id) ?? null,
      },
    ])
  )
}
