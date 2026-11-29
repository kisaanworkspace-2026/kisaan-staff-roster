/* Service worker: caches the app shell so it opens instantly and offline.
 * Cache name comes from version.js, so bumping KR_VERSION triggers the update flow.
 * API calls (Google Apps Script) are cross-origin POSTs and are never touched here. */
importScripts('version.js');
const CACHE = 'kr-' + self.KR_VERSION;
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'pdf.js', 'config.js', 'version.js', 'manifest.webmanifest',
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png', 'assets/kisaan-logo.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(
    SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (r.ok) return c.put(u, r); }).catch(() => {}))
  )));
  // No skipWaiting here: the page asks the user first (see "New version available").
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('kr-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit =>
    hit || fetch(req).catch(() => caches.match('index.html'))));
});
