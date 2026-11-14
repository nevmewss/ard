export default defineNuxtConfig({
  extends: ['@limans/storefront'],
  compatibilityDate: '2026-09-21',
  css: ['~/assets/css/theme.css', '~/assets/css/overrides.css'],
  app: {
    head: {
      htmlAttrs: { class: 'site-one-parfum' },
      meta: [{ name: 'theme-color', content: '#ffffff' }],
      link: [
        { rel: 'icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },
  runtimeConfig: {
    site: 'one-parfum',
    siteSections: 'men,unisex,mini,women,mini10',
    gatewayProject: 'ONE-PARFUM',
  },
})
