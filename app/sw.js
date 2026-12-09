// Offline support for the installed web app (iOS + Android).
// V is rewritten by scraper/build_data.py with a hash of the app files, so a new build replaces the old cache.
const V='fare-51d8346bfc';
const FILES=['./','index.html','table.html','data.js','coords.js','route.js','core.js','map.jpg','manifest.webmanifest',
  'icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png'];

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
