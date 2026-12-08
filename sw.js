// Service worker del Calendario Familiar.
// Guarda la "carcasa" de la app para que se abra al instante (y sin conexión).
// Los datos (eventos, perfiles...) van SIEMPRE a Supabase por la red: no se guardan aquí.
// Si cambias algún archivo de la app, sube el número de VERSION.
const VERSION = 'calendario-v12';

const LOCAL = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'img/favicon.png', 'img/logo-completo.png', 'img/logo-icono.png',
  'img/icon-192.png', 'img/icon-512.png', 'img/icon-maskable-512.png', 'img/apple-touch-icon.png', 'img/granada-logo.png'
];
const CDN = [
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;800&family=Figtree:wght@400;600;700&display=swap',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
  'https://cdn.jsdelivr.net/npm/fullcalendar@6.1.15/index.global.min.js',
  'https://cdn.jsdelivr.net/npm/fullcalendar@6.1.15/locales-all.global.min.js'
];
const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(LOCAL);
    await Promise.allSettled(CDN.map(u => c.add(u))); // si una falla, no se rompe la instalación
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Archivos propios: primero la red (así siempre ves la última versión); sin red, lo guardado.
async function networkFirst(req) {
  const c = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch {
    return (await c.match(req, { ignoreSearch: true }))
      || (req.mode === 'navigate' ? await c.match('index.html') : Response.error());
  }
}
// Librerías y fuentes (versión fija): primero lo guardado, y si no está, la red.
async function cacheFirst(req) {
  const c = await caches.open(VERSION);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) e.respondWith(networkFirst(r));
  else if (CDN_HOSTS.includes(u.hostname)) e.respondWith(cacheFirst(r));
  // Cualquier otra cosa (Supabase, fotos de perfil...) va directa a la red.
});

// Avisos push: llegan desde el servidor (Supabase) aunque la app esté cerrada.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'Calendario familiar', {
    body: d.body || '',
    icon: 'img/icon-192.png',
    badge: 'img/favicon.png',
    tag: d.tag || 'aviso-diario',
    data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const abiertas = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abiertas) if ('focus' in c) return c.focus();
    return clients.openWindow((e.notification.data && e.notification.data.url) || './');
  })());
});