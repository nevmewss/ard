import { isValidPhone, phoneDigits } from '@limans/domain/phone'
import { phoneLast9, type CabinetTotalKind, type GiftVolume, type StatusGroup } from '@limans/domain/cabinet'
import { certificateLine, type OrderTotal } from '@limans/domain/order-total'
import { formatPrice } from '@limans/domain/price'
import type {
  CabinetConfirmationResponse,
  CabinetConfirmResponse,
  CabinetGiftResponse,
  CabinetMeResponse,
  CabinetOrder as ServerOrder,
  CabinetPlayResponse,
  CabinetStatusResponse,
} from '@limans/contracts/cabinet'

export type CabinetStatus = 'new' | 'confirmed' | 'shipped' | 'received' | 'cancelled'

export type CabinetLine = {
  sku: string
  title: string
  volumeMl: number | null
  image: string | null
  price: number
  quantity: number
}

export type CabinetExtraKind = CabinetTotalKind | 'certificate'

export type CabinetExtra = {
  kind: CabinetExtraKind
  label: string
  count: number | null
  amount: number
}

export type CabinetOrder = {
  number: string
  date: string
  status: CabinetStatus
  statusLabel: string
  lines: CabinetLine[]
  extras: CabinetExtra[]
  total: number
  ttn: string
}

export type CabinetFreshOrder = CabinetOrder & { phone9: string; attemptId?: string; createdAt?: number }

/** guest - the pair came from the order form, so the buyer has not entered an SMS code on this browser yet. */
export type CabinetBuyer = { name: string; phone: string; game: boolean; guest: boolean; checkedAt: number }

export type CabinetConfirmScreen = 'loading' | 'order' | 'confirmed' | 'already' | 'dead' | 'down'

type ExtrasOptions = {
  setTitle: string
  sprayLabel?: string
  prize: string | null
  certificate: boolean
  fopPercent: number
}

const STATUS_LABELS: Record<StatusGroup, string> = {
  new: 'Новий',
  processing: 'В обробці',
  shipped: 'Відправлено',
  arrived: 'У відділенні',
  done: 'Отримано',
  failed: 'Скасовано',
  refunded: 'Повернено',
  unknown: 'В обробці',
}

const STATUS_CLASSES: Record<StatusGroup, CabinetStatus> = {
  new: 'new',
  processing: 'confirmed',
  shipped: 'shipped',
  arrived: 'shipped',
  done: 'received',
  failed: 'cancelled',
  refunded: 'cancelled',
  unknown: 'confirmed',
}

const SET_TITLE_FALLBACK = 'Преміальний набір'

// the fee row a site may name otherwise: EMILORA sells gels with a pump, not a spray
export const SPRAY_LABEL_FALLBACK = 'Спрей'

const TOTAL_LABELS: Record<Exclude<CabinetTotalKind, 'set' | 'other'>, string> = {
  bottle: 'Флакон',
  spray: 'Спрей',
  packing: 'Пакування',
  prize: 'Подарунок',
  fop: 'Знижка при оплаті на ФОП',
  discount: 'Знижка',
  shipping: 'Доставка',
}

const RESEND_SECONDS = 30
const REFRESH_MS = 60_000
// OpenCart limits (#731140): /orders behind /me at most every 5 minutes, guest /status at most every minute
const ORDERS_REFRESH_MS = 5 * 60_000
const FRESH_TTL_MS = 24 * 60 * 60 * 1000
const TIMEOUT_MS = 30_000
const MARKER = 'cabinet=1'
const FRESH_KEY = 'cabinet-fresh-order'
const BUYER_KEY = 'cabinet-buyer'
const BUYER_CHECK_MS = 24 * 60 * 60 * 1000
const TRY_LATER = 'Спробуйте пізніше'

type Reply<T> = { status: number; data: (T & { error?: string }) | undefined }

