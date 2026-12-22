// Service worker for Hot Take Check: lets the app install and open offline.
// Paths are relative so it works under /hot-take-check/ on GitHub Pages.
// Bump VERSION when the app shell changes so old caches are dropped.
const VERSION = 'htc-v10';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'js/app.js',
  'js/logic.js',
  'js/report-link.js',
  'js/by5-link.js',
  'js/config.js',
  'js/track.js',
  'js/errors.js',
  'js/referral.js',
  'js/webhook.js',
  'js/embed.js',
  'js/embed-early.js',
  'js/extras.js',
  'js/onboarding.js',
  'js/keyhelp.js',
  'js/freetries.js',
  'js/sample.js',
  'embed.html',
  'llms.txt',
  'sitemap.xml',
  'js/gemini.js',
  'js/card.js',
  'manifest.webmanifest',
  'privacy.html',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

/**
 * Where a page is stored in the cache, without its query (?claim=, share-target params) so the
 * cache stays small. Only the start page (the folder or index.html) is stored as the app shell;
 * other pages such as privacy.html and embed.html are stored under their own address, so they
 * never replace the app.
 */
function navCacheKey(url, scopeUrl) {
  const u = new URL(url);
  const scope = new URL(scopeUrl);
  const rest = u.pathname.startsWith(scope.pathname) ? u.pathname.slice(scope.pathname.length) : u.pathname;
  if (rest === '' || rest === 'index.html') return scope.href;
  return u.origin + u.pathname;
}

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
          const key = req.mode === 'navigate' ? navCacheKey(req.url, new URL('./', self.location.href).href) : req;
          caches.open(VERSION).then((c) => c.put(key, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const hit = req.mode === 'navigate'
          ? await caches.match(navCacheKey(req.url, new URL('./', self.location.href).href))
          : await caches.match(req);
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const shell = await caches.match('./') || await caches.match('index.html');
          if (shell) return shell;
        }
        return Response.error();
      }),
  );
});

// Lets tests load this file and check the page cache keys.
if (typeof module === 'object' && module.exports) module.exports = { SHELL, VERSION, navCacheKey };
