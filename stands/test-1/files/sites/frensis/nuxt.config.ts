export default defineNuxtConfig({
  extends: ['@limans/storefront'],
  compatibilityDate: '2026-09-21',
  css: ['~/assets/css/theme.css', '~/assets/css/overrides.css'],
  app: {
    head: {
      htmlAttrs: { class: 'site-makeup' },
      meta: [{ name: 'theme-color', content: '#ffffff' }],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/icon-192.png', type: 'image/png', sizes: '192x192' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },
  runtimeConfig: {
    // the data slug of the base site: catalog, prices and orders come from its rows, a slug of its own needs a migration that adds the site
    site: 'frensis',
    siteSections: 'men,unisex,mini,women,mini10',
    gatewayProject: 'FRENSIS',
  },
})
