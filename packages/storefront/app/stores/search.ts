export const useSearchStore = defineStore('search', () => {
  const query = ref('')
  const brand = ref('')
  const note = ref('')
  const price = ref<{ from: number; to: number } | null>(null)

  function reset() {
    query.value = ''
    brand.value = ''
    note.value = ''
    price.value = null
  }

  return { query, brand, note, price, reset }
})
