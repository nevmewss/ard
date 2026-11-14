export type PixelItem = { sku: string; title: string; price: number; quantity: number }

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue: unknown[]
  push: unknown
  loaded: boolean
  version: string
}
type Deferred = unknown[] & Record<string, unknown>
type Ttq = Deferred & {
  methods: string[]
  _i?: Record<string, Deferred>
  _t?: Record<string, number>
  _o?: Record<string, unknown>
  track?: (event: string, data: unknown) => void
  page?: () => void
}
type PixelWindow = Window & {
  fbq?: Fbq
  _fbq?: Fbq
  ttq?: Ttq
  TiktokAnalyticsObject?: string
  dataLayer?: unknown[]
}

const META_SCRIPT = 'https://connect.facebook.net/en_US/fbevents.js'
const TIKTOK_SCRIPT = 'https://analytics.tiktok.com/i18n/pixel/events.js'
const TIKTOK_METHODS = [
  'page',
  'track',
  'identify',
  'instances',
  'debug',
  'on',
  'off',
  'once',
  'ready',
  'alias',
  'group',
  'enableCookie',
  'disableCookie',
  'holdConsent',
  'revokeConsent',
  'grantConsent',
]

function pixelWindow(): PixelWindow {
  return window as PixelWindow
}

function addScript(src: string) {
  const script = document.createElement('script')
  script.async = true
  script.src = src
  document.head.appendChild(script)
}

const metaStarted = new Set<string>()

function startMeta(ids: string[]) {
  const w = pixelWindow()
  if (!w.fbq) {
    createMeta(w)
  }
  const fresh = ids.filter(id => !metaStarted.has(id))
  if (!fresh.length) {
    return
  }
  const first = metaStarted.size === 0
  for (const id of fresh) {
    metaStarted.add(id)
    w.fbq!('init', id)
  }
  if (first) {
    w.fbq!('track', 'PageView')
  }
}

function createMeta(w: PixelWindow) {
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) {
      fbq.callMethod(...args)
    } else {
      fbq.queue.push(args)
    }
  } as Fbq
  fbq.queue = []
  fbq.push = fbq
  fbq.loaded = true
  fbq.version = '2.0'
  w.fbq = fbq
  w._fbq ??= fbq
  addScript(META_SCRIPT)
}

function defer(target: Deferred, method: string) {
  target[method] = (...args: unknown[]) => {
    target.push([method, ...args])
  }
}

function startTiktok(ids: string[]) {
  const w = pixelWindow()
  const missing = ids.filter(id => !w.ttq?._i?.[id])
  if (!missing.length) {
    return
  }
  w.TiktokAnalyticsObject = 'ttq'
  const ttq = (w.ttq ??= [] as unknown as Ttq)
  ttq.methods = TIKTOK_METHODS
  ttq.setAndDefer = defer
  for (const method of TIKTOK_METHODS) {
    defer(ttq, method)
  }
  ttq.instance = (name: string) => {
    const instance = ttq._i?.[name] ?? ([] as unknown as Deferred)
    for (const method of TIKTOK_METHODS) {
      defer(instance, method)
    }
    return instance
  }
  ttq.load = (sdkId: string, options?: unknown) => {
    const instance = [] as unknown as Deferred
    instance._u = TIKTOK_SCRIPT
    ttq._i = { ...ttq._i, [sdkId]: instance }
    ttq._t = { ...ttq._t, [sdkId]: Date.now() }
    ttq._o = { ...ttq._o, [sdkId]: options ?? {} }
    addScript(`${TIKTOK_SCRIPT}?sdkid=${sdkId}&lib=ttq`)
  }
  for (const id of missing) {
    ;(ttq.load as (sdkId: string) => void)(id)
  }
  ttq.page?.()
}

function gtmScript(id: string): string {
  return `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${id}');`
}

function gtmNoscript(id: string): string {
  return `<iframe src="https://www.googletagmanager.com/ns.html?id=${id}" height="0" width="0" style="display:none;visibility:hidden"></iframe>`
}

// Rendered on the server so the snippet sits in the HTML Google asks for; /c/ pages carry an order token in the address, like the pixels they stay without it
export function useGtm() {
  const route = useRoute()
  const site = useSiteStore()
  const { pixelIds } = useSettings()
  const ids = computed(() => (site.testMode || route.path.startsWith('/c/') ? [] : pixelIds('pixels.gtm')))

  useHead({
    script: computed(() =>
      ids.value.map(id => ({ key: `gtm-${id}`, innerHTML: gtmScript(id), tagPriority: 'critical' as const }))
    ),
    noscript: computed(() =>
      ids.value.map(id => ({ key: `gtm-ns-${id}`, innerHTML: gtmNoscript(id), tagPosition: 'bodyOpen' as const }))
    ),
  })
}

export function startPixels() {
  if (useSiteStore().testMode) {
    return
  }
  const { pixelIds } = useSettings()
  watch(
    () => [pixelIds('pixels.meta'), pixelIds('pixels.tiktok')] as const,
    ([metaIds, tiktokIds]) => {
      try {
        if (metaIds.length) {
          startMeta(metaIds)
        }
        if (tiktokIds.length) {
          startTiktok(tiktokIds)
        }
      } catch {
        return
      }
    },
    { immediate: true }
  )
}

function metaData(items: PixelItem[], value: number) {
  return {
    content_ids: items.map(item => item.sku),
    content_type: 'product',
    contents: items.map(item => ({ id: item.sku, quantity: item.quantity, item_price: item.price })),
    value,
    currency: 'UAH',
  }
}

function tiktokData(items: PixelItem[], value: number) {
  return {
    contents: items.map(item => ({
      content_id: item.sku,
      content_name: item.title,
      price: item.price,
      quantity: item.quantity,
    })),
    value,
    currency: 'UAH',
  }
}

export function trackPixels(
  event: 'ViewContent' | 'AddToCart' | 'InitiateCheckout',
  items: PixelItem[],
  value: number
) {
  try {
    const w = pixelWindow()
    w.fbq?.('track', event, metaData(items, value))
    w.ttq?.track?.(event, tiktokData(items, value))
  } catch {
    return
  }
}

function markPurchaseSent(transactionId: string): boolean {
  const key = `purchase:${transactionId}`
  try {
    if (localStorage.getItem(key)) {
      return false
    }
    localStorage.setItem(key, '1')
  } catch {
    return true
  }
  return true
}

export function trackPurchase(items: PixelItem[], value: number, transactionId: string) {
  if (!markPurchaseSent(transactionId)) {
    return
  }
  try {
    const w = pixelWindow()
    w.fbq?.('track', 'Purchase', metaData(items, value), { eventID: transactionId })
    w.ttq?.track?.('CompletePayment', tiktokData(items, value))
  } catch {
    return
  }
}

const PWA_DATA_LAYER_EVENTS = {
  PwaInstallClick: 'pwa_install_click',
  PwaInstallAccepted: 'pwa_install_accepted',
  PwaInstallDismissed: 'pwa_install_dismissed',
  PwaInstalled: 'pwa_installed',
  PwaInappHint: 'pwa_inapp_hint',
} as const

export type PwaPixelEvent = keyof typeof PWA_DATA_LAYER_EVENTS

export function trackPwa(event: PwaPixelEvent) {
  try {
    const w = pixelWindow()
    w.fbq?.('trackCustom', event)
    w.ttq?.track?.(event, {})
    // the array is there only when the Google Tag Manager snippet ran, which it does not on stands
    w.dataLayer?.push({ event: PWA_DATA_LAYER_EVENTS[event] })
  } catch {
    return
  }
}
