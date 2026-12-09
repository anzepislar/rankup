// RankUp service worker: offline app shell, push notifications, and opening the app when one is tapped.
// Push payloads come from the send-push Edge Function: { title, body, data: { type, url } }.

// Bump to drop everything cached by older versions.
const CACHE = 'rankup-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add('/'))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })()
  );
});

// Every page is the same single-page shell, so one cached copy of '/' serves any route offline.
// ponytail: old hashed bundles stay in the cache after each deploy (a few hundred KB each); bump CACHE
// or prune by age if it ever matters.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return; // Supabase and other APIs: always live, never cached.
  }

  if (request.mode === 'navigate') {
    // Network first so a new deploy shows up immediately; the last good page when offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Expo puts a content hash in bundle and asset file names, so a cached copy never goes stale.
  if (/^\/(_expo|assets)\//.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
  }
});

self.addEventListener('push', (event) => {
  const payload = event.data ? event.data.json() : {};

  event.waitUntil(
    self.registration.showNotification(payload.title || 'RankUp', {
      body: payload.body,
      data: payload.data || {},
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

      for (const client of windows) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) {
            await client.navigate(url).catch(() => {});
          }
          return;
        }
      }

      await self.clients.openWindow(url);
    })()
  );
});
