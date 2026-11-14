export default defineNuxtConfig({
  extends: ['@limans/storefront'],
  compatibilityDate: '2026-09-21',
  css: ['~/assets/css/theme.css'],
  app: {
    head: {
      htmlAttrs: { class: 'site-beauty' },
      link: [
        { rel: 'icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },
  runtimeConfig: {
    site: 'beauty',
    siteSections: 'men,unisex,mini,women,mini10',
    gatewayProject: 'BEAUTY-PARFUM',
  },
})
