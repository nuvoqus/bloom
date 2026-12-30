// Opens Bloom without internet. It keeps one complete copy of the app; your tasks live in the browser's database, not here.
const CACHE = 'bloom-app'
const KEEP = ['/manifest.webmanifest', '/icon-192.png', '/apple-touch-icon.png']

/** Stores the page and every file it needs, then drops files from older versions. */
async function keepCopy(page) {
  const html = await page.clone().text()
  const files = new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s<>)]+/g)].map((m) => m[0]).concat(KEEP))
  const cache = await caches.open(CACHE)
  for (const f of [...files]) {
    let r = await cache.match(f)
    if (!r) { r = await fetch(f); if (!r.ok) { if (KEEP.includes(f)) continue; throw new Error(f) } await cache.put(f, r.clone()) }
    if (/\.css(\?|$)/.test(f)) for (const m of (await r.clone().text()).matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) {
      const u = new URL(m[1], new URL(f, self.location.origin)).pathname
      files.add(u); if (!(await cache.match(u))) { const x = await fetch(u); if (x.ok) await cache.put(u, x) }
    }
  }
  await cache.put('/', page.clone())   // last, so the saved page never points at files that are not here
  for (const k of await cache.keys()) { const p = new URL(k.url); if (p.pathname !== '/' && !files.has(p.pathname) && !files.has(p.pathname + p.search)) await cache.delete(k) }
}
self.addEventListener('install', (e) => e.waitUntil(fetch('/', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('page'); return keepCopy(r) }).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    if (u.pathname !== '/') return
    const net = fetch(e.request)
    e.waitUntil(net.then((r) => (r.ok && !r.redirected ? keepCopy(r.clone()) : undefined)).catch(() => {}))
    const slow = new Promise((yes) => setTimeout(yes, 2500))
    e.respondWith((async () => {
      const first = await Promise.race([net.catch(() => undefined), slow])
      if (first) return first
      return (await caches.match('/')) ?? net
    })())
    return
  }
  if (u.pathname.startsWith('/_next/static/') || KEEP.includes(u.pathname) || u.pathname.startsWith('/icon-')) e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit ?? fetch(e.request)))
})
