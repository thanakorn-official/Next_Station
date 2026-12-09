// PWA checks over a throwaway local http server (service workers need http(s), not file://).
import { chromium, devices } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const ROOT='C:/Users/Espresso/Desktop/SkyTrain/app';
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{let f=decodeURIComponent(q.url.split('?')[0]);if(f==='/')f='/index.html';const p=path.join(ROOT,f);
  if(!p.startsWith(path.normalize(ROOT))||!fs.existsSync(p)){r.writeHead(404);return r.end();} r.writeHead(200,{'content-type':TYPES[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(r);});
await new Promise(r=>srv.listen(8799,'127.0.0.1',r)); const URL0='http://127.0.0.1:8799/';
const b=await chromium.launch(); const ok=(c,m)=>console.log((c?'PASS ':'FAIL ')+m);
try{
  // ---------- Android (Pixel)
  const ctx=await b.newContext({...devices['Pixel 7']}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL0); 
  const man=await p.evaluate(async()=>{const m=await (await fetch('manifest.webmanifest')).json();const st=await Promise.all(m.icons.map(i=>fetch(i.src).then(r=>r.status)));return {m,st};});
  ok(man.m.display==='standalone'&&man.m.icons.some(i=>i.purpose==='maskable')&&man.st.every(s=>s===200),`manifest ok: ${man.m.short_name}, icons ${man.st.join(',')}`);
  await p.evaluate(()=>navigator.serviceWorker.ready); await p.reload(); await p.waitForFunction(()=>navigator.serviceWorker.controller);
  const cached=await p.evaluate(async()=>{const ks=await caches.keys();const c=await caches.open(ks[0]);return {k:ks,n:(await c.keys()).length};});
  ok(cached.n>=13,`service worker active, cache ${cached.k.join(',')} has ${cached.n} files`);
  // fake the browser's install event -> button appears -> click calls prompt()
  await p.evaluate(()=>{const e=new Event('beforeinstallprompt');e.prompt=()=>{window.__prompted=true;};e.userChoice=Promise.resolve({outcome:'accepted'});dispatchEvent(e);});
  ok(await p.isVisible('#install'),'Android: install button shown after beforeinstallprompt');
  await p.click('#install'); await p.waitForTimeout(200); ok(await p.evaluate(()=>window.__prompted===true),'Android: tapping it opens the install prompt');
  // offline
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(()=>{sessionStorage.clear();window.__app.pick('N8');window.__app.pick('BL26');}); await p.waitForTimeout(400);
  const sheet=(await p.innerText('#sbody')).replace(/\n+/g,' | ');
  ok(sheet.includes('44 บาท'),'offline: map loads and fare works -> '+sheet.slice(0,60));
  ok(await p.evaluate(()=>document.querySelector('#world img').naturalWidth>0),'offline: map image loaded from cache');
  await p.goto(URL0+'table.html').then(()=>ok(true,'offline: table.html opens')).catch(e=>ok(false,'offline table.html '+e.message));
  ok(errs.length===0,'no page errors '+JSON.stringify(errs));
  await ctx.close();
  // ---------- iPhone
  const ic=await b.newContext({...devices['iPhone 15']}); const ip=await ic.newPage(); await ip.goto(URL0); await ip.waitForTimeout(400);
  ok(await ip.isVisible('#install'),'iOS: install button shown');
  await ip.click('#install'); await ip.waitForTimeout(200);
  const txt=(await ip.innerText('#mbox')).replace(/\n+/g,' | ');
  ok(txt.includes('เพิ่มไปยังหน้าจอโฮม'),'iOS: instructions -> '+txt.slice(0,90));
  await ip.screenshot({path:'pwa_ios.png'});
  const head=await ip.evaluate(()=>({t:document.querySelector('link[rel=apple-touch-icon]')?.href,c:document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content}));
  ok(head.t&&head.c==='yes','iOS meta tags present');
  await ip.click('#inever'); ok(!(await ip.isVisible('#install')),'iOS: "don\'t show again" hides the button');
  await ic.close();
} finally { await b.close(); srv.close(); }
