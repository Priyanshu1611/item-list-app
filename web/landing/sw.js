// MyDukanBook service worker. It makes the site installable and keeps static files on the
// phone so the app opens fast on slow data. Pages and all data always come from the network:
// bills are never served from a cache.
// /_expo/static/ and /assets/ have content hashes in their names, so they are cached for good.
// /fonts/, /icons/ and /img/ keep their names when they change, so they come from the network
// first and the cached copy is used only when the network fails.
const CACHE = 'mdb-static-v2';
const FOREVER = /^\/(_expo\/static\/|assets\/)/;
const FRESH = /^\/(fonts\/|icons\/|img\/)/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (FOREVER.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
  } else if (FRESH.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      try {
        const res = await fetch(e.request);
        if (res.ok) c.put(e.request, res.clone());
        return res;
      } catch (err) {
        const hit = await c.match(e.request);
        if (hit) return hit;
        throw err;
      }
    }));
  }
});
