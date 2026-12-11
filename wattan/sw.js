// يربط إشعارات OneSignal (Push مجانية) مع التخزين المؤقت للعمل بدون إنترنت
try { importScripts('https://cdn.onesignal.com/sdks/OneSignalSDKWorker.js'); } catch (e) {}

const CACHE = 'wattan-v3';
const TILE_LIMIT = 6000;
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-256.png', './icon-512.png', './libs/maplibre-gl.js', './libs/maplibre-gl.css', './libs/supabase.js'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', e => {
  e.waitUntil(self.clients.claim());
});

const isCDN  = u => /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/.test(u);
const isTile = u => /tiles\.openfreemap\.org|server\.arcgisonline\.com/.test(u);
const isData = u => /\.supabase\.co\/rest\/v1\//.test(u);

async function trim(cache, max){
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url;

  // الصفحة نفسها: من الشبكة أولًا، وإذا ما فيه إنترنت نعرض النسخة المحفوظة
  if (req.mode === 'navigate'){
    e.respondWith(
      fetch(req).then(r => {
        caches.open(CACHE).then(c => c.put('./index.html', r.clone()));
        return r;
      }).catch(async () => {
        const cached = await caches.match('./index.html') || await caches.match('./');
        if (cached) return cached;
        return new Response('<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;text-align:center;padding:40px"><h3>لا يوجد اتصال</h3><p>افتح التطبيق بالإنترنت مرة وحدة عشان يتحفظ للعمل بدون نت.</p></body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      })
    );
    return;
  }

  const isLocalLib = new URL(url).origin === self.location.origin && /\/(libs|icon-)/.test(url);
  if (!(isData(url) || isCDN(url) || isTile(url) || isLocalLib)) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);

    // بيانات الأماكن: من الشبكة أولًا، والنسخة المحفوظة إذا انقطع النت
    if (isData(url)){
      try {
        const r = await fetch(req);
        if (r.ok) cache.put(req, r.clone());
        return r;
      } catch (err){
        return hit || Response.error();
      }
    }

    // المكتبات والخرائط: من الكاش أولًا
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r.ok || r.type === 'opaque'){
        cache.put(req, r.clone());
        if (isTile(url)) trim(cache, TILE_LIMIT);
      }
      return r;
    } catch (err){
      return Response.error();
    }
  })());
});
