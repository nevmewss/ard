import type { Page } from '@playwright/test'

const META_SCRIPT_URL = 'https://connect.facebook.net/en_US/fbevents.js'
const TIKTOK_SCRIPT_URL = 'https://analytics.tiktok.com/i18n/pixel/events.js'

export type MetaRecord = { pixel: 'meta'; args: unknown[] }
export type TikTokRecord = { pixel: 'tiktok'; method: string; args: unknown[] }
export type PixelRecord = MetaRecord | TikTokRecord

export function isMetaRecord(record: PixelRecord): record is MetaRecord {
  return record.pixel === 'meta'
}

export function isTikTokRecord(record: PixelRecord): record is TikTokRecord {
  return record.pixel === 'tiktok'
}

const META_STUB = `
;(function () {
  var fbq = window.fbq
  if (!fbq) {
    return
  }
  var queue = fbq.queue || []
  for (var i = 0; i < queue.length; i++) {
    window.__pixelRecord({ pixel: 'meta', args: JSON.parse(JSON.stringify(Array.prototype.slice.call(queue[i]))) })
  }
  queue.length = 0
  fbq.callMethod = function () {
    window.__pixelRecord({ pixel: 'meta', args: JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments))) })
  }
})()
`

const TIKTOK_STUB = `
;(function () {
  var ttq = window.ttq
  if (!ttq) {
    return
  }
  var queued = ttq.slice ? ttq.slice(0) : []
  for (var i = 0; i < queued.length; i++) {
    var entry = queued[i]
    var method = entry[0]
    var args = entry.slice(1)
    window.__pixelRecord({ pixel: 'tiktok', method: method, args: JSON.parse(JSON.stringify(args)) })
  }
  ttq.length = 0
  var methods = ttq.methods || []
  for (var j = 0; j < methods.length; j++) {
    ;(function (method) {
      ttq[method] = function () {
        window.__pixelRecord({
          pixel: 'tiktok',
          method: method,
          args: JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments))),
        })
      }
    })(methods[j])
  }
})()
`

export async function installPixelStubs(page: Page): Promise<{ records: PixelRecord[] }> {
  const records: PixelRecord[] = []

  await page.exposeFunction('__pixelRecord', (record: PixelRecord) => {
    records.push(record)
  })

  await page.route(META_SCRIPT_URL, route => route.fulfill({ contentType: 'application/javascript', body: META_STUB }))

  await page.route(`${TIKTOK_SCRIPT_URL}**`, route =>
    route.fulfill({ contentType: 'application/javascript', body: TIKTOK_STUB })
  )

  return { records }
}
