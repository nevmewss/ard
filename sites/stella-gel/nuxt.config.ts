export default defineNuxtConfig({
  extends: ['@limans/storefront'],
  compatibilityDate: '2026-09-21',
  css: ['~/assets/css/theme.css', '~/assets/css/overrides.css'],
  app: {
    head: {
      htmlAttrs: { class: 'site-stella-gel' },
      meta: [{ name: 'theme-color', content: '#0c0c0c' }],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/icon-192.png', type: 'image/png', sizes: '192x192' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },
  runtimeConfig: {
    site: 'stella-gel',
    // the header is still required by the backend, but the sections shown are the ones switched on in the admin (site_sections)
    siteSections: 'men,unisex,mini,women,mini10,gel250,gel30',
    gatewayProject: 'STELLA-GEL',
  },
})
