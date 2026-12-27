const CACHE = 'leaf-v20';
const ASSETS = [
  './',
  'index.html',
  'css/style.css',
  'css/grove.svg',
  'js/app.js',
  'js/reading.js',
  'js/book-navigation.js',
  'js/storage.js',
  'vendor/epub.min.js',
  'vendor/jszip.min.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'library/personal-development-economics/room.epub',
  'library/children-fairy-tales/alice.epub',
  'library/philosophy-psychology/siddhartha.epub',
  'library/literature/pride.epub',
  'library/philosophy-psychology/walden.epub',
  'library/children-fairy-tales/garden.epub',
  'library/law/Sattam_Arivom_Tamil_Legal_Guide.epub'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('leaf-') && key !== CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  let reqUrl;
  try {
    reqUrl = new URL(request.url, self.location.origin);
  } catch {
    return;
  }
  if (request.method !== 'GET' || reqUrl.origin !== self.location.origin) return;

  event.respondWith((async () => {
    let cache = null;
    try { cache = await caches.open(CACHE); } catch (error) {
      console.warn('Leaf Reader: Cache Storage unavailable; continuing online', error);
    }
    try {
      const response = await fetch(request, { cache: 'no-cache' });
      if (cache && response.ok && response.status !== 206) {
        // A full or unavailable Cache Storage must never turn a successful network response into a failed read.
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
