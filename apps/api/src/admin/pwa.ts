import type {
  AdminPushTemplate,
  AdminPwaLeadPush,
  AdminPwaLeadRow,
  AdminPwaSettings,
  AdminPwaStats,
} from '@limans/contracts/admin-pwa'
import type { GiftVolume } from '@limans/domain/cabinet'
import {
  pushOfferText,
  pushScheduleText,
  type PushTemplateField,
  type PushTemplateInput,
  type PushTemplateProblem,
} from '@limans/domain/push-template'
import { pwaDeviceOf, pwaShares, type PwaDevice } from '@limans/domain/pwa-stats'
import { and, asc, eq, inArray, ne, sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { createHash } from 'node:crypto'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { db } from '../db/client.ts'
import { orders, pushTemplates, pwaInstalls, pwaSettings, sites } from '../db/schema.ts'
import { env } from '../env.ts'
import { dayStart, writeJournal } from './journal.ts'
import { writeNew } from './photos.ts'

export const PWA_LEADS_PAGE_SIZE = 50

const KYIV = 'Europe/Kyiv'
const IMAGE_MAX_WIDTH = 1024
const IMAGE_QUALITY = 82
const IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp'])

type TemplateRow = typeof pushTemplates.$inferSelect

function templateView(row: TemplateRow): AdminPushTemplate {
  return {
    ...row,
    giftMl: row.giftMl as GiftVolume | null,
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
    giftMl: input.giftMl,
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
  page: number
}

// the install date: the install event, else the first open from the home screen (iPhone), else the phone answer "install";
// a row without it is not in the table, one that has it is
const installBase = sql`coalesce(${pwaInstalls.installedAt}, ${pwaInstalls.firstOpenAt}, case when ${pwaInstalls.promptResult} = 'accepted' then ${pwaInstalls.promptAt} end)`

const pushAnswer = (state: 'granted' | 'denied') => sql`${pwaInstalls.pushState} = ${state}`

const pushNone = sql`${pwaInstalls.pushState} is distinct from 'granted' and ${pwaInstalls.pushState} is distinct from 'denied'`

// a device is a buyer when it has an order made in the app that reached the gateway, a deleted order is gone from the table
const hasAppOrder = sql`exists (select 1 from ${orders} where ${orders.siteId} = ${pwaInstalls.siteId} and ${orders.browserId} = ${pwaInstalls.browserId} and ${orders.fromApp} and ${orders.status} = 'forwarded')`

const firstAppOrder = (column: SQL) =>
  sql<
    string | null
  >`(select ${column} from ${orders} where ${orders.siteId} = ${pwaInstalls.siteId} and ${orders.browserId} = ${pwaInstalls.browserId} and ${orders.fromApp} order by ${orders.createdAt}, ${orders.id} limit 1)`

// every number and the table go by the date of their own event, Kyiv days with both ends inside; the push and bought filters narrow only the table
function eventIn(column: SQL | PgColumn, filters: PwaLeadFilters): SQL {
  return and(
    sql`${column} is not null`,
    filters.from ? sql`${column} >= ${dayStart(filters.from, KYIV)}` : undefined,
    filters.to ? sql`${column} < ${dayStart(filters.to, KYIV, 1)}` : undefined
  )!
}

const siteCondition = (filters: PwaLeadFilters) =>
  filters.sites.length > 0 ? inArray(sites.slug, filters.sites) : undefined

// unlike push and bought, the device narrows the numbers too, so "installed" stays equal to the rows of the table
const deviceCondition = (filters: PwaLeadFilters) =>
  filters.device === 'computer'
    ? eq(pwaInstalls.platform, 'other')
    : filters.device === 'phone'
      ? ne(pwaInstalls.platform, 'other')
      : undefined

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
    })
    .from(pwaInstalls)
    .innerJoin(sites, eq(sites.id, pwaInstalls.siteId))
    .where(and(siteCondition(filters), deviceCondition(filters)))
  return { counts: counts!, shares: pwaShares(counts!) }
}

export async function pwaLeads(filters: PwaLeadFilters) {
  const where = and(
    siteCondition(filters),
    deviceCondition(filters),
    eventIn(installBase, filters),
    filters.push === 'none' ? pushNone : filters.push ? pushAnswer(filters.push) : undefined,
    filters.bought === undefined ? undefined : filters.bought ? hasAppOrder : sql`not ${hasAppOrder}`
  )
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
      bought: sql<boolean>`${hasAppOrder}`,
    })
    .from(pwaInstalls)
    .innerJoin(sites, eq(sites.id, pwaInstalls.siteId))
    .where(where)
    .orderBy(sql`${installBase} desc`, sql`${pwaInstalls.id} desc`)
    .limit(PWA_LEADS_PAGE_SIZE)
    .offset((filters.page - 1) * PWA_LEADS_PAGE_SIZE)
  return {
    rows: rows.map((row): AdminPwaLeadRow => ({
      id: row.id,
      site: row.site,
      name: row.name,
      phone: row.phone,
      device: pwaDeviceOf(row.platform),
      installedAt: row.installedAt?.toISOString() ?? null,
      registeredAt: row.registeredAt?.toISOString() ?? null,
      push: row.pushState === 'granted' || row.pushState === 'denied' ? row.pushState : 'none',
      bought: row.bought,
    })),
    total: counted!.total,
    pageSize: PWA_LEADS_PAGE_SIZE,
  }
}
