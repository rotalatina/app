/* ============================================================
   PAINEL ADMINISTRATIVO — Service Worker PWA
   Bachatas do Caribe 2027 (adm.rotalatina.com.br)
   ============================================================ */
const CACHE_NAME = 'painel-bc2027-v1';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './css/admin.css',
  './js/config.js',
  './js/auth.js',
  './js/store.js',
  './js/app.js',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Ignora requisições de API (Supabase e CDNs externos) para garantir dados sempre frescos
  if (event.request.url.includes('supabase.co') || event.request.method !== 'GET') {
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => {
      return caches.match(event.request);
    })
  );
});
