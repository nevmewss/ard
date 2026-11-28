export default defineNuxtConfig({
  extends: ['@limans/storefront'],
  compatibilityDate: '2026-09-21',
  css: ['~/assets/css/theme.css', '~/assets/css/overrides.css'],
  app: {
    head: {
      htmlAttrs: { class: 'site-limans' },
      meta: [{ name: 'theme-color', content: '#000' }],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700&family=Open+Sans:wght@400;600;700&display=swap',
        },
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/icon-192.png', type: 'image/png', sizes: '192x192' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },
  runtimeConfig: {
    site: 'limans',
    siteSections: 'men,unisex,mini,women,mini10,sets',
    gatewayProject: 'LIMANS',
  },
})
