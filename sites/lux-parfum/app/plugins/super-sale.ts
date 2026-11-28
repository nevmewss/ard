export default defineNuxtPlugin(nuxtApp => {
  const { running } = useSuperSale()

  nuxtApp.vueApp.provide(promoPriceKey, product =>
    running.value && product.salePrice !== undefined ? { price: product.salePrice, sale: true } : null
  )

  // app:mounted fires before the layout and the page finish hydrating, the server render has no timer and must match the whole hydration
  onNuxtReady(() => {
    const settings = useSettingsStore()
    watch(() => settings.settings, startSuperSale, { immediate: true })
  })
})
