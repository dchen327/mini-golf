// Keeps a full copy of the game so it works without a connection. The build
// fills in FILES and VERSION (see vite.config.ts), so every deploy is a new one.
/* global self, caches, fetch, Response, setTimeout, location, URL */
const VERSION = '__VERSION__', FILES = __FILES__, PREFIX = 'mini-golf-'

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    // Going back to an earlier version: start its copy over, so it counts as the newest.
    await caches.delete(PREFIX + VERSION)
    const cache = await caches.open(PREFIX + VERSION)
    try {
      // Straight from the site, not from the browser's own store, which can be older.
      await cache.addAll(['/', ...FILES].map((f) => new Request(f, { cache: 'reload' })))
      // A page from another version would ask for files that aren't here. Failing means it's tried again later.
      const page = await (await cache.match('/')).text()
      if (!FILES.filter((f) => /^\/assets\/index-.*\.js$/.test(f)).every((f) => page.includes(f))) throw new Error('mixed versions')
    } catch (error) {
      await caches.delete(PREFIX + VERSION)
      throw error
    }
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Pages still open on the version before may need its files, so keep that one.
    const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== PREFIX + VERSION)
    await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)))
    await self.clients.claim()
  })())
})

/** The newest page if the site answers soon, otherwise the saved one. */
async function page(request) {
  const saved = await (await caches.open(PREFIX + VERSION)).match('/')
  const live = fetch(request).then((r) => (r.ok ? r : saved ?? r))
  if (!saved) return live
  return Promise.race([live.catch(() => saved), new Promise((ok) => setTimeout(() => ok(saved), 3000))])
}

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') { e.respondWith(page(request)); return }
  e.respondWith(caches.match(request, { ignoreSearch: true }).then((saved) => saved ?? fetch(request)))
})
