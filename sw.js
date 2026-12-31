const CACHE = 'leaf-v21';
const ASSETS = [
  './',
  'index.html',
  'css/style.css',
  'css/shelf.css',
  'css/jackets.webp',
  'css/lake.webp',
  'js/app.js',
  'js/reading.js',
  'js/ui.js',
  'js/shelf.js',
  'js/collections.js',
  'js/book-search.js',
  'js/book-navigation.js',
  'js/storage.js',
  'vendor/epub.min.js',
  'vendor/jszip.min.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'library/personal-development-economics/room.epub'
];
const scope = self.registration?.scope || self.location.origin + '/';
const shell = new Set(ASSETS.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  // Refresh the complete shell together, including files with unchanged URLs.
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll([...shell].map(url => new Request(url, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => /^leaf-v\d+$/.test(key) && key !== CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope) || request.headers?.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Imported and explicitly saved catalogue books already live in IndexedDB.
  // Don't download or cache another copy of a large EPUB on every open.
  const asset = shell.has(url.href);
  if (!asset && url.pathname.endsWith('.epub')) return;

  event.respondWith((async () => {
    let cache = null;
    try { cache = await caches.open(CACHE); } catch (error) {
      console.warn('Leaf Reader: Cache Storage unavailable; continuing online', error);
    }
    if (asset && cache) {
      try {
        const cached = await cache.match(request);
        if (cached) return cached;
      } catch { /* Continue online if storage fails. */ }
    }
    try {
      const response = await fetch(request, {cache: 'no-cache'});
      if (cache && response.ok && response.status !== 206) {
        try { await cache.put(request, response.clone()); } catch (error) {
          console.warn('Leaf Reader: response was delivered but could not be cached', error);
        }
      }
      return response;
    } catch (error) {
      const cached = cache ? await cache.match(request) : null;
      if (cached) return cached;
      if (request.mode === 'navigate' || request.destination === 'document') {
        const fallback = cache ? (await cache.match('./') || await cache.match('index.html')) : null;
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
