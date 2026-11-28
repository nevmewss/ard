import type { OrderRates } from '@limans/domain/order-total'

export const useOrderStore = defineStore('order', () => {
  const attemptId = ref('')
  const sending = ref(false)
  const serverTotal = ref<number | null>(null)
  const serverRates = ref<OrderRates | null>(null)
  const notice = ref('')
  const failed = ref(false)
  const minimumShown = ref(false)
  const thanks = ref<{ orderNumber: string | null; total: number; certificate: boolean } | null>(null)

  return { attemptId, sending, serverTotal, serverRates, notice, failed, minimumShown, thanks }
})
