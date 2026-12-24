// Network first, so updates arrive straight away; the cache is there for playing bots offline.
const C = 'sueca-4';
const FILES = ['/', '/app.css', '/night.css', '/app.js', '/cards.js', '/tally.js', '/sound.js', '/signals.js', '/rtc.js', '/i18n.js', '/shared/engine.js', '/shared/room.js', '/fonts/bowlby.woff2', '/fonts/sora.woff2', '/fonts/hanken.woff2', '/fonts/reenie.woff2', '/icons/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/(ws|ice|health|qr)/.test(u.pathname)) return;
  const key = e.request.mode === 'navigate' ? '/' : u.pathname;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(key, k)); } return r; }).catch(() => caches.match(key)));
});
