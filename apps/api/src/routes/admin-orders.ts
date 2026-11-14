import type { AdminExportError, AdminLeadsResponse, AdminOrdersResponse } from '@limans/contracts/admin-orders'
import { exportFileName, exportJournalAction } from '@limans/domain/admin-export'
import { LEAD_KINDS } from '@limans/domain/lead'
import { Hono, type Context } from 'hono'
import { z } from 'zod'
import { writeJournal, type JournalScope } from '../admin/journal.ts'
import {
  allLeads,
  allOrders,
  countLeads,
  countOrders,
  filtersZone,
  knownSlugs,
  listLeads,
  listOrders,
  ORDERS_PAGE_SIZE,
  type OrdersFilters,
} from '../admin/orders.ts'
import { leadsWorkbook, ordersWorkbook } from '../admin/orders-xlsx.ts'
import { env } from '../env.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const QUERY_MAX_LENGTH = 100

function isRealDay(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function param<T extends z.ZodType>(schema: T) {
  return z.preprocess(value => (value === '' ? undefined : value), schema.optional())
}

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealDay)

const filterShape = {
  sites: param(z.string()),
  from: param(day),
  to: param(day),
  tz: param(z.string()),
  status: param(z.enum(['forwarded', 'not_forwarded'])),
  q: param(z.string().transform(value => value.trim())).pipe(
    z
      .string()
      .refine(value => [...value].length <= QUERY_MAX_LENGTH)
      .optional()
  ),
}

const page = param(
  z
    .string()
    .regex(/^[1-9]\d{0,5}$/)
    .transform(Number)
)

const orderListSchema = z.object({ ...filterShape, page })
const leadListSchema = z.object({ ...filterShape, kind: param(z.enum(LEAD_KINDS)), page })
const orderExportSchema = z.object(filterShape)
const leadExportSchema = z.object({ ...filterShape, kind: param(z.enum(LEAD_KINDS)) })

function slugList(raw: string | undefined): string[] {
  return (
    raw
      ?.split(',')
      .map(slug => slug.trim())
      .filter(Boolean) ?? []
  )
}

function toFilters(query: z.infer<typeof leadExportSchema>): OrdersFilters {
  return {
    sites: slugList(query.sites),
    from: query.from,
    to: query.to,
    tz: query.tz,
    status: query.status,
    kind: query.kind,
    q: query.q || undefined,
  }
}

// a driver error carries the query parameters, which hold phones, so only its code is logged
function failed(c: Context, action: string, error: unknown) {
  const cause = error instanceof Error ? error.cause : undefined
  const code = typeof cause === 'object' && cause !== null && 'code' in cause ? String(cause.code) : 'unknown'
  console.error(`Admin ${action} failed (${code})`)
  return c.json({ error: 'server_error' } satisfies AdminExportError, 500)
}

const noStore = async (c: Context, next: () => Promise<void>) => {
  c.header('Cache-Control', 'no-store')
  await next()
}

type ExportKind = 'orders' | 'leads'

async function exportFile(c: Context<AdminEnv>, kind: ExportKind, parsed: ReturnType<typeof leadExportSchema.parse>) {
  const filters = toFilters(parsed)
  const unique = [...new Set(filters.sites)]
  const known = await knownSlugs(unique)
  if (unique.some(slug => !known.has(slug))) {
    return c.json({ error: 'invalid_request' } satisfies AdminExportError, 400)
  }
  const zone = await filtersZone(filters, true)
  const total = kind === 'orders' ? await countOrders(filters, zone) : await countLeads(filters, zone)
  if (total > env.EXPORT_MAX_ROWS) {
    return c.json({ error: 'too_many_rows', limit: env.EXPORT_MAX_ROWS, total } satisfies AdminExportError, 413)
  }
  let rowCount: number
  let file: Buffer
  if (kind === 'orders') {
    const rows = await allOrders(filters, zone)
    rowCount = rows.length
    file = ordersWorkbook(rows, zone)
  } else {
    const rows = await allLeads(filters, zone)
    rowCount = rows.length
    file = leadsWorkbook(rows, zone)
  }
  const scope: JournalScope = unique.length === 1 ? { kind: 'site', siteId: known.get(unique[0]!)! } : { kind: 'none' }
  await writeJournal({
    accountId: c.get('account').id,
    action: exportJournalAction({
      kind,
      sites: unique,
      from: filters.from,
      to: filters.to,
      status: filters.status,
      leadKind: filters.kind,
      search: Boolean(filters.q),
      rows: rowCount,
    }),
    scope,
  })
  const name = exportFileName({
    kind,
    site: unique.length === 1 ? unique[0]! : unique.length === 0 ? 'all' : 'selected',
    from: filters.from,
    to: filters.to,
  })
  c.header('Content-Type', XLSX_TYPE)
  c.header('Content-Disposition', `attachment; filename="${name}"`)
  return c.body(new Uint8Array(file))
}

export const adminOrdersRoute = new Hono<AdminEnv>()
  .use(noStore, requireAccount)
  .get('/', async c => {
    const parsed = orderListSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminOrdersResponse, 400)
    }
    try {
      const result = await listOrders(toFilters(parsed.data), parsed.data.page ?? 1)
      return c.json({ ...result, pageSize: ORDERS_PAGE_SIZE } satisfies AdminOrdersResponse)
    } catch (error) {
      return failed(c, 'orders list', error)
    }
  })
  .get('/export', async c => {
    const parsed = orderExportSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminExportError, 400)
    }
    try {
      return await exportFile(c, 'orders', parsed.data)
    } catch (error) {
      return failed(c, 'orders export', error)
    }
  })

export const adminLeadsRoute = new Hono<AdminEnv>()
  .use(noStore, requireAccount)
  .get('/', async c => {
    const parsed = leadListSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminLeadsResponse, 400)
    }
    try {
      const result = await listLeads(toFilters(parsed.data), parsed.data.page ?? 1)
      return c.json({ ...result, pageSize: ORDERS_PAGE_SIZE } satisfies AdminLeadsResponse)
    } catch (error) {
      return failed(c, 'leads list', error)
    }
  })
  .get('/export', async c => {
    const parsed = leadExportSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminExportError, 400)
    }
    try {
      return await exportFile(c, 'leads', parsed.data)
    } catch (error) {
      return failed(c, 'leads export', error)
    }
  })
