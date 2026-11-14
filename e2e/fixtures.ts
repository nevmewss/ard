import { test as base, expect } from '@playwright/test'

const META_SCRIPT_URL = 'https://connect.facebook.net/en_US/fbevents.js'
const TIKTOK_SCRIPT_URL = 'https://analytics.tiktok.com/i18n/pixel/events.js'

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/^https?:\/\/(?!localhost)/, route => route.abort())
    await context.route(META_SCRIPT_URL, route => route.fulfill({ contentType: 'application/javascript', body: '' }))
    await context.route(`${TIKTOK_SCRIPT_URL}**`, route =>
      route.fulfill({ contentType: 'application/javascript', body: '' })
    )
    await use(context)
  },
})

export { expect }