// Module-level on purpose: the cabinet, the cart and the checkout read one buyer state.
const state = reactive({
  open: false,
  screen: 'login' as 'login' | 'code' | 'orders' | 'loading',
  tab: 'orders' as 'orders' | 'game',
  authed: false,
  phone: '',
  phoneError: '',
  codeError: '',
  resend: 0,
  busy: false,
  loadError: false,
  playFailed: false,
  fresh: null as CabinetFreshOrder | null,
  me: null as CabinetMeResponse | null,
  buyer: null as CabinetBuyer | null,
})
const gift = reactive({ volumeMl: null as GiftVolume | null, phone9: '' })
let resendTimer: ReturnType<typeof setInterval> | undefined
let refreshedAt = 0
let refreshing = false

async function request<T>(path: string, method: 'GET' | 'POST', body?: object): Promise<Reply<T>> {
  try {
    const response = await $fetch.raw(`/api/cabinet/${path}`, {
      method,
      body,
      ignoreResponseError: true,
      retry: 0,
      timeout: TIMEOUT_MS,
    })
    return { status: response.status, data: response._data as Reply<T>['data'] }
  } catch {
    return { status: 0, data: undefined }
  }
}

// The session cookie is HttpOnly; the API sets this plain cookie beside it, so the page knows a session may be alive.
function hasSessionMarker(): boolean {
  try {
    return document.cookie.split('; ').includes(MARKER)
  } catch {
    return false
  }
}

function setGift(volumeMl: GiftVolume | null, phone: string) {
  gift.volumeMl = volumeMl
  gift.phone9 = volumeMl === null ? '' : phoneLast9(phone)
}

export function forgetGift() {
  setGift(null, '')
}

function saveBuyer(buyer: CabinetBuyer | null) {
  state.buyer = buyer
  try {
    if (buyer) {
      localStorage.setItem(BUYER_KEY, JSON.stringify(buyer))
    } else {
      localStorage.removeItem(BUYER_KEY)
    }
  } catch {
    return
  }
}

function buyerFromMe(data: CabinetMeResponse): CabinetBuyer {
  return { name: data.name, phone: data.phone, game: data.game.available, guest: false, checkedAt: Date.now() }
}

function savedBuyer(): CabinetBuyer | null {
  try {
    const saved = JSON.parse(localStorage.getItem(BUYER_KEY) ?? 'null')
    if (!saved || typeof saved.name !== 'string' || typeof saved.phone !== 'string') {
      return null
    }
    return {
      name: saved.name,
      phone: saved.phone,
      game: saved.game === true,
      guest: saved.guest === true,
      checkedAt: typeof saved.checkedAt === 'number' ? saved.checkedAt : 0,
    }
  } catch {
    return null
  }
}

// /me asks OpenCart, so a page load asks it at most once a day; that call also extends the session and the OpenCart token.
export async function restoreBuyer() {
  const saved = savedBuyer()
  if (!hasSessionMarker()) {
    saveBuyer(saved?.guest ? saved : null)
    return
  }
  state.buyer = saved
  if (saved && !saved.guest && Date.now() - saved.checkedAt < BUYER_CHECK_MS) {
    return
  }
  const { status, data } = await request<CabinetMeResponse>('me', 'GET')
  if (status === 200 && data) {
    saveBuyer(buyerFromMe(data))
  } else if (status === 401) {
    saveBuyer(saved?.guest ? saved : null)
  }
}

export function rememberOrderBuyer(name: string, surname: string, phone9: string) {
  if (state.buyer && !state.buyer.guest) {
    return
  }
  saveBuyer({ name: `${name} ${surname}`.trim(), phone: `0${phone9}`, game: false, guest: true, checkedAt: Date.now() })
}

function dropSession() {
  state.authed = false
  state.me = null
  saveBuyer(null)
  state.tab = 'orders'
  state.playFailed = false
  setGift(null, '')
}

// Anonymous visitors have no marker cookie and make no request. The pending attemptId lets a retried order keep the gift its first try took.
export async function refreshGift() {
  if (!hasSessionMarker()) {
    setGift(null, '')
    return
  }
  const attemptId = savedAttempt()
  const { status, data } = await request<CabinetGiftResponse>(
    `gift${attemptId ? `?attemptId=${attemptId}` : ''}`,
    'GET'
  )
  if (status === 200 && data) {
    setGift(data.volumeMl, data.phone)
  } else if (status === 401) {
    setGift(null, '')
    if (!state.buyer?.guest) {
      saveBuyer(null)
    }
  }
}

