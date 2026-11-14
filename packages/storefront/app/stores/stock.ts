export const useStockStore = defineStore('stock', () => {
  const hidden = ref<string[]>([])
  const caps = ref<Record<string, number>>({})
  const hiddenSet = computed(() => new Set(hidden.value))

  return { hidden, caps, hiddenSet }
})
