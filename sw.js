/* 피클달력 Service Worker — 앱 셸 + 아이콘 + events.enc.json 오프라인 캐시
   빌드 버전: d99289ca · GitHub Pages 서브경로(/pickle-calendar/) 호환: 모든 경로를 SW 위치 기준 상대경로로 해석
   - HTML/events.enc.json: 네트워크 우선(성공 시 캐시 갱신) → 오프라인 시 캐시
   - 아이콘/manifest 등: stale-while-revalidate
*/
const VERSION = 'pickle-calendar-d99289ca';
const SCOPE_URL = new URL('./', self.location.href);
const SCOPE_PATH = SCOPE_URL.pathname;          // 예: '/pickle-calendar/' 또는 '/'
const abs = (rel) => new URL(rel, SCOPE_URL).href;
const PRECACHE = [
  './', './index.html', './manifest.webmanifest', './events.enc.json',
  './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-512-maskable.png', './icons/apple-touch-icon-180.png'
].map(abs);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(PRECACHE.map(async (url) => {
      try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) { /* events.enc.json 없을 때도 설치는 진행 */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('pickle-calendar-') && k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function isNetworkFirst(pathname) {
  return pathname === SCOPE_PATH || pathname === SCOPE_PATH + 'index.html' || pathname === SCOPE_PATH + 'events.enc.json';
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PATH)) return;

  if (req.mode === 'navigate' || isNetworkFirst(url.pathname)) {
    event.respondWith((async () => {
      const cacheKey = isNetworkFirst(url.pathname) ? url.pathname : SCOPE_PATH + 'index.html';
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const cache = await caches.open(VERSION);
          try { await cache.put(cacheKey, res.clone()); } catch (e) {}
        }
        return res;
      } catch (e) {
        const cache = await caches.open(VERSION);
        const fallback = await cache.match(cacheKey);
        if (fallback) return fallback;
        return new Response('오프라인 상태예요. 한 번이라도 열었던 기기에서 다시 시도해 주세요.',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(req);
    const network = fetch(req).then(async (res) => {
      if (res && res.ok) { try { await cache.put(req, res.clone()); } catch (e) {} }
      return res;
    }).catch(() => null);
    return cached || (await network) || new Response('', { status: 504 });
  })());
});
