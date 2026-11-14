export default defineNuxtPlugin(() => {
  const { site, gatewayEnv } = useRuntimeConfig()
  const store = useSiteStore()
  store.slug = site
  store.testMode = gatewayMode(gatewayEnv) === 'test'
})
