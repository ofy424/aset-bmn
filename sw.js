/* Aset BMN - Service Worker (cache: aset-bmn-v46) */
const CACHE_NAME = 'aset-bmn-v46';
const ASSETS = [
  './',
  './index.html',
  './src/css/styles.css?v=9',
  './config.js',
  './src/js/ocr.js?v=9',
  './src/js/app.js?v=44',
  './manifest.json',
  './assets/banner.jpg?v=28',
  './assets/icon-192.png?v=28',
  './assets/icon-512.png?v=28',
  './assets/icon-maskable-512.png?v=28',
  './assets/apple-touch-icon.png?v=28',
  './assets/favicon-32.png?v=28'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .catch(() => null)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && (key.indexOf('aset-bmn-') === 0 || key.indexOf('bmn-kn-ambon-') === 0 || key.indexOf('pbm-') === 0))
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/api' || url.pathname.indexOf('/api/') === 0) return;

  const isConfig = url.pathname.endsWith('/config.js');
  const isNavigation = req.mode === 'navigate';

  if (isConfig || isNavigation) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
