// Codex sin conexión. La página va siempre primero a la red (así llegan las
// versiones nuevas) y usa la copia guardada si no hay internet o tarda demasiado.
const CACHE = 'codex-v4';
const COVERS = 'portadas-1'; // las portadas no cambian: se guardan una vez y se conservan entre versiones
const STATIC = /^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.gstatic\.com\/|fonts\.googleapis\.com\/|cdn\.jsdelivr\.net\/npm\/@zxing\/)/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('codex-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
  // La primera visita se cargó antes de existir este archivo: guardar la página ya
  const c = await caches.open(CACHE);
  for (const w of await self.clients.matchAll({ type: 'window' })) {
    try { const r = await fetch(w.url); if (!r.ok) continue;
      const html = await r.clone().text(); await c.put('page', r);
      const datos = html.match(/datos\.js\?v=\d+/); if (datos) await c.add(datos[0]).catch(() => {});
      const libs = html.match(/https:\/\/(www\.gstatic\.com\/firebasejs|fonts\.googleapis\.com\/css2)[^'"]+/g) || [];
      await Promise.all(libs.map(l => c.add(l.replace(/&amp;/g, '&')).catch(() => {})));
    } catch (_) {}
  }
})()));

async function page(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then(r => { if (r.ok && !r.redirected) c.put('page', r.clone()); return r; });
  const saved = await c.match('page');
  if (!saved) return net;
  const slow = new Promise(ok => setTimeout(() => ok(saved), 4000));
  return Promise.race([net.catch(() => saved), slow]).then(r => r.clone());
}
async function asset(req, box = CACHE) {
  const c = await caches.open(box);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) c.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.origin === location.origin) {
    if (u.pathname.startsWith('/__/')) return;            // inicio de sesión de Firebase
    if (r.mode === 'navigate') e.respondWith(page(r));
    else if (/\/portadas\/\d+\.jpg$/.test(u.pathname)) e.respondWith(asset(r, COVERS));
    else if (/\.(png|webmanifest)$|\/datos\.js$/.test(u.pathname)) e.respondWith(asset(r));
  } else if (STATIC.test(r.url)) e.respondWith(asset(r));
});
