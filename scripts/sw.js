// Only switch versions once all assets are cached. Live games keep running until reload.
const prefix = 'tiltwood-' + self.registration.scope + '-'
const name = prefix + self.build.version
const files = new Set(self.build.files.map((path) => new URL(path, self.registration.scope).href))
const index = new URL('index.html', self.registration.scope).href
const play = new URL('play', self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(name).then(async (cache) => {
      await cache.addAll([...files].map((url) => new Request(url, { cache: 'reload' })))
      await self.skipWaiting()
    }),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate') url.search = ''
  // A shared level link should load the latest release even with an older game installed.
  // The stored entry page also lets those links work with no connection.
  const link = request.mode === 'navigate' && url.href === play
  const asset = link || url.href === self.registration.scope ? index : url.href
  if (!files.has(asset)) return
  event.respondWith(
    caches.open(name).then(async (cache) => {
      if (link) {
        const latest = await fetch(request).catch(() => null)
        if (latest?.ok) return latest
      }
      return (await cache.match(asset)) ?? fetch(request)
    }),
  )
})