// The gift line follows the phone typed at checkout: another number gets no gift, as on the server.
export function useCabinetGift() {
  const checkout = useCheckoutStore()
  const push = usePushOffer()
  return computed<GiftVolume | null>(() => {
    // an order that carries a push token never takes the cabinet gift, the server leaves it for the next order (PO-7)
    if (push.orderToken.value !== null) {
      return null
    }
    const typed = phoneDigits(checkout.phone)
    if (gift.phone9 && isValidPhone(typed) && phoneLast9(typed) !== gift.phone9) {
      return null
    }
    return gift.volumeMl
  })
}

export function lineVolume(line: CabinetLine): string {
  return line.volumeMl && !line.title.includes(`${line.volumeMl} мл`) ? `${line.volumeMl} мл` : ''
}

export function cabinetPrice(uah: number): string {
  return formatPrice(Math.round(uah))
}

export function formatPhone(digits: string): string {
  return `+38 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8, 10)}`
}

export function formatDate(date: Date, timeZone?: string): string {
  return date.toLocaleString('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  })
}

export function cabinetExtras(total: OrderTotal, options: ExtrasOptions): CabinetExtra[] {
  const extras: CabinetExtra[] = [
    { kind: 'bottle', label: 'Флакон', count: total.feeUnits, amount: total.bottle },
    { kind: 'spray', label: options.sprayLabel ?? SPRAY_LABEL_FALLBACK, count: total.feeUnits, amount: total.spray },
    { kind: 'packing', label: 'Пакування', count: null, amount: total.packing },
  ]
  if (total.premiumSet > 0) {
    extras.push({ kind: 'set', label: options.setTitle, count: null, amount: total.premiumSet })
  }
  if (options.prize) {
    extras.push({ kind: 'prize', label: options.prize, count: null, amount: total.prize })
  }
  if (options.certificate) {
    const { title, price } = certificateLine()
    extras.push({ kind: 'certificate', label: title, count: null, amount: price })
  }
  if (total.fopDiscount > 0) {
    extras.push({
      kind: 'fop',
      label: `Знижка при оплаті на ФОП, ${options.fopPercent}%`,
      count: null,
      amount: -total.fopDiscount,
    })
  }
  return extras
}

function saveFresh(order: CabinetFreshOrder | null) {
  try {
    if (order) {
      localStorage.setItem(FRESH_KEY, JSON.stringify(order))
    } else {
      localStorage.removeItem(FRESH_KEY)
    }
  } catch {
    return
  }
}

function readFresh(): CabinetFreshOrder | null {
  try {
    const saved = JSON.parse(localStorage.getItem(FRESH_KEY) ?? 'null')
    const valid =
      saved &&
      Array.isArray(saved.lines) &&
      Array.isArray(saved.extras) &&
      typeof saved.total === 'number' &&
      typeof saved.number === 'string' &&
      typeof saved.phone9 === 'string'
    return valid ? saved : null
  } catch {
    return null
  }
}

export function rememberOrder(
  lines: CabinetLine[],
  extras: CabinetExtra[],
  total: number,
  orderNumber: string | null,
  phone9: string,
  attemptId: string
) {
  state.fresh = {
    phone9,
    attemptId,
    number: orderNumber ?? '',
    date: formatDate(new Date()),
    status: 'new',
    statusLabel: STATUS_LABELS.new,
    lines,
    extras,
    total,
    ttn: '',
    createdAt: Date.now(),
  }
  saveFresh(state.fresh)
}

function isFinalOrder(order: CabinetOrder): boolean {
  return order.status === 'received' || order.status === 'cancelled'
}

function pruneFresh() {
  const { fresh, me } = state
  if (!fresh || !me) {
    return
  }
  const listed = me.orders.some(order => order.number === fresh.number)
  if (listed || Date.now() - (fresh.createdAt ?? 0) > FRESH_TTL_MS) {
    state.fresh = null
    saveFresh(null)
  }
}

function applyFreshStatus(group: StatusGroup) {
  if (!state.fresh) {
    return
  }
  state.fresh.status = STATUS_CLASSES[group]
  state.fresh.statusLabel = STATUS_LABELS[group]
  saveFresh(state.fresh)
}

async function refreshFreshStatus() {
  const attemptId = state.fresh?.attemptId
  if (state.authed || !attemptId) {
    return
  }
  const { status, data } = await request<CabinetStatusResponse>(`status?attemptId=${attemptId}`, 'GET')
  if (status === 200 && data?.statusGroup) {
    applyFreshStatus(data.statusGroup)
  }
}

type SiteFees = { setTitle: string; sprayLabel: string; bottleFee: number; sprayFee: number }

// the fee row is the gateway's units x fee, while the lines may have been changed by the manager since
function feeCount(amount: number, fee: number): number | null {
  const count = fee > 0 ? amount / fee : 0
  return Number.isInteger(count) && count > 0 ? count : null
}

function mapExtras(order: ServerOrder, site: SiteFees): CabinetExtra[] {
  const goods = order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
  if (order.totals.length > 0) {
    const extras = order.totals.map((row): CabinetExtra => {
      const label =
        row.kind === 'set'
          ? site.setTitle
          : row.kind === 'other'
            ? row.title
            : row.kind === 'spray'
              ? site.sprayLabel
              : TOTAL_LABELS[row.kind]
      const count =
        row.kind === 'bottle'
          ? feeCount(row.amount, site.bottleFee)
          : row.kind === 'spray'
            ? feeCount(row.amount, site.sprayFee)
            : null
      return { kind: row.kind, label, count, amount: row.amount }
    })
    // a gateway option OpenCart kept in its total but not as a row would otherwise leave the rows short of "Разом"
    const rest = Math.round((order.total - goods - extras.reduce((sum, extra) => sum + extra.amount, 0)) * 100) / 100
    if (Math.round(rest) !== 0) {
      extras.push({ kind: 'other', label: 'Додатково', count: null, amount: rest })
    }
    if (order.shownFopDiscount > 0 && !extras.some(extra => extra.kind === 'fop')) {
      extras.push({ kind: 'fop', label: TOTAL_LABELS.fop, count: null, amount: -order.shownFopDiscount })
    }
    return extras
  }
  const rest = Math.round((order.total + order.fopDiscount - goods) * 100) / 100
  const extras: CabinetExtra[] = []
  if (Math.round(rest) > 0) {
    extras.push({ kind: 'other', label: 'Додатково', count: null, amount: rest })
  }
  const discount = order.fopDiscount || order.shownFopDiscount
  if (discount > 0) {
    extras.push({ kind: 'fop', label: TOTAL_LABELS.fop, count: null, amount: -discount })
  }
  return extras
}

// OpenCart sends "YYYY-MM-DD HH:MM:SS" in shop time: it is shown as written, not shifted to the browser zone.
function mapOrder(order: ServerOrder, site: SiteFees): CabinetOrder {
  return {
    number: order.number,
    date: formatDate(new Date(`${order.date.replace(' ', 'T')}Z`), 'UTC'),
    status: STATUS_CLASSES[order.statusGroup],
    statusLabel: STATUS_LABELS[order.statusGroup],
    lines: order.lines.map(line => ({
      sku: line.sku,
      title: line.title,
      volumeMl: line.volumeMl,
      image: line.image,
      price: line.price,
      quantity: line.quantity,
    })),
    extras: mapExtras(order, site),
    total: Math.round((order.total - order.shownFopDiscount) * 100) / 100,
    ttn: order.ttn,
  }
}

export function useCabinet() {
  async function loadMe(): Promise<boolean> {
    const { status, data } = await request<CabinetMeResponse>('me', 'GET')
    if (status === 200 && data) {
      state.me = data
      state.phone = data.phone
      saveBuyer(buyerFromMe(data))
      state.authed = true
      state.loadError = false
      refreshedAt = Date.now()
      pruneFresh()
      await refreshGift()
      return true
    }
    if (status === 401) {
      dropSession()
    } else {
      state.loadError = true
    }
    return false
  }

  async function show() {
    state.open = true
    state.fresh ??= readFresh()
    state.tab = 'orders'
    state.loadError = false
    state.screen = state.authed || state.fresh ? 'orders' : 'loading'
    const loaded = await loadMe()
    if (!loaded && state.loadError && state.screen === 'loading' && hasSessionMarker()) {
      return
    }
    if (!state.authed && !state.fresh) {
      state.screen = 'login'
    } else if (state.screen === 'loading') {
      state.screen = 'orders'
    }
    await refreshFreshStatus()
  }

  function close() {
    state.open = false
  }

  function goLogin() {
    state.screen = 'login'
    state.phoneError = ''
  }

  function startResend() {
    clearInterval(resendTimer)
    state.resend = RESEND_SECONDS
    resendTimer = setInterval(() => {
      state.resend -= 1
      if (state.resend <= 0) {
        clearInterval(resendTimer)
      }
    }, 1000)
  }

  async function sendCode(digits: string) {
    if (!isValidPhone(digits)) {
      state.phoneError = 'Введіть номер у форматі +38 (0XX) XXX-XX-XX'
      return
    }
    if (state.busy) {
      return
    }
    state.busy = true
    state.phoneError = ''
    const { status, data } = await request('code', 'POST', { phone: digits })
    state.busy = false
    if (status !== 200) {
      state.phoneError = data?.error === 'invalid_request' ? 'Введіть номер у форматі +38 (0XX) XXX-XX-XX' : TRY_LATER
      return
    }
    state.phone = digits
    state.codeError = ''
    state.screen = 'code'
    startResend()
  }

  async function resendCode() {
    if (state.resend > 0 || state.busy) {
      return
    }
    state.busy = true
    state.codeError = ''
    const { status } = await request('code', 'POST', { phone: state.phone })
    state.busy = false
    if (status !== 200) {
      state.codeError = TRY_LATER
      return
    }
    startResend()
  }

  async function checkCode(code: string) {
    if (state.busy) {
      return
    }
    state.busy = true
    state.codeError = ''
    const { status, data } = await request('login', 'POST', { phone: state.phone, code })
    if (status !== 200) {
      state.busy = false
      state.codeError = data?.error === 'wrong_code' ? 'Невірний код' : TRY_LATER
      return
    }
    state.authed = true
    await loadMe()
    state.busy = false
    state.tab = 'orders'
    state.screen = state.authed ? 'orders' : 'login'
  }

  async function play(): Promise<GiftVolume | null> {
    state.playFailed = false
    const { status, data } = await request<CabinetPlayResponse>('play', 'POST')
    if (status === 200 && data && state.me) {
      state.me.game = { available: false, win: data.win }
      if (state.buyer) {
        saveBuyer({ ...state.buyer, game: false })
      }
      await refreshGift()
      return data.win.volumeMl
    }
    if (status === 401) {
      dropSession()
      state.screen = 'login'
    }
    state.playFailed = true
    return null
  }

  return { state, show, close, goLogin, sendCode, resendCode, checkCode, play }
}

function canRefresh(): boolean {
  return (
    state.open &&
    (state.authed || Boolean(state.fresh?.attemptId)) &&
    state.screen === 'orders' &&
    state.tab === 'orders' &&
    !state.busy &&
    document.visibilityState === 'visible'
  )
}

// Silent: a failed or stale answer changes nothing, and an answer that lands after the buyer went to the game would overwrite state.me.game that /play just set.
// The ticker runs every REFRESH_MS, so a second of slack keeps a tick that lands a few ms early from skipping a whole period.
function refreshDue(): boolean {
  return Date.now() - refreshedAt >= (state.authed ? ORDERS_REFRESH_MS : REFRESH_MS) - 1_000
}

async function refreshQuietly() {
  if (refreshing || !canRefresh() || !refreshDue()) {
    return
  }
  refreshing = true
  if (!state.authed) {
    await refreshFreshStatus()
    refreshing = false
    refreshedAt = Date.now()
    return
  }
  const { status, data } = await request<CabinetMeResponse>('me', 'GET')
  refreshing = false
  if (status === 200 && data) {
    if (!canRefresh()) {
      return
    }
    state.me = data
    state.phone = data.phone
    saveBuyer(buyerFromMe(data))
    refreshedAt = Date.now()
    pruneFresh()
    await refreshGift()
  } else if (status === 401) {
    dropSession()
    if (!state.fresh) {
      state.screen = 'login'
    }
  }
}

export function useCabinetRefresh() {
  let timer: ReturnType<typeof setInterval> | undefined

  function onVisible() {
    refreshQuietly()
  }

  function stop() {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisible)
  }

  watch(
    () => state.open,
    open => {
      stop()
      if (open) {
        timer = setInterval(refreshQuietly, REFRESH_MS)
        document.addEventListener('visibilitychange', onVisible)
      }
    }
  )
  onBeforeUnmount(stop)
}

