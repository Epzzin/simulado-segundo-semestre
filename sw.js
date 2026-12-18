/* Service Worker - Simulado 2º Semestre */
const CACHE_NAME = 'simulado-v9';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/variables.css',
  './css/reset.css',
  './css/components.css',
  './css/layout.css',
  './css/themes.css',
  './js/app.js',
  './js/state.js',
  './js/storage.js',
  './js/questions.js',
  './js/scoring.js',
  './js/ui/home.js',
  './js/ui/simulator.js',
  './js/ui/result.js',
  './js/ui/history.js',
  './js/ui/performance.js',
  './js/ui/settings.js',
  './js/charts.js',
  './js/utils.js',
  './data/subjects.json',
  './data/questions_sus.json',
  './data/questions_adm.json',
  './data/questions_primeiros.json',
  './data/questions_ribeirinha.json',
  './data/questions_mental.json',
  './data/questions_informatica.json',
  './assets/icons/icon.svg',
  './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];

// Install - cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activate - clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// Fetch strategy:
// - Code (HTML/JS/CSS): NETWORK FIRST, cache fallback. Cache-first code is
//   what mixed old JS with new HTML after a deploy and broke screens.
// - Everything else (data, icons): cache first, network fallback.
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const clone = response.clone();
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, clone);
    }
    return response;
  } catch {
    return caches.match(request);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;
  if (url.origin !== location.origin) return;

  const isHtml = request.headers.get('accept')?.includes('text/html');
  const isCode = /\.(?:js|css)$/.test(url.pathname);
  if (isHtml || isCode) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(
    caches.match(request)
      .then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response.ok) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          });
      })
  );
});

// Background sync for future use
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-history') {
    event.waitUntil(syncHistory());
  }
});

async function syncHistory() {
  // Future: sync with backend when online
  console.log('[SW] Background sync triggered');
}

// Push notifications (future)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: './assets/icons/icon-192.png',
      badge: './assets/icons/icon-72.png',
      tag: 'simulado-notification',
      renotify: true,
      actions: [
        { action: 'open', title: 'Abrir' },
        { action: 'dismiss', title: 'Dispensar' }
      ]
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'open') {
    event.waitUntil(clients.openWindow('./'));
  }
});
