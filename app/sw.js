// Offline support for the installed web app (iOS + Android).
// V is rewritten by tools/build_data.py with a hash of the app files, so a new build replaces the old cache.
// FILES are stored at install; map tiles are cached the first time they are viewed.
const V='fare-e1464c6899';
const FILES=['./','index.html','table.html','manifest.webmanifest',
  'css/base.css','css/app.css','css/table.css',
  'js/data.js','js/coords.js','js/route.js','js/core.js','js/tiles.js','js/ui.js','js/app.js','js/table.js',
  'map/light.webp','map/dark.webp',
  'img/icon-192.png','img/icon-512.png','img/icon-maskable-512.png','img/apple-touch-icon.png',
  'fonts/plex-looped-400-thai.woff2','fonts/plex-looped-400-latin.woff2','fonts/plex-looped-600-thai.woff2',
  'fonts/plex-looped-600-latin.woff2','fonts/plex-thai-600-thai.woff2'];

self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));

// cache first (works offline, opens instantly), refresh the cached copy in the background
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  e.respondWith(caches.open(V).then(async cache=>{
    const hit=await cache.match(req,{ignoreSearch:true}) || (req.mode==='navigate'?await cache.match('index.html'):null);
    const net=fetch(req).then(r=>{if(r.ok)cache.put(req,r.clone());return r;}).catch(()=>null);
    return hit || (await net) || new Response('offline',{status:503});
  }));
});