export function useCabinetData() {
  const { text, number } = useSettings()
  const siteFees: SiteFees = {
    setTitle: text('cart.setTitle') || SET_TITLE_FALLBACK,
    sprayLabel: useSiteConfig().cart.sprayLabel ?? SPRAY_LABEL_FALLBACK,
    bottleFee: number('cart.bottleFee') ?? 0,
    sprayFee: number('cart.sprayFee') ?? 0,
  }
  const orders = computed<CabinetOrder[]>(() => {
    const { fresh, me } = state
    if (!state.authed || !me) {
      return fresh ? [fresh] : []
    }
    const list = me.orders.map(order => mapOrder(order, siteFees))
    if (fresh && fresh.phone9 === phoneLast9(me.phone) && !list.some(order => order.number === fresh.number)) {
      return [fresh, ...list]
    }
    return list
  })

  const plates = computed(() => {
    if (state.authed && state.me) {
      return state.me.plates
    }
    const list = orders.value
    return {
      ordersCount: list.length,
      spent: list.reduce((sum, order) => sum + order.total, 0),
      gifts: list.flatMap(order => order.extras).filter(extra => extra.kind === 'prize').length,
      totalDiscount: 0,
    }
  })

  const current = computed(() => {
    const first = orders.value[0]
    if (!first) {
      return null
    }
    if (!state.authed || !state.me || first === state.fresh) {
      return isFinalOrder(first) ? null : first
    }
    return orders.value.find(order => order.number === state.me?.currentNumber) ?? null
  })

  const win = computed(() => state.me?.game.win ?? null)
  const prize = computed(() => (win.value && !win.value.used ? win.value.volumeMl : null))
  const gameShown = computed(() => Boolean(state.authed && state.me && (state.me.game.available || state.me.game.win)))

  return { orders, plates, current, win, prize, gameShown }
}

