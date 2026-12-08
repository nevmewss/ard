import type { PwaOfferResponse, PwaPushOpenResponse, PwaWheelResponse } from '@limans/contracts/pwa'
import { pushDiscountPrice, type PushOffer } from '@limans/domain/push-offer'

type OpenAnswer = Extract<PwaPushOpenResponse, { offer: PushOffer | null }>
type OfferAnswer = Extract<PwaOfferResponse, { pending: unknown }>
type WheelAnswer = Extract<PwaWheelResponse, { wheelMl: number }>

const REFUSED_KEY = 'push-refused'
const SHOWN_KEY = 'push-shown'
const PARAM = 'push'
const TIMEOUT_MS = 10_000

function readKey(key: string): string {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function writeKey(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    return
  }
}

let offerVersion = 0

function setOffer(offer: PushOffer | null, windows: boolean) {
  const store = usePushOfferStore()
  offerVersion += 1
  if (store.offer?.token !== offer?.token) {
    store.popup = null
  }
  store.offer = offer
  if (!windows || !offer || offer.token === store.shownToken) {
    return
  }
  // a discount and a free delivery celebrate too (owner 06.12): the window with confetti, like the gift
  const popup = offer.kind !== 'wheel' ? offer.kind : offer.wheelMl === null ? 'wheel' : null
  if (popup) {
    store.popup = popup
    store.shownToken = offer.token
    writeKey(SHOWN_KEY, offer.token)
  }
}

async function open(token: string) {
  try {
    const answer = await $fetch<OpenAnswer>('/api/pwa/push-open', {
      method: 'POST',
      body: { browserId: getBrowserId(), token },
      retry: 0,
      timeout: TIMEOUT_MS,
    })
    usePushOfferStore().pending = null
    setOffer(answer.offer, true)
  } catch {
    // a stand answers 403 to every write and the buyer has nothing to do about it
  }
}

async function refresh() {
  const store = usePushOfferStore()
  const attemptId = savedAttempt()
  const version = offerVersion
  try {
    const answer = await $fetch<OfferAnswer>('/api/pwa/offer', {
      query: { browserId: getBrowserId(), ...(attemptId ? { attemptId } : {}) },
      retry: 0,
      timeout: TIMEOUT_MS,
    })
    // an order taken or a 409 while this answer was on its way already set the newer offer
    if (version !== offerVersion) {
      return
    }
    const changed = JSON.stringify(store.offer) !== JSON.stringify(answer.offer)
    store.pending = answer.pending
    setOffer(answer.offer, true)
    if (changed) {
      store.returnChanges += 1
    }
  } catch {
    // the offer on screen stays as it was, the server checks it again when the order is sent
  }
}

export function startPushOffer() {
  const store = usePushOfferStore()
  const router = useRouter()
  store.refusedToken = readKey(REFUSED_KEY)
  store.shownToken = readKey(SHOWN_KEY)

  onNuxtReady(() => {
    const { query, hash } = router.currentRoute.value
    const token = query[PARAM]
    if (typeof token === 'string') {
      // through the router: a bare history.replaceState leaves the token in its state and the next link puts it back
      router.replace({ query: Object.fromEntries(Object.entries(query).filter(([key]) => key !== PARAM)), hash })
      open(token)
    } else if (isAppDevice()) {
      refresh()
    }
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (isAppDevice() || store.offer !== null)) {
      refresh()
    }
  })
}

export function usePushOffer() {
  const store = usePushOfferStore()

  const percent = computed(() => (store.offer?.kind === 'discount' ? store.offer.percent : null))
  const delivery = computed(() => store.offer?.kind === 'delivery')
  const wheelToSpin = computed(() => store.offer?.kind === 'wheel' && store.offer.wheelMl === null)
  // the 1 UAH bottles of the offer, one entry per bottle ([5, 5, 100]), null when there are none or the buyer took them out
  const gifts = computed<number[] | null>(() => {
    const { offer } = store
    if (!offer || offer.token === store.refusedToken) {
      return null
    }
    if (offer.kind === 'gift') {
      return offer.gifts
    }
    return offer.kind === 'wheel' && offer.wheelMl !== null ? [offer.wheelMl] : null
  })
  // the offer the order sends, PV-6: a gift the buyer took out and a wheel not yet spun are not sent
  const orderToken = computed(() =>
    store.offer && (percent.value !== null || delivery.value || gifts.value !== null) ? store.offer.token : null
  )

  function priceOf(price: number): number {
    return percent.value === null ? price : pushDiscountPrice(price, percent.value)
  }

  function refuseGift() {
    if (store.offer) {
      store.refusedToken = store.offer.token
      writeKey(REFUSED_KEY, store.offer.token)
    }
  }

  async function spinWheel(): Promise<5 | 10 | null> {
    const { offer } = store
    if (offer?.kind !== 'wheel') {
      return null
    }
    try {
      const answer = await $fetch<WheelAnswer>('/api/pwa/wheel', {
        method: 'POST',
        body: { browserId: getBrowserId(), token: offer.token },
        retry: 0,
        timeout: TIMEOUT_MS,
      })
      store.offer = { ...offer, wheelMl: answer.wheelMl }
      return answer.wheelMl
    } catch {
      await refresh()
      return null
    }
  }

  function openPending() {
    return store.pending ? open(store.pending.token) : undefined
  }

  return {
    percent,
    delivery,
    wheelToSpin,
    gifts,
    orderToken,
    priceOf,
    refuseGift,
    spinWheel,
    openPending,
    refresh,
    showOffer: (offer: PushOffer | null) => setOffer(offer, false),
    forgetOffer: () => setOffer(null, false),
  }
}
