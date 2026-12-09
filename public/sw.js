const CACHE_NAME = 'duelo-de-risco-v14';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/js/app.js',
  '/js/sound.js',
  '/manifest.webmanifest',
  '/icons/emblem-128.png',
  '/icons/logo.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>Duelo de Risco — Offline</title>
  <style>
    body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: #070b1a; color: #f8fafc; font-family: system-ui, sans-serif; padding: 24px; text-align: center; }
    .card { max-width: 360px; padding: 28px 22px; border-radius: 18px; background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(245, 185, 66, 0.35); }
    h1 { margin: 0 0 10px; font-size: 1.4rem; color: #ffd670; }
    p { margin: 0 0 18px; color: #cbd5e1; font-size: 0.95rem; line-height: 1.45; }
    button { padding: 12px 20px; border-radius: 10px; border: 0; background: #f5b942; color: #070b1a; font-weight: 800; font-size: 0.95rem; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Sem conexão no momento</h1>
    <p>O Duelo de Risco precisa de internet para conectar às partidas ao vivo e ao ranking.</p>
    <button onclick="location.reload()">Tentar novamente</button>
  </div>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic API, OAuth, Admin, or WebSocket paths
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/ws')
  ) {
    return;
  }

  // Network-first for HTML navigation so deploys appear immediately
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) =>
            cached || new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
          )
        )
    );
    return;
  }

  // Stale-while-revalidate for static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
