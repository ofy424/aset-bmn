/* BMN Ambon - Service Worker (cache: bmn-kn-ambon-v43) */
const CACHE_NAME = 'bmn-kn-ambon-v43';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=9',
  './config.js',
  './ocr.js?v=9',
  './app.js?v=42',
  './manifest.json',
  './assets/banner.jpg',
  './assets/icon-192.png?v=27',
  './assets/icon-512.png?v=27',
  './assets/icon-maskable-512.png?v=27',
  './assets/apple-touch-icon.png?v=27',
  './assets/favicon-32.png?v=27',
  './assets/logo-kejaksaan.png'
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
          .filter((key) => key !== CACHE_NAME && (key.indexOf('bmn-kn-ambon-') === 0 || key.indexOf('pbm-') === 0))
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Hanya tangani permintaan same-origin. API Apps Script & file Drive selalu
  // langsung ke jaringan agar data dan dokumen tetap live.
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/api' || url.pathname.indexOf('/api/') === 0) return;

  const isConfig = url.pathname.endsWith('/config.js');
  const isNavigation = req.mode === 'navigate';

  if (isConfig || isNavigation) {
    // Network-first: selalu coba versi terbaru, fallback ke cache saat offline.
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

  // Static same-origin: cache-first lalu perbarui di latar belakang.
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
