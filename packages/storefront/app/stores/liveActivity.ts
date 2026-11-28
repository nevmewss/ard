export const useLiveActivityStore = defineStore('liveActivity', () => {
  const visitors = ref<number | null>(null)
  const checkouts = ref<number | null>(null)

  return { visitors, checkouts }
})
