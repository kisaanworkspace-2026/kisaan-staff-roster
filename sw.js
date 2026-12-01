/* Service worker: offline shell + installability.
 * It never reloads the page by itself. Strategy: network first (so a new deploy shows up),
 * cache as fallback. The page only reloads when the user taps "Update". */
importScripts('version.js');
const CACHE = 'kr-' + self.KR_VERSION;
const SHELL = ['./', 'index.html', 'app.css', 'theme.css', 'app.js', 'pdf.js', 'config.js', 'version.js', 'manifest.webmanifest',
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/kisaan-logo.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => fetch(u, { cache: 'reload' }).then(r => { if (r.ok) return c.put(u, r); }).catch(() => { })))));
});

self.addEventListener('activate', e => {
  self.clients.claim();
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('kr-') && k !== CACHE).map(k => caches.delete(k)))));
});

self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('index.html'))));
});
