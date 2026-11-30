'use strict';

const CACHE_NAME = 'tamkeen-v2';
const MANAGER_CACHE_PATTERN = /^tamkeen-(?:pwa-(?:shell-)?)?v\d+$/;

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

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin
    || !url.href.startsWith(self.registration.scope)) return;

  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(request, { cache: 'no-cache' });
    } catch {
      return (await caches.match(request, { cacheName: CACHE_NAME })) || Response.error();
    }

    const cacheControl = response.headers.get('Cache-Control') || '';
    if (response.ok && response.status !== 206 && response.type === 'basic'
      && !response.redirected && !/\b(?:no-store|private)\b/i.test(cacheControl)) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME)
        .then(cache => cache.put(request, copy))
        .catch(() => {}));
    }

    return response;
  })());
});
