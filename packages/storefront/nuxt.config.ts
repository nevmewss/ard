export default defineNuxtConfig({
  $meta: { name: 'storefront' },
  modules: ['@pinia/nuxt'],
  app: {
    head: {
      // without viewport-fit=cover iOS reports env(safe-area-inset-*) as 0 and the app draws its bottom menu under the home indicator
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
    },
  },
  css: ['#layers/storefront/app/assets/css/tokens.css', '#layers/storefront/app/assets/css/base.css'],
  pinia: {
    // the module default is only the site's own stores folder, so the layer's stores would not be auto-imported
    storesDirs: ['stores'],
  },
  router: {
    options: {
      scrollBehaviorType: 'smooth',
    },
  },
  routeRules: {
    '/catalog': { redirect: { to: '/', statusCode: 301 } },
  },
  runtimeConfig: {
    apiBase: 'http://localhost:3001',
    site: '',
    siteSections: '',
    catalogTtlSeconds: 60,
    gatewayUrl: 'https://api.storeforge.link/gateway',
    gatewayProject: '',
    gatewayEnv: 'test',
    debugKey: '',
  },
})
