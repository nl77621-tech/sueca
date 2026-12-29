// Network first, so updates arrive straight away; the cache is there for playing bots offline.
const C = 'sueca-12';
const FILES = ['/', '/app.css', '/night.css', '/app.js', '/cards.js', '/tally.js', '/tour.js', '/crew.js', '/bake.js', '/table3d.js', '/sound.js', '/signals.js', '/rtc.js', '/i18n.js', '/shared/engine.js', '/shared/room.js', '/fonts/bowlby.woff2', '/fonts/sora.woff2', '/fonts/hanken.woff2', '/fonts/reenie.woff2', '/icons/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/(ws|ice|health|what|qr|push)/.test(u.pathname)) return;
  const key = e.request.mode === 'navigate' ? '/' : u.pathname;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(key, k)); } return r; }).catch(() => caches.match(key)));
});

// Turn pings and calls from your crew. Every push shows a notification: iPhone stops delivering them to apps that stay quiet.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { /* empty push */ }
  const url = /^\/t\/[A-Z]{5}(\?c=[12])?$/.test(d.url || '') ? d.url : '/';
  e.waitUntil(self.registration.showNotification(String(d.title || 'Sueca').slice(0, 60), {
    body: String(d.body || '').slice(0, 200), tag: String(d.tag || 'sueca').slice(0, 40), renotify: true,
    icon: '/icons/icon-192.png', data: { url, key: d.key }, vibrate: [60, 80, 60],
    actions: Array.isArray(d.acts) ? d.acts.slice(0, 2).map(a => ({ action: String(a.action), title: String(a.title).slice(0, 30) })) : d.key ? [{ action: 'yes', title: String(d.yes || 'OK').slice(0, 30) }, { action: 'no', title: String(d.no || 'X').slice(0, 30) }] : [],
  }).then(() => (d.key || d.news) && clients.matchAll({ type: 'window' }).then(l => l.forEach(c => c.postMessage('call')))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  if (e.action === 'no') return e.waitUntil(fetch('/crew/no', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: e.notification.data?.key }) }).catch(() => {}));
  const url = new URL(e.notification.data?.url || '/', location.origin); if (e.action === 'sit') url.search = '?c=1';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
    const w = list.find(c => new URL(c.url).origin === location.origin);
    if (!w) return clients.openWindow(url.href);
    const f = await w.focus().catch(() => w);
    if (url.pathname !== '/' && (url.search || new URL(f.url).pathname !== url.pathname)) return f.navigate?.(url.href).catch(() => {});
  }));
});
