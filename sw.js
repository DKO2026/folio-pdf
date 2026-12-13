// Folio PDF — fonctionnement hors ligne : réseau d'abord, copie locale en secours
const CACHE = 'folio-v24';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/main.js', 'js/session.js', 'js/core.js', 'js/viewer.js', 'js/annots.js', 'js/geom.js', 'js/sidebar.js', 'js/exporter.js', 'js/convert.js', 'js/ocr.js', 'js/textedit.js', 'js/compare.js', 'js/sign.js', 'js/assistant.js', 'js/i18n.js', 'js/llm-worker.js', 'js/compress.js', 'js/scan.js', 'js/extract.js', 'js/version.js',
  'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/pdf-lib.esm.min.js', 'vendor/pdf_viewer.css'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).catch(() => fetch(req)).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
