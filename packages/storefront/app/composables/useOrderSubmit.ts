import { orderRequestSchema, type OrderRequest } from '@limans/domain/order'
import { cabinetGiftLine, phoneLast9 } from '@limans/domain/cabinet'
import { phoneDigits } from '@limans/domain/phone'
import { MIN_ORDER_PRODUCTS, PREMIUM_SET, type OrderRates } from '@limans/domain/order-total'
import { formatPrice } from '@limans/domain/price'
import { pushGiftLines, type PushOffer } from '@limans/domain/push-offer'

const ATTEMPT_KEY = 'orderAttempt'
const TIMEOUT_MS = 30_000

export function savedAttempt(): string {
  try {
    return sessionStorage.getItem(ATTEMPT_KEY) ?? ''
  } catch {
    return ''
  }
}

function saveAttempt(value: string) {
  try {
    if (value) {
      sessionStorage.setItem(ATTEMPT_KEY, value)
    } else {
      sessionStorage.removeItem(ATTEMPT_KEY)
    }
  } catch {
    return
  }
}

export function totalChangedNotice(total: number): string {
  return `Сума замовлення змінилась, нова сума ${formatPrice(total)}. Підтвердіть замовлення ще раз.`
}

function ratesFrom(answer: Partial<OrderRates>): OrderRates | null {
  const { premiumSetPrice, bottleFee, sprayFee, packingFee, fopDiscountPercent } = answer
  return typeof premiumSetPrice === 'number' &&
    typeof bottleFee === 'number' &&
    typeof sprayFee === 'number' &&
    typeof packingFee === 'number' &&
    typeof fopDiscountPercent === 'number'
    ? { premiumSetPrice, bottleFee, sprayFee, packingFee, fopDiscountPercent }
    : null
}

