const CACHE_NAME = 'telebey-offline-v2';
const OFFLINE_URL = '/offline.html';
const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/stickers/no-signal.svg',
  '/fonts/Gabarito-basic.woff2'
];
const POOR_CONNECTION_TIMEOUT_MS = 10000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cache.add(OFFLINE_URL);
        await Promise.allSettled(
          PRECACHE_ASSETS.filter((u) => u !== OFFLINE_URL).map((u) => cache.add(u))
        );
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Serve precached offline shell assets directly when offline
  if (PRECACHE_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).catch(() => caches.match(OFFLINE_URL));
      })
    );
    return;
  }

  // Only intercept top-level page navigations so APIs and live streams stay untouched
  if (request.mode !== 'navigate') return;

  event.respondWith(
    fetchWithTimeout(request, POOR_CONNECTION_TIMEOUT_MS)
      .then((response) => {
        if (response.status === 502 || response.status === 503 || response.status === 504) {
          return caches.match(OFFLINE_URL).then((fallback) => fallback || response);
        }
        return response;
      })
      .catch(() => caches.match(OFFLINE_URL))
  );
});
