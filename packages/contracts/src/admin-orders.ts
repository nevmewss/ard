import type { LeadKind } from '@limans/domain/lead'
import type { AttributionKey } from '@limans/domain/order'
import type { OpencartState } from '@limans/domain/order-labels'
import type { TrafficSource } from '@limans/domain/traffic-source'
import type { AdminSite } from './admin-journal.ts'

export type OrderStatus = 'new' | 'forwarded' | 'failed'

export type { OpencartState }

export type Attribution = Partial<Record<AttributionKey, string>>

export type AdminOrderLine = {
  kind: 'product' | 'prize' | 'certificate' | 'premium_set'
  sku: string
  title: string
  price: number
  quantity: number
  sale: boolean
}

export type AdminOrderRow = {
  id: number
  site: AdminSite
  orderNumber: string | null
  createdAt: string
  name: string
  surname: string
  phone: string
  area: string
  city: string
  warehouse: string
  comment: string
  premiumSet: boolean
  fop: boolean
  total: number
  bottle: number
  spray: number
  packing: number
  fopDiscount: number
  status: OrderStatus
  opencart: OpencartState | null
  attribution: Attribution
  source: TrafficSource
  lines: AdminOrderLine[]
}

export type AdminLeadRow = {
  id: number
  site: AdminSite
  kind: LeadKind
  createdAt: string
  name: string | null
  phone: string | null
  message: string
  status: OrderStatus
  attribution: Attribution
  source: TrafficSource
}

export type AdminOrdersError =
  { error: 'invalid_request' } | { error: 'unauthorized' } | { error: 'not_found' } | { error: 'server_error' }

export type AdminOrdersResponse = { orders: AdminOrderRow[]; total: number; pageSize: number } | AdminOrdersError

export type AdminLeadsResponse = { leads: AdminLeadRow[]; total: number; pageSize: number } | AdminOrdersError

export type AdminExportError = AdminOrdersError | { error: 'too_many_rows'; limit: number; total: number }
