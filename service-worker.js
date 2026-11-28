const CACHE = 'la-word-v17';
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/storage.js',
  './js/cards.js',
  './js/slider-window.js',
  './js/card-slider.js',
  './js/ui.js',
  './js/feedback.js',
  './js/sheet.js',
  './js/pwa-updates.js',
  './js/search.js',
  './js/translation.js',
  './js/settings.js',
  './js/backup.js',
  './js/card-editor.js',
  './js/color.js',
  './js/languages.js',
  './js/decks.js',
  './js/deck-sheet.js',
  './js/srs.js',
  './js/stats.js',
  './js/speech.js',
  './js/study.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      const oldCaches = keys.filter((key) => key !== CACHE);
      return Promise.all(oldCaches.map((key) => caches.delete(key)))
        .then(() => self.clients.claim())
        .then(() => oldCaches.length > 0 ? self.clients.matchAll({ type: 'window' }) : [])
        .then((clients) => {
          clients.forEach((client) => client.postMessage({ type: 'APP_UPDATE_READY' }));
        });
      })
   );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const requestUrl = new URL(event.request.url);
  const scopeUrl = new URL(self.registration.scope);
  if (requestUrl.origin !== scopeUrl.origin) return;

  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => (
      cached || fetch(event.request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
    ))
  );
});
