export const useCertificateStore = defineStore('certificate', () => {
  const ready = ref(false)
  const taken = ref(false)
  const inCart = ref(false)
  const refusals = ref(0)
  const refusedAt = ref(0)
  const shown = ref(false)

  return { ready, taken, inCart, refusals, refusedAt, shown }
})
