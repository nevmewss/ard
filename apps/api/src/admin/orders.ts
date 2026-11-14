import type { AdminLeadRow, AdminOrderRow } from '@limans/contracts/admin-orders'
import { searchTerms } from '@limans/domain/admin-export'
import { shownOpencart } from '@limans/domain/order-labels'
import { trafficSource } from '@limans/domain/traffic-source'
import { and, count, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { leads, orderLines, orders, sites } from '../db/schema.ts'
import { DEFAULT_ZONE, dayStart, resolveZone } from './journal.ts'

export const ORDERS_PAGE_SIZE = 50

export type OrdersFilters = {
  sites?: string[]
  from?: string
  to?: string
  tz?: string
  status?: 'forwarded' | 'not_forwarded'
  kind?: AdminLeadRow['kind']
  q?: string
}

type Source = typeof orders | typeof leads

function common(table: Source, filters: OrdersFilters, zone: string): (SQL | undefined)[] {
  return [
    filters.sites && filters.sites.length > 0 ? inArray(sites.slug, filters.sites) : undefined,
    filters.from ? sql`${table.createdAt} >= ${dayStart(filters.from, zone)}` : undefined,
    filters.to ? sql`${table.createdAt} < ${dayStart(filters.to, zone, 1)}` : undefined,
  ]
}

function orderStatusCondition(status: OrdersFilters['status']): SQL | undefined {
  if (status === 'forwarded') {
    return eq(orders.opencart, 'created')
  }
  return status === 'not_forwarded' ? sql`${orders.opencart} is distinct from 'created'` : undefined
}

function leadStatusCondition(status: OrdersFilters['status']): SQL | undefined {
  if (status === 'forwarded') {
    return eq(leads.status, 'forwarded')
  }
  return status === 'not_forwarded' ? inArray(leads.status, ['new', 'failed']) : undefined
}

function phoneContains(column: Source['phone'], phone: string): SQL {
  return sql`strpos(${column}, ${phone}) > 0`
}

function orderConditions(filters: OrdersFilters, zone: string): SQL | undefined {
  const terms = filters.q ? searchTerms(filters.q) : null
  return and(
    ...common(orders, filters, zone),
    orderStatusCondition(filters.status),
    terms
      ? or(
          sql`lower(${orders.orderNumber}) = lower(${terms.orderNumber})`,
          terms.phone ? phoneContains(orders.phone, terms.phone) : undefined
        )
      : undefined
  )
}

function leadConditions(filters: OrdersFilters, zone: string): SQL | undefined {
  const terms = filters.q ? searchTerms(filters.q) : null
  return and(
    ...common(leads, filters, zone),
    leadStatusCondition(filters.status),
    filters.kind ? eq(leads.kind, filters.kind) : undefined,
    terms ? (terms.phone ? phoneContains(leads.phone, terms.phone) : sql`false`) : undefined
  )
}

export async function filtersZone(filters: OrdersFilters, always = false): Promise<string> {
  return always || filters.from || filters.to ? resolveZone(filters.tz) : DEFAULT_ZONE
}

async function selectOrders(where: SQL | undefined, window?: { limit: number; offset: number }) {
  const query = db
    .select({ order: orders, site: { slug: sites.slug, title: sites.title } })
    .from(orders)
    .innerJoin(sites, eq(sites.id, orders.siteId))
    .where(where)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .$dynamic()
  const rows = window ? await query.limit(window.limit).offset(window.offset) : await query
  const ids = rows.map(row => row.order.id)
  const lines =
    ids.length > 0
      ? await db
          .select({
            orderId: orderLines.orderId,
            kind: orderLines.kind,
            sku: orderLines.sku,
            title: orderLines.title,
            price: orderLines.price,
            quantity: orderLines.quantity,
            sale: orderLines.sale,
          })
          .from(orderLines)
          .where(inArray(orderLines.orderId, ids))
          .orderBy(orderLines.id)
      : []
  const linesByOrder = new Map<number, AdminOrderRow['lines']>()
  for (const { orderId, ...line } of lines) {
    const own = linesByOrder.get(orderId) ?? []
    own.push(line)
    linesByOrder.set(orderId, own)
  }
  return rows.map(({ order, site }): AdminOrderRow => ({
    id: order.id,
    site,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt.toISOString(),
    name: order.name,
    surname: order.surname,
    phone: order.phone,
    area: order.area,
    city: order.city,
    warehouse: order.warehouse,
    comment: order.comment,
    premiumSet: order.premiumSet,
    fop: order.fop,
    total: order.total,
    bottle: order.bottle,
    spray: order.spray,
    packing: order.packing,
    fopDiscount: order.fopDiscount,
    status: order.status,
    opencart: shownOpencart(order.status, order.opencart),
    attribution: order.attribution,
    source: trafficSource({ attribution: order.attribution, pageUrl: order.pageUrl }),
    lines: linesByOrder.get(order.id) ?? [],
  }))
}

async function selectLeads(where: SQL | undefined, window?: { limit: number; offset: number }) {
  const query = db
    .select({ lead: leads, site: { slug: sites.slug, title: sites.title } })
    .from(leads)
    .innerJoin(sites, eq(sites.id, leads.siteId))
    .where(where)
    .orderBy(desc(leads.createdAt), desc(leads.id))
    .$dynamic()
  const rows = window ? await query.limit(window.limit).offset(window.offset) : await query
  return rows.map(({ lead, site }): AdminLeadRow => ({
    id: lead.id,
    site,
    kind: lead.kind,
    createdAt: lead.createdAt.toISOString(),
    name: lead.name,
    phone: lead.phone,
    message: lead.message,
    status: lead.status,
    attribution: lead.attribution,
    source: trafficSource({ attribution: lead.attribution, pageUrl: lead.pageUrl }),
  }))
}

export async function countOrders(filters: OrdersFilters, zone: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(orders)
    .innerJoin(sites, eq(sites.id, orders.siteId))
    .where(orderConditions(filters, zone))
  return row?.total ?? 0
}

export async function countLeads(filters: OrdersFilters, zone: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(leads)
    .innerJoin(sites, eq(sites.id, leads.siteId))
    .where(leadConditions(filters, zone))
  return row?.total ?? 0
}

export async function listOrders(filters: OrdersFilters, page: number) {
  const zone = await filtersZone(filters)
  const [rows, total] = await Promise.all([
    selectOrders(orderConditions(filters, zone), { limit: ORDERS_PAGE_SIZE, offset: (page - 1) * ORDERS_PAGE_SIZE }),
    countOrders(filters, zone),
  ])
  return { orders: rows, total }
}

export async function listLeads(filters: OrdersFilters, page: number) {
  const zone = await filtersZone(filters)
  const [rows, total] = await Promise.all([
    selectLeads(leadConditions(filters, zone), { limit: ORDERS_PAGE_SIZE, offset: (page - 1) * ORDERS_PAGE_SIZE }),
    countLeads(filters, zone),
  ])
  return { leads: rows, total }
}

export function allOrders(filters: OrdersFilters, zone: string) {
  return selectOrders(orderConditions(filters, zone))
}

export function allLeads(filters: OrdersFilters, zone: string) {
  return selectLeads(leadConditions(filters, zone))
}

export async function knownSlugs(slugs: string[]): Promise<Map<string, number>> {
  const rows = await db.select({ id: sites.id, slug: sites.slug }).from(sites).where(inArray(sites.slug, slugs))
  return new Map(rows.map(row => [row.slug, row.id]))
}
