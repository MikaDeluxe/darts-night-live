// Service Worker: macht Darts Night Live installierbar und offline startfähig.
// Eigene Dateien: erst Netz (damit Updates sofort ankommen), ohne Netz aus dem Zwischenspeicher.
// Schriften und Firebase-Bibliothek: aus dem Zwischenspeicher (ändern sich nicht).
// Firestore-Daten laufen nie über diesen Speicher.
const VERSION = 'dn-oss-1';
const SHELL = [
  './', './index.html', './manifest.webmanifest',
  './css/style.css', './css/broadcast.css',
  './js/app.js', './js/ble.js', './js/board.js', './js/charts.js', './js/checkout.js', './js/cloud.js', './js/commentary.js', './js/dialogs.js',
  './js/events.js', './js/firebase-config.js', './js/fx.js', './js/game.js', './js/lobby.js', './js/training.js', './js/analysis.js', './js/stats.js', './js/store.js', './js/views.js',
  './assets/logo-v2.webp', './assets/bg-neon.webp',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/favicon-64.png',
];
const STATIC_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const isFirebaseSdk = u => u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/');

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
    return;
  }
  if (STATIC_HOSTS.includes(url.hostname) || isFirebaseSdk(url)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});
