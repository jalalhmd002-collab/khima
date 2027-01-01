'use strict';

const CACHE_NAME = 'tamkeen-manager-v22';
const MANAGER_CACHE_PATTERN = /^tamkeen-manager-v\d+$/;
const IMMUTABLE_ASSET_PATTERN = /\/assets\/[^/]+\.(?:png|jpg|jpeg|webp|svg|ico)$/i;

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys().catch(() => []);
    await Promise.allSettled(names
      .filter(name => name !== CACHE_NAME && MANAGER_CACHE_PATTERN.test(name))
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

function isCacheableResponse(response) {
  const cacheControl = response?.headers.get('Cache-Control') || '';
  return Boolean(response && response.ok && response.status !== 206 && response.type === 'basic'
    && !response.redirected && !/\b(?:no-store|private)\b/i.test(cacheControl));
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin
    || !url.href.startsWith(self.registration.scope)) return;

  // Cache-first for static image icons to avoid repeated network checks.
  if (IMMUTABLE_ASSET_PATTERN.test(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(request, { cacheName: CACHE_NAME });
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (isCacheableResponse(response)) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then(c => c.put(request, copy)).catch(() => {}));
        }
        return response;
      } catch {
        return Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(request, { cache: 'no-cache' });
    } catch {
      return (await caches.match(request, { cacheName: CACHE_NAME })) || Response.error();
    }

    if (response.status >= 500) {
      return (await caches.match(request, { cacheName: CACHE_NAME }).catch(() => undefined)) || response;
    }

    if (isCacheableResponse(response)) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME)
        .then(cache => cache.put(request, copy))
        .catch(() => {}));
    }

    return response;
  })());
});
