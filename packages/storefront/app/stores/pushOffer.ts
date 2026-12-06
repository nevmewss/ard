import type { PushOffer } from '@limans/domain/push-offer'

export const usePushOfferStore = defineStore('pushOffer', () => {
  const offer = ref<PushOffer | null>(null)
  const pending = ref<{ token: string; text: string; secondsLeft: number } | null>(null)
  const refusedToken = ref('')
  const shownToken = ref('')
  const popup = ref<'gift' | 'wheel' | 'discount' | 'delivery' | null>(null)
  const returnChanges = ref(0)

  return { offer, pending, refusedToken, shownToken, popup, returnChanges }
})
