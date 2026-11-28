// Stand only: every visitor gets an unopened discount push, so the bar and its timer show without a real push.
// The stand cannot write, so "Відкрити" applies the discount here instead of through the API.
import type { PushOffer } from '@limans/domain/push-offer'

const DEMO: PushOffer = { kind: 'discount', token: 'stand-demo', percent: 20 }
const TEXT = 'Знижка 20% на все'

export default defineNuxtPlugin(() => {
  const store = usePushOfferStore()
  const { showOffer } = usePushOffer()
  const deadline = Date.now() + 24 * 60 * 60 * 1000
  let opened = false

  const showPending = () => {
    if (opened || store.pending || store.offer) {
      return
    }
    store.pending = { token: DEMO.token, text: TEXT, secondsLeft: Math.ceil((deadline - Date.now()) / 1000) }
  }

  onNuxtReady(showPending)
  // an installed app asks the production API, which knows no such push and clears the bar
  watch(() => store.pending, showPending)

  document.addEventListener(
    'click',
    event => {
      if (!(event.target instanceof Element) || !event.target.closest('.push-offer-banner.pending .push-offer-banner__button')) {
        return
      }
      event.stopPropagation()
      opened = true
      store.pending = null
      showOffer(DEMO)
    },
    true
  )
})
