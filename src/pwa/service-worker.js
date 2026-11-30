// Service worker de Menutina (F8.1). El build reemplaza VERSION y SHELL.
// Sólo guarda el shell público (HTML, JS, CSS, fuentes e íconos) del mismo origen.
// Nunca intercepta la API ni Supabase Auth: los datos privados no pasan por esta caché.
const VERSION = '__VERSION__';
const SHELL = JSON.parse('__SHELL__');
const CACHE = 'menutina-shell-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('menutina-shell-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// La página confirma la actualización desde el aviso de nueva versión.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Red primero: con conexión siempre llega el HTML vigente.
    event.respondWith(
      fetch(request).catch(() =>
        caches
          .match('/index.html', { cacheName: CACHE })
          .then((cached) => cached || Response.error()),
      ),
    );
    return;
  }
  if (!SHELL.includes(url.pathname)) return;
  event.respondWith(
    caches
      .match(url.pathname, { cacheName: CACHE })
      .then((cached) => cached || fetch(request)),
  );
});
