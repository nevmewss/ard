// no fetch handler and no cache: a page or /api answer from here would bring back old prices
// a push with event.notification is shown and opened by the browser itself (Declarative Web Push), the handlers stay silent for it
// focus before navigate: the browser allows one focus per click and only for a few seconds
const SCRIPT = `self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('push', event => {
  if (event.notification) {
    return
  }
  const { notification } = event.data.json()
  event.waitUntil(
    self.registration.showNotification(notification.title, {
      body: notification.body,
      icon: notification.icon,
      image: notification.image,
      lang: notification.lang,
      data: { navigate: notification.navigate },
    })
  )
})

self.addEventListener('notificationclick', event => {
  const url = event.notification.data?.navigate
  if (!url) {
    return
  }
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(windows => {
      const open = windows.find(client => new URL(client.url).origin === new URL(url).origin)
      return open ? open.focus().then(client => client.navigate(url)) : self.clients.openWindow(url)
    })
  )
})
`

export default defineEventHandler(event => {
  setResponseHeader(event, 'Content-Type', 'text/javascript; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'no-cache')
  return SCRIPT
})
