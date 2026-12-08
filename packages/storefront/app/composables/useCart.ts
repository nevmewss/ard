import type { CatalogProduct } from '@limans/contracts/catalog'
import { FEE_FREE_SECTION, orderTotal, type OrderRates } from '@limans/domain/order-total'
import { cartAgainstStock } from '@limans/domain/stock'
import type { CartLine, LinePromo } from '../utils/cartLine'

const STORAGE_KEY = 'cart'

function readCart(): CartLine[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(saved)) {
      return []
    }
    return saved.flatMap(item =>
      typeof item?.sku === 'string' && Number.isInteger(item.quantity) && item.quantity > 0
        ? [
            {
              sku: item.sku,
              quantity: item.quantity,
              ...(item.sale === true && Number.isInteger(item.price) && item.price > 0
                ? { price: item.price, sale: true as const }
                : {}),
            },
          ]
        : []
    )
  } catch {
    return []
  }
}

function saveCart(items: CartLine[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    return true
  } catch {
    return false
  }
}

export function startCart() {
  const cart = useCartStore()
  const stock = useStockStore()

  cart.items = readCart()
  watch(() => cart.items, saveCart, { deep: true })
  watch(
    [() => cart.items, () => stock.hidden, () => stock.caps],
    () => {
      const checked = cartAgainstStock(cart.items, { hidden: stock.hidden, caps: stock.caps })
      if (checked.gone.length === 0 && Object.keys(checked.short).length === 0) {
        return
      }
      // the stock check rebuilds capped lines from sku and quantity only
      cart.items = checked.items.map(line => ({ ...cart.items.find(item => item.sku === line.sku), ...line }))
      cart.short = { ...cart.short, ...checked.short }
      cart.gone = [...new Set([...cart.gone, ...checked.gone])]
    },
    { immediate: true }
  )
}

export function useCart() {
  const cart = useCartStore()
  const stock = useStockStore()
  const catalog = useCatalogStore()
  const checkout = useCheckoutStore()
  const gift = useCabinetGift()
  const push = usePushOffer()
  const { arm: armGame } = useGame()

  const productBySku = computed(
    () => new Map<string, CatalogProduct>((catalog.catalog?.products ?? []).map(product => [product.sku, product]))
  )
  const rows = computed(() =>
    cart.items.flatMap(item => {
      const product = productBySku.value.get(item.sku)
      if (!product) {
        return []
      }
      const fullPrice = item.price ?? product.price
      return [{ product, quantity: item.quantity, fullPrice, price: push.priceOf(fullPrice), sale: item.sale === true }]
    })
  )
  const goneProducts = computed(() => cart.gone.flatMap(sku => productBySku.value.get(sku) ?? []))
  const order = useOrderStore()
  const settings = useSettings()
  const catalogRates = computed<OrderRates>(() => ({
    premiumSetPrice: settings.number('cart.setPrice') ?? 0,
    bottleFee: settings.number('cart.bottleFee') ?? 0,
    sprayFee: settings.number('cart.sprayFee') ?? 0,
    packingFee: settings.number('cart.packingFee') ?? 0,
    fopDiscountPercent: settings.number('cart.fopDiscount') ?? 0,
  }))
  const rates = computed(() => order.serverRates ?? catalogRates.value)
  const hasPrize = computed(() => gift.value !== null || push.gifts.value !== null)
  // several bottles of a gift push are 1 UAH each, as the server counts them
  const prizeCount = computed(() => push.gifts.value?.length ?? (gift.value !== null ? 1 : 0))
  function totalWith(withRates: OrderRates, withoutPush = false) {
    return orderTotal({
      lines: rows.value.map(row => ({
        price: withoutPush ? row.fullPrice : row.price,
        quantity: row.quantity,
        feeFree: row.product.section === FEE_FREE_SECTION,
      })),
      prize: prizeCount.value,
      premiumSet: checkout.premiumSet,
      ...withRates,
      fop: checkout.fop,
    })
  }
  const totals = computed(() => totalWith(rates.value))
  const catalogTotal = computed(() => totalWith(catalogRates.value).total)
  // what the buyer would pay without the push discount, crossed out beside the total
  const fullTotals = computed(() => (push.percent.value === null ? null : totalWith(rates.value, true)))

  function setQuantity(sku: string, quantity: number, promo?: LinePromo) {
    const cap = stock.caps[sku]
    const next = cap === undefined ? quantity : Math.min(quantity, cap)
    cart.short = Object.fromEntries(Object.entries(cart.short).filter(([key]) => key !== sku))
    if (next <= 0) {
      cart.items = cart.items.filter(item => item.sku !== sku)
    } else if (cart.items.some(item => item.sku === sku)) {
      cart.items = cart.items.map(item => (item.sku === sku ? { ...item, quantity: next } : item))
    } else {
      cart.items = [...cart.items, { sku, quantity: next, ...promo }]
    }
  }

  function quantityOf(sku: string): number {
    return cart.items.find(item => item.sku === sku)?.quantity ?? 0
  }

  function add(sku: string, promo?: LinePromo) {
    setQuantity(sku, quantityOf(sku) + 1, promo)
    armGame()
    cart.isOpen = true
  }

  function forget(sku: string) {
    cart.gone = cart.gone.filter(gone => gone !== sku)
  }

  return { rows, goneProducts, totals, fullTotals, catalogTotal, hasPrize, rates, setQuantity, quantityOf, add, forget }
}
