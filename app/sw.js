// Offline support for the installed web app (iOS + Android).
// V is rewritten by tools/build_data.py with a hash of the app files, so a new build replaces the old cache.
// FILES are stored at install, all from one build, and served from that snapshot until the next build's worker takes over;
// they are never refreshed one by one (that mixed an old index.html with a new app.js). Map tiles are cached when first viewed.
const V='fare-aa31c30468';
const FILES=['./','index.html','table.html','manifest.webmanifest',
  'css/base.css','css/app.css','css/table.css',
  'js/data.js','js/coords.js','js/route.js','js/core.js','js/tiles.js','js/ui.js','js/app.js','js/table.js',
  'map/light.webp','map/dark.webp',
  'img/icon-192.png','img/icon-512.png','img/icon-maskable-512.png','img/apple-touch-icon.png',
  'img/logo/app-tile.webp','img/logo/map-network.webp','img/logo/route-blue.webp','img/logo/station-blue.webp','img/logo/pin-shadow.webp','img/logo/pin.webp','img/logo/route-green.webp','img/logo/route-pink.webp','img/logo/route-yellow.webp','img/logo/route-purple.webp',
  'fonts/plex-looped-400-thai.woff2','fonts/plex-looped-400-latin.woff2','fonts/plex-looped-600-thai.woff2',
  'fonts/plex-looped-600-latin.woff2','fonts/plex-thai-600-thai.woff2'];

self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));   // past the HTTP cache
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));

// the app's own files: from this build's snapshot (works offline, opens instantly). Pages are looked up without their ?query.
// Anything else (map tiles): from the cache if seen before, else from the network, and kept.
self.addEventListener('fetch',e=>{
  const req=e.request, url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin)return;
  e.respondWith(caches.open(V).then(async cache=>{
    const page=req.mode==='navigate'?(url.pathname.endsWith('table.html')?'table.html':'index.html'):null;
    const hit=await cache.match(page||req,{ignoreSearch:true});
    if(hit)return hit;
    try{const r=await fetch(req);if(r.ok&&!page)cache.put(req,r.clone());return r;}
    catch(_){return new Response('offline',{status:503});}
  }));
});
