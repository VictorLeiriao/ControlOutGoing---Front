// The production build replaces this list with its exact, hashed assets.
const files = ['__PRECACHE__']
const version = 'finance-shell-ui2-' + '__VERSION__'

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(k => k.startsWith('finance-shell-') && k !== version)
    const cache = await caches.open(version)
    await cache.addAll(files.map(path => path === '/index.html' ? '/' : path))
    // Older shells cannot show an update notice. Activate once, without reloading open forms.
    if (self.registration.active && previous.length && !previous.some(k => k.startsWith('finance-shell-ui2-'))) {
      await self.skipWaiting()
    }
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('finance-shell-') && key !== version) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (url.origin !== location.origin || request.method !== 'GET' || url.pathname.startsWith('/api/')) return
  const page = request.mode === 'navigate'
  if (!page && !files.includes(url.pathname)) return
  event.respondWith((async () => {
    const cache = await caches.open(version)
    const cached = await cache.match(page ? '/' : url.pathname)
    return cached || fetch(request)
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = ['/meu-dia', '/agenda', '/planejamento', '/trader', '/familia'].includes(event.notification.data?.url) ? event.notification.data.url : '/meu-dia'
  event.waitUntil(self.clients.openWindow(url))
})

self.addEventListener('push', event => {
  const data = event.data?.json()
  event.waitUntil(self.registration.showNotification('Meu dia', {
    body: data?.body || 'Consulte sua agenda', icon: '/icon-192.png',
    tag: typeof data?.tag === 'string' ? data.tag : undefined,
    data: {url: data?.url || '/meu-dia'}
  }))
})
