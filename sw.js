importScripts('store.js');
const CACHE = 'ze-1';
const FILES = ['./', 'index.html', 'style.css', 'store.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
});

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

// The newest page when online, the stored one when not.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(async () =>
    (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});

// iOS 18.4 and later hand over a ready notification; older versions hand over the text.
function read(event) {
  const n = event.notification;
  if (n) return { title: n.title, body: n.body, data: n.data };
  try {
    return event.data.json().notification;
  } catch {
    return { title: 'ZE', body: 'فيه تحديث في الحالات.', data: null };
  }
}

async function keep(m) {
  const d = m.data;
  if (!d) return;
  await store.addMessage({ title: m.title, body: m.body, kind: d.kind, at: d.at });
  const old = await store.get('cases');
  if (!old || old.at <= d.at) await store.set('cases', { at: d.at, open: d.open, list: d.cases });
  await store.set('paired', true);
  for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage('update');
}

self.addEventListener('push', e => {
  const m = read(e);
  // Shown first and always: iOS stops sites that receive a message and show nothing.
  e.waitUntil(Promise.allSettled([
    self.registration.showNotification(m.title, { body: m.body, lang: 'ar', dir: 'rtl', icon: 'icon-180.png', data: m.data }),
    keep(m),
  ]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    return open ? open.focus() : self.clients.openWindow('./');
  })());
});
