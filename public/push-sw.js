/*
 * App alerts, added to the app's service worker (vite.config.ts, workbox.importScripts). Shows an
 * alert the server sent, sets the count on the app's icon, and opens the alert's page when tapped:
 * in the window already open when there is one, else a new one. Every alert's words come from the
 * server, already in the person's language.
 */
self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data ? event.data.json() : {}
  } catch {
    message = {}
  }
  const title = typeof message.title === 'string' && message.title ? message.title : ''
  const badge = typeof message.badge === 'number' ? message.badge : undefined
  const showing = title
    ? self.registration.showNotification(title, { body: typeof message.body === 'string' ? message.body : '', data: { link: message.link } })
    : Promise.resolve()
  const counting = badge === undefined || !('setAppBadge' in self.navigator) ? Promise.resolve() : badge > 0 ? self.navigator.setAppBadge(badge) : self.navigator.clearAppBadge()
  event.waitUntil(Promise.all([showing, counting.catch(() => undefined)]))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const wanted = event.notification.data && event.notification.data.link
  // Only the app's own pages: a link elsewhere opens the app's start.
  const link = typeof wanted === 'string' && new URL(wanted, self.location.origin).origin === self.location.origin ? wanted : '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin)
      if (open) return open.focus().then((client) => (client && 'navigate' in client ? client.navigate(link) : undefined))
      return self.clients.openWindow(link)
    }),
  )
})
