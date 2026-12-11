// Service worker for Hot Take Check: lets the app install and open offline.
// Paths are relative so it works under /hot-take-check/ on GitHub Pages.
// Bump VERSION when the app shell changes so old caches are dropped.
const VERSION = 'htc-v4';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'js/app.js',
  'js/logic.js',
  'js/report-link.js',
  'js/by5-link.js',
  'js/gemini.js',
  'js/card.js',
  'manifest.webmanifest',
  'privacy.html',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('htc-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Gemini calls carry the visitor's key: never cache them, always go straight to the network.
  if (url.hostname === 'generativelanguage.googleapis.com') return;
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Network first so updates show up right away; the cache is the offline fallback.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          // Store pages without their query (?claim=, share-target params) so the cache stays small.
          const key = req.mode === 'navigate' ? new URL('./', self.location.href).href : req;
          caches.open(VERSION).then((c) => c.put(key, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const shell = await caches.match('./') || await caches.match('index.html');
          if (shell) return shell;
        }
        return Response.error();
      }),
  );
});