export function useOrderSubmit() {
  const order = useOrderStore()
  const cart = useCartStore()
  const checkout = useCheckoutStore()
  const gift = useCabinetGift()
  const push = usePushOffer()
  const certificate = useCertificateStore()
  const attribution = useAttributionStore()
  const { rows, totals, rates } = useCart()
  const { remove: removeCertificate } = useCertificate()
  const { text } = useSettings()
  const site = useSiteStore()
  const productTitle = useProductTitle()
  const courierEnabled = Boolean(useSiteConfig().checkout?.courier)

  function requestBody() {
    order.attemptId ||= savedAttempt() || crypto.randomUUID()
    saveAttempt(order.attemptId)
    return {
      attemptId: order.attemptId,
      customer: { name: checkout.name, surname: checkout.surname, phone: checkout.phone },
      delivery:
        checkout.deliveryType === 'courier'
          ? {
              area: checkout.area,
              city: checkout.city,
              warehouse: '',
              comment: checkout.comment,
              courier: {
                street: checkout.street,
                streetRef: checkout.streetRef,
                house: checkout.house,
                flat: checkout.flat,
              },
            }
          : {
              area: checkout.area,
              city: checkout.city,
              warehouse: checkout.warehouse,
              comment: checkout.comment,
              ...(courierEnabled ? { type: checkout.deliveryType } : {}),
            },
      lines: rows.value.map(row => ({
        sku: row.product.sku,
        quantity: row.quantity,
        ...(row.sale ? { sale: true } : {}),
      })),
      ...(certificate.inCart ? { certificate: true } : {}),
      premiumSet: checkout.premiumSet,
      fop: checkout.fop,
      paymentScreenshot: checkout.fop ? checkout.paymentScreenshot || null : null,
      expectedTotal: order.serverTotal ?? totals.value.total,
      pageUrl: location.href,
      attribution: attribution.forSend(),
      browserId: getBrowserId(),
      ...(push.orderToken.value ? { pushToken: push.orderToken.value } : {}),
      ...(isAppMode() ? { fromApp: true } : {}),
    }
  }

  // the 1 UAH bottles of the order as purchase lines: those of a push (one line per volume) or the cabinet gift
  function prizeLines() {
    const pushGifts = push.gifts.value
    if (pushGifts) {
      return pushGiftLines(pushGifts)
    }
    return gift.value ? [{ ...cabinetGiftLine(gift.value), quantity: 1 }] : []
  }

  function reportPurchase(body: OrderRequest, prizes: ReturnType<typeof prizeLines>) {
    const items = [
      ...rows.value.map(row => ({
        sku: row.product.sku,
        title: productTitle(row.product.title),
        price: row.price,
        quantity: row.quantity,
      })),
      ...prizes,
      ...(body.premiumSet
        ? [{ ...PREMIUM_SET, title: text('cart.setTitle'), price: rates.value.premiumSetPrice, quantity: 1 }]
        : []),
    ]
    trackPurchase(items, body.expectedTotal, `${site.slug}-${body.attemptId}`)
  }

  function succeed(
    orderNumber: string | null,
    total: number,
    withCertificate: boolean,
    giftMl: number | null,
    prizes: ReturnType<typeof prizeLines>
  ) {
    rememberOrder(
      rows.value.map(row => ({
        sku: row.product.sku,
        title: productTitle(row.product.title),
        volumeMl: row.product.volumeMl,
        image: row.product.image.small,
        price: row.price,
        quantity: row.quantity,
      })),
      cabinetExtras(totals.value, {
        setTitle: text('cart.setTitle'),
        sprayLabel: useSiteConfig().cart.sprayLabel,
        prize:
          prizes.length === 0
            ? null
            : prizes.map(line => (line.quantity > 1 ? `${line.title} × ${line.quantity}` : line.title)).join(', '),
        certificate: withCertificate,
        fopPercent: rates.value.fopDiscountPercent,
      }),
      total,
      orderNumber,
      phoneLast9(phoneDigits(checkout.phone)),
      order.attemptId
    )
    rememberOrderBuyer(checkout.name, checkout.surname, phoneLast9(phoneDigits(checkout.phone)))
    order.thanks = { orderNumber, total, certificate: withCertificate }
    order.attemptId = ''
    saveAttempt('')
    order.serverTotal = null
    order.serverRates = null
    order.notice = ''
    cart.items = []
    cart.short = {}
    checkout.reset()
    removeCertificate()
    cart.isOpen = false
    if (giftMl) {
      forgetGift()
    }
    refreshGift()
  }

  function fail() {
    order.notice = `Виникла помилка. Ваше замовлення не вдається оформити. Наберіть нас по телефону або напишіть у Viber ${text('contacts.viber')}`
    order.failed = true
  }

  function dropUnknown(skus: string[]) {
    cart.items = cart.items.filter(item => !skus.includes(item.sku))
    cart.gone = [...new Set([...cart.gone, ...skus])]
    order.notice = ''
    checkout.step = 0
    reloadCatalog()
  }

  function backToCart() {
    order.notice = ''
    order.minimumShown = true
    checkout.step = 0
    reloadCatalog()
  }

  async function submit() {
    if (order.sending) {
      return
    }
    if (totals.value.products < MIN_ORDER_PRODUCTS) {
      backToCart()
      return
    }
    const parsed = orderRequestSchema.safeParse(requestBody())
    if (!parsed.success) {
      order.notice = 'Перевірте дані замовлення.'
      return
    }
    const giftMl = gift.value
    const prizes = prizeLines()
    order.sending = true
    order.failed = false
    order.notice = ''
    try {
      const response = await $fetch.raw('/api/orders', {
        method: 'POST',
        body: parsed.data,
        ignoreResponseError: true,
        retry: 0,
        timeout: TIMEOUT_MS,
      })
      const answer = response._data as
        | (Partial<OrderRates> & {
            orderNumber?: string | null
            total?: number
            skus?: string[]
            minimum?: number
            pushOffer?: PushOffer | null
          })
        | undefined
      if (response.status === 200) {
        reportPurchase(parsed.data, prizes)
        succeed(answer?.orderNumber ?? null, parsed.data.expectedTotal, parsed.data.certificate, giftMl, prizes)
        if (parsed.data.pushToken) {
          push.forgetOffer()
        }
      } else if (response.status === 409 && typeof answer?.total === 'number') {
        order.serverTotal = answer.total
        order.serverRates = ratesFrom(answer)
        order.notice = totalChangedNotice(answer.total)
        if (answer.pushOffer !== undefined) {
          push.showOffer(answer.pushOffer)
        }
        reloadCatalog()
        refreshGift()
      } else if (response.status === 422 && answer?.skus) {
        dropUnknown(answer.skus)
      } else if (response.status === 422 && answer?.minimum) {
        backToCart()
      } else if (response.status === 400) {
        order.notice = 'Перевірте дані замовлення.'
      } else {
        fail()
      }
    } catch {
      fail()
    } finally {
      order.sending = false
    }
  }

  return { submit }
}
