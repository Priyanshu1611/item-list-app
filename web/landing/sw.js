// MyDukanBook service worker. It makes the site installable and keeps the app's
// fingerprinted files (scripts, fonts, images) on the phone so it opens fast on slow data.
// Pages and all data always come from the network: bills are never served from a cache.
const CACHE = 'mdb-static-v1';
const STATIC = /^\/(_expo\/static\/|assets\/|fonts\/|icons\/|img\/)/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !STATIC.test(url.pathname)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) c.put(e.request, res.clone());
    return res;
  }));
});
