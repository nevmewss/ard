import { PRIZE_PRICE } from './order-total.ts'

export const CABINET_SOURCES: Record<string, string> = {
  'lux-parfum': 'Lux-Parfum',
  'top-parfum': 'Top-Parfum',
  parfumer: 'Parfumer-1',
  beauty: 'Beauty-Parfum',
  'best-parfum': 'Best-Parfum',
  'one-parfum': 'One-Parfum',
  'aroma-parfum': 'Aroma-Parfum',
  aromateka: 'Aromateka',
  frensis: 'Frensis',
  // EVELIN since 09.12 (gateway 58), the orders before it are under "Stella"
  stella: 'EVELIN',
  limans: 'Limans',
  // the OpenCart source of the site's orders, the one the gateway sends (EMILORA since 29.11, gateway 53)
  'parfumer-gel': 'EMILORA',
}

/** Sources the gateway sent before the current names, counted as orders of the site they belong to. */
const LEGACY_SOURCES: Record<string, string> = { Gandella: 'Best-Parfum', 'Parfumer-Gel': 'EMILORA', Stella: 'EVELIN' }

export const GIFT_VOLUMES = [5, 10, 100] as const
export type GiftVolume = (typeof GIFT_VOLUMES)[number]

export const STATUS_DONE = 5
export const STATUS_FAILED = 10
export const STATUS_REFUNDED = 13

export type StatusGroup = 'new' | 'processing' | 'shipped' | 'arrived' | 'done' | 'failed' | 'refunded' | 'unknown'

export type CabinetSourceOrder = {
  source: string
  total: number
  statusId: number
  paymentCode: string
  isPaid: boolean
  fopDiscount: number
}

export type CabinetPlateOrder = CabinetSourceOrder & { shownFopDiscount: number }

export type CabinetPlates = { ordersCount: number; spent: number; gifts: number; totalDiscount: number }

export function cabinetSource(siteSlug: string): string | null {
  return CABINET_SOURCES[siteSlug] ?? null
}

export function canonicalSource(source: string): string {
  return LEGACY_SOURCES[source] ?? source
}

/** The earlier names of a source: OpenCart keeps an order under the name it came with, "Stella" for EVELIN gives ["Stella"]. */
export function legacySources(source: string): string[] {
  return Object.keys(LEGACY_SOURCES).filter(name => LEGACY_SOURCES[name] === source)
}

export function phoneLast9(input: string): string {
  return input.replace(/\D/g, '').slice(-9)
}

export function isFinalStatus(statusId: number): boolean {
  return statusId === STATUS_DONE || statusId === STATUS_FAILED || statusId === STATUS_REFUNDED
}

export function statusGroup(statusId: number): StatusGroup {
  switch (statusId) {
    case 1:
      return 'new'
    case 2:
      return 'processing'
    case 22:
      return 'shipped'
    case 19:
      return 'arrived'
    case STATUS_DONE:
      return 'done'
    case STATUS_FAILED:
      return 'failed'
    case STATUS_REFUNDED:
      return 'refunded'
    default:
      return 'unknown'
  }
}

function money(value: number): number {
  return Math.round(value * 100) / 100
}

export function averageCheck(
  orders: Pick<CabinetSourceOrder, 'source' | 'total' | 'statusId'>[],
  source: string
): number | null {
  const done = orders.filter(order => canonicalSource(order.source) === source && order.statusId === STATUS_DONE)
  if (done.length === 0) {
    return null
  }
  // summed in whole kopiyky: float sums of totals with kopiyky land a hair over 500 or 900 and bump the volume
  return done.reduce((sum, order) => sum + Math.round(order.total * 100), 0) / 100 / done.length
}

export function giftVolume(average: number): GiftVolume {
  if (average <= 500) {
    return 5
  }
  return average <= 900 ? 10 : 100
}

export function cabinetPlates(orders: CabinetPlateOrder[], gifts: number): CabinetPlates {
  return {
    ordersCount: orders.length,
    spent: money(orders.reduce((sum, order) => sum + order.total - order.shownFopDiscount, 0)),
    gifts,
    totalDiscount: money(
      orders
        .filter(order => order.paymentCode === 'card_pay' && order.isPaid)
        .reduce((sum, order) => sum + order.fopDiscount, 0)
    ),
  }
}

export type OwnOrderSums = { total: number; fopDiscount: number }

/** Our discount for the buyer to see when OpenCart has not applied its own yet, 0 when there is nothing to show. */
export function shownFopDiscount(
  order: Pick<CabinetSourceOrder, 'paymentCode' | 'total' | 'fopDiscount' | 'statusId'>,
  ours: OwnOrderSums | null
): number {
  const open = order.paymentCode === 'card_pay' && order.fopDiscount === 0 && !isFinalStatus(order.statusId)
  // OpenCart total that differs from ours means the manager changed the order, and 7% of another sum is another number
  return open && ours !== null && ours.fopDiscount > 0 && order.total === ours.total + ours.fopDiscount
    ? ours.fopDiscount
    : 0
}

export type OpencartTotal = { code: string; title: string; value: number }

export type CabinetTotalKind =
  'bottle' | 'spray' | 'packing' | 'set' | 'prize' | 'fop' | 'discount' | 'shipping' | 'other'

/** title is the OpenCart one, shown for kind "other" only. */
export type CabinetTotalRow = { kind: CabinetTotalKind; title: string; amount: number }

const TOTAL_CODES: Record<string, CabinetTotalKind> = {
  bottle: 'bottle',
  flacon: 'bottle',
  spray: 'spray',
  pack: 'packing',
  packing: 'packing',
  premium_set: 'set',
  wheel_prize: 'prize',
  shipping: 'shipping',
}

const TOTAL_TITLES: [RegExp, CabinetTotalKind][] = [
  [/флакон|^(bottle|flacon)$/, 'bottle'],
  [/спрей|^spray$/, 'spray'],
  [/пакув|упаков|^pack(ing)?$/, 'packing'],
  [/подарун|(^|[^а-яіїє])приз|^wheel_prize$/, 'prize'],
  [/набір|набор|^premium_set$/, 'set'],
  [/доставк|^shipping$/, 'shipping'],
]

function totalKind(total: OpencartTotal, fopDiscount: number): CabinetTotalKind {
  const code = total.code.toLowerCase()
  const known = Object.hasOwn(TOTAL_CODES, code) ? TOTAL_CODES[code] : undefined
  if (known) {
    return known
  }
  const title = total.title.toLowerCase()
  if (total.value < 0) {
    const isFop =
      (fopDiscount > 0 && money(total.value + fopDiscount) === 0) || title.includes('фоп') || /(^|\D)7\s?%/.test(title)
    return isFop ? 'fop' : 'discount'
  }
  return TOTAL_TITLES.find(([pattern]) => pattern.test(title))?.[1] ?? 'other'
}

export function cabinetTotalRows(totals: OpencartTotal[], fopDiscount: number): CabinetTotalRow[] {
  return totals
    .filter(total => total.code !== 'sub_total' && total.code !== 'total')
    .map(total => ({ kind: totalKind(total, fopDiscount), title: total.title, amount: total.value }))
}

export function kyivMonth(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(at)
  const part = (type: string) => parts.find(item => item.type === type)?.value
  return `${part('year')}-${part('month')}`
}

export function kyivDay(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at)
}

export function cabinetGiftLine(volumeMl: number) {
  return { sku: `CABINET-GIFT-${volumeMl}ML`, title: `Подарунок з кабінету ${volumeMl} мл`, price: PRIZE_PRICE }
}
