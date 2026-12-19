// Radish's service worker: only shows reminders and opens the app when one is tapped. It caches nothing.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  const n = e.data ? e.data.json() : { title: 'Radish', body: '', url: '/' }
  e.waitUntil(self.registration.showNotification(n.title, { body: n.body, icon: '/icons/radish/icon-192.png', data: { url: n.url } }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = e.notification.data?.url ?? '/'
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      // An open app moves to the screen itself, so it keeps its state instead of reloading.
      if (open[0]) {
        await open[0].focus()
        open[0].postMessage({ open: url })
      } else await self.clients.openWindow(url)
    })(),
  )
})
