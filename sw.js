/* Outfit Decider service worker: makes the app open instantly and work offline.
   Bump CACHE_VERSION whenever any cached file changes, so phones fetch the new copies. */
const CACHE_VERSION = 'outfit-decider-v13';
const APP_SHELL = [
  './',
  './index.html',
  './photos.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL)));
  // The new worker waits until the page asks it to take over (see SKIP_WAITING below),
  // so an update never swaps the app out from under you mid-use.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // Pages: network first (so updates arrive), fall back to the cached copy when offline.
  if (req.mode === 'navigate') {
    // Only the app's own page is saved as the offline copy. Any other page on this site (like the photo lab test page)
    // is left alone, otherwise opening it would replace the app's offline copy with that page.
    const path = new URL(req.url).pathname;
    if (!(path.endsWith('/') || path.endsWith('/index.html'))) return;
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Everything else (icons, manifest): cache first, then network.
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
      return res;
    }))
  );
});
