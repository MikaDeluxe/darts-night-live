// Service Worker: macht Darts Night Live installierbar und offline startfähig.
// Eigene Dateien: erst Netz (damit Updates sofort ankommen), ohne Netz aus dem Zwischenspeicher.
// Schriften liegen lokal (assets/fonts). Firebase-Bibliothek: aus dem Zwischenspeicher (ändert sich nicht).
// Firestore-Daten laufen nie über diesen Speicher.
const VERSION = 'dn-oss-3';
const SHELL = [
  './', './index.html', './manifest.webmanifest',
  './css/fonts.css', './css/style.css', './css/broadcast.css',
  './js/app.js', './js/ble.js', './js/board.js', './js/charts.js', './js/checkout.js', './js/cloud.js', './js/commentary.js', './js/dialogs.js',
  './js/events.js', './js/firebase-config.js', './js/fx.js', './js/game.js', './js/lobby.js', './js/training.js', './js/analysis.js', './js/stats.js', './js/store.js', './js/views.js',
  './assets/logo-v2.webp', './assets/bg-neon.webp',
  './assets/fonts/anton-latin-5f6ded.woff2', './assets/fonts/anton-latin-ext-7bc989.woff2', './assets/fonts/barlow-condensed-latin-0873c2.woff2', './assets/fonts/barlow-condensed-latin-28c6fc.woff2', './assets/fonts/barlow-condensed-latin-57bd0e.woff2', './assets/fonts/barlow-condensed-latin-b3f569.woff2', './assets/fonts/barlow-condensed-latin-ext-03b2b5.woff2', './assets/fonts/barlow-condensed-latin-ext-678e73.woff2', './assets/fonts/barlow-condensed-latin-ext-79a44b.woff2', './assets/fonts/barlow-condensed-latin-ext-db371b.woff2', './assets/fonts/chakra-petch-latin-ext-f2554b.woff2', './assets/fonts/chakra-petch-latin-f6d619.woff2', './assets/fonts/inter-latin-988aaa.woff2', './assets/fonts/inter-latin-ext-267d5e.woff2', './assets/fonts/jetbrains-mono-latin-b87346.woff2', './assets/fonts/jetbrains-mono-latin-ext-9326b4.woff2', './assets/fonts/oswald-latin-c27e7c.woff2', './assets/fonts/oswald-latin-ext-5930b8.woff2', './assets/fonts/rubik-mono-one-latin-78afdd.woff2', './assets/fonts/rubik-mono-one-latin-ext-f63284.woff2',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/favicon-64.png',
];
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
  if (isFirebaseSdk(url)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});
