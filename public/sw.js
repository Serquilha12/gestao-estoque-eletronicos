// TechStore MZ - Service Worker Offline-First
const CACHE_NAME = 'techstore-mz-v2';

const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/icon.svg',
  '/app/vendas',
  '/app/atendente',
  '/app/admin/produtos',
  '/login',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {
        // Ignora falhas se alguma rota dinâmica ainda não estiver aquecida
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// Network-First com Cache Fallback para páginas e APIs de catálogo
self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          (request.url.includes('/_next/') ||
            request.url.includes('/icon') ||
            request.url.includes('/manifest.json') ||
            request.url.includes('/api/admin/produtos') ||
            request.url.includes('/api/admin/categorias') ||
            request.url.includes('/api/operacoes/contagem-cega') ||
            request.mode === 'navigate')
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          if (request.mode === 'navigate') {
            return caches.match('/app/vendas');
          }
          return new Response(
            JSON.stringify({ ok: false, offline: true, error: 'Modo Offline ativo' }),
            {
              status: 503,
              statusText: 'Offline Mode',
              headers: new Headers({ 'Content-Type': 'application/json' }),
            }
          );
        });
      })
  );
});
