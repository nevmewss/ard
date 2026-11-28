export default defineNuxtPlugin(() => {
  const search = useSearchStore()

  useRouter().afterEach(() => search.reset())
})
