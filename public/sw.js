// The Index's service worker (see CLAUDE.md, "Installable app").
// It lets the app be installed, shows an offline page when a page can't load (it caches nothing
// else, so a deploy is never hidden behind a stale copy) and shows push notifications (CLAUDE.md,
// "Push notifications").
// To switch it off in production, replace this file with one that calls
// self.registration.unregister() in 'activate' (browsers check it on every navigation).
const CACHE = 'theindex-offline-v1';
const OFFLINE_URL = '/offline.html';
const OFFLINE_ASSETS = [OFFLINE_URL, '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(OFFLINE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }
      await self.clients.claim();
    })(),
  );
});

// Only page loads: the network first, the offline page when there is none. Everything else
// (scripts, styles, /api) goes to the network untouched.
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse;
        return preloaded || (await fetch(event.request));
      } catch {
        const offline = await caches.match(OFFLINE_URL);
        return offline || Response.error();
      }
    })(),
  );
});

// A push from theindex-api: { title, body, url, tag, unread }, already in the device's language.
// Every push must show a notification (Safari and Chrome require it).
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title =
    typeof data.title === 'string' && data.title ? data.title : 'The Index';
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, {
        body: typeof data.body === 'string' ? data.body : '',
        tag: typeof data.tag === 'string' ? data.tag : undefined,
        icon: '/icons/icon-192.png',
        data: {
          url: typeof data.url === 'string' ? data.url : '/notifications',
        },
      });
      // The app icon's badge: the account's unread notifications (installed apps only).
      if (typeof data.unread === 'number' && 'setAppBadge' in navigator) {
        try {
          if (data.unread > 0) await navigator.setAppBadge(data.unread);
          else await navigator.clearAppBadge();
        } catch {
          // The badge is a nicety: a browser that refuses it still shows the notification.
        }
      }
    })(),
  );
});

// A tap on a notification: an open window of the app goes to it (the app's router handles the
// message, without reloading), else the app opens there. Only the app's own paths are followed.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const wanted = event.notification.data && event.notification.data.url;
  const url =
    typeof wanted === 'string' &&
    wanted.startsWith('/') &&
    !wanted.startsWith('//')
      ? wanted
      : '/notifications';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const open = windows.find((client) => 'focus' in client);
      if (open) {
        await open.focus();
        open.postMessage({ type: 'open-notification', url });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