function confirmationScreen(data: CabinetConfirmationResponse | undefined): CabinetConfirmScreen {
  switch (data?.state) {
    case 'order':
      return 'order'
    case 'already_confirmed':
      return 'already'
    case 'dead':
      return 'dead'
    default:
      return 'down'
  }
}

export function useCabinetConfirmation(token: string) {
  const { text, number } = useSettings()
  const siteFees: SiteFees = {
    setTitle: text('cart.setTitle') || SET_TITLE_FALLBACK,
    sprayLabel: useSiteConfig().cart.sprayLabel ?? SPRAY_LABEL_FALLBACK,
    bottleFee: number('cart.bottleFee') ?? 0,
    sprayFee: number('cart.sprayFee') ?? 0,
  }
  const screen = ref<CabinetConfirmScreen>('loading')
  const order = ref<CabinetOrder | null>(null)
  const sending = ref(false)
  const failed = ref(false)

  async function load() {
    screen.value = 'loading'
    const { status, data } = await request<CabinetConfirmationResponse>(
      `confirmation?token=${encodeURIComponent(token)}`,
      'GET'
    )
    const reply = status === 200 ? data : undefined
    order.value = reply && 'order' in reply ? mapOrder(reply.order, siteFees) : null
    screen.value = confirmationScreen(reply)
  }

  async function confirm() {
    if (sending.value) {
      return
    }
    sending.value = true
    failed.value = false
    const { status, data } = await request<CabinetConfirmResponse>('confirm', 'POST', { token })
    sending.value = false
    if (status === 200 && data?.state === 'confirmed') {
      order.value = mapOrder(data.order, siteFees)
      screen.value = 'confirmed'
    } else {
      failed.value = true
      await load()
    }
  }

  return { screen, order, sending, failed, load, confirm }
}
