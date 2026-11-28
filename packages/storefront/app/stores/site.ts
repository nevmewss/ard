export const useSiteStore = defineStore('site', () => {
  const slug = ref('')
  const testMode = ref(false)

  return { slug, testMode }
})
