// Imported by the generated service worker: shows inbox notifications and opens the app on tap.
self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data.json() } catch { /* a push without a readable body still shows */ }
  const show = () => self.registration.showNotification(data.title || 'PokiPoki', {
    body: data.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: data.tag, renotify: !!data.tag, vibrate: [120, 60, 120], data: { url: data.url || '/' },
  })
  if (!data.chat) return event.waitUntil(show())
  // no notification for the chat that is open on screen right now
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    if (!list.some((c) => c.focused && c.url.endsWith(data.url))) return show()
  }))
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
    const open = list[0]
    if (!open) return self.clients.openWindow(url)
    await open.focus()
    return open.navigate(url).catch(() => self.clients.openWindow(url))
  }))
})
