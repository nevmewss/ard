import type { OrderRequest } from '@limans/domain/order'
import { cabinetGiftLine } from '@limans/domain/cabinet'
import { PREMIUM_SET, certificateLine, prizeLine, type OrderRates, type OrderTotal } from '@limans/domain/order-total'
import { formatPrice } from '@limans/domain/price'
import { pushGiftLine } from '@limans/domain/push-offer'

export type OrderLine = {
  kind: 'product' | 'prize' | 'certificate' | 'premium_set'
  productId: number | null
  sku: string
  title: string
  price: number
  quantity: number
  sale: boolean
  feeFree?: boolean
}

export function orderLines(
  order: OrderRequest,
  products: Omit<OrderLine, 'kind'>[],
  premiumSetPrice: number,
  premiumSetTitle: string,
  giftVolumeMl: number | null = null,
  pushGiftMl: number | null = null
): OrderLine[] {
  return [
    ...products.map(line => ({ ...line, kind: 'product' as const })),
    ...(giftVolumeMl !== null
      ? [
          {
            kind: 'prize' as const,
            productId: null,
            ...cabinetGiftLine(giftVolumeMl),
            quantity: 1,
            sale: false,
          },
        ]
      : []),
    ...(pushGiftMl !== null
      ? [
          {
            kind: 'prize' as const,
            productId: null,
            ...pushGiftLine(pushGiftMl),
            quantity: 1,
            sale: false,
          },
        ]
      : []),
    ...(order.prize && giftVolumeMl === null && pushGiftMl === null
      ? [
          {
            kind: 'prize' as const,
            productId: null,
            ...prizeLine(order.prize),
            quantity: 1,
            sale: false,
          },
        ]
      : []),
    ...(order.certificate
      ? [
          {
            kind: 'certificate' as const,
            productId: null,
            ...certificateLine(),
            quantity: 1,
            sale: false,
          },
        ]
      : []),
    ...(order.premiumSet
      ? [
          {
            kind: 'premium_set' as const,
            productId: null,
            ...PREMIUM_SET,
            title: premiumSetTitle,
            price: premiumSetPrice,
            quantity: 1,
            sale: false,
          },
        ]
      : []),
  ]
}

export function orderGatewayBody(input: {
  project: string
  env: string | undefined
  siteSlug: string
  order: OrderRequest
  lines: OrderLine[]
  totals: OrderTotal
  rates: OrderRates
  push?: string
}): Record<string, unknown> {
  const { project, siteSlug, order, lines, totals, rates } = input
  return {
    type: 'order',
    project,
    subject: `${project} — Замовлення`,
    name: order.customer.name,
    surname: order.customer.surname,
    phone: order.customer.phone,
    area: order.delivery.area,
    city: order.delivery.city,
    warehouse: order.delivery.warehouse,
    comment: order.delivery.comment,
    items: lines
      .filter(line => line.kind === 'product')
      .flatMap(line => Array<string>(line.quantity).fill(line.sku))
      .join(', '),
    products: lines
      .map(line => `${line.sku} — ${line.title} × ${line.quantity} = ${formatPrice(line.price * line.quantity)}`)
      .join('; '),
    premiumSet: order.premiumSet ? `Так, ${formatPrice(totals.premiumSet)}` : 'Ні',
    fees:
      `Флакон: ${totals.feeUnits} × ${rates.bottleFee} = ${formatPrice(totals.bottle)}; ` +
      `Спрей: ${totals.feeUnits} × ${rates.sprayFee} = ${formatPrice(totals.spray)}; ` +
      `Пакування: ${formatPrice(totals.packing)}`,
    bottleFee: rates.bottleFee,
    sprayFee: rates.sprayFee,
    packingFee: rates.packingFee,
    fop: order.fop ? 'Оплата на ФОП - Так' : 'Оплата на ФОП - Ні',
    fopDiscount: order.fop ? formatPrice(totals.fopDiscount) : '',
    total: formatPrice(totals.total),
    value: totals.total,
    currency: 'UAH',
    source: order.pageUrl,
    ecommerceItems: lines.map(line => ({
      item_id: line.sku,
      item_name: line.title,
      price: line.price,
      quantity: line.quantity,
      ...(line.feeFree ? { fee_free: true } : {}),
    })),
    ...(order.delivery.courier
      ? {
          shipping: {
            type: 'courier',
            street: order.delivery.courier.street,
            street_ref: order.delivery.courier.streetRef,
            house: order.delivery.courier.house,
            flat: order.delivery.courier.flat,
          },
        }
      : order.delivery.type
        ? { shipping: { type: order.delivery.type } }
        : {}),
    transaction_id: `${siteSlug}-${order.attemptId}`,
    attribution: order.attribution,
    ...(input.env === 'test' ? { env: 'test' } : {}),
    ...(input.push ? { push: input.push } : {}),
    ...(order.fop && order.paymentScreenshot ? { paymentScreenshot: order.paymentScreenshot } : {}),
  }
}
