// Installable web app checks: manifest, service worker, offline use, install prompts (Android + iOS).
// usage: node tests/pwa.mjs   (exit code 1 if anything fails)
import fs from 'node:fs';
import { chromium, devices } from 'playwright';
import { startServer } from '../tools/serve.mjs';

const srv = await startServer(); const URL0 = srv.url;
const b = await chromium.launch();
// a returning visitor: the first-visit poster is tested on its own
const rawContext = b.newContext.bind(b);
b.newContext = async o => { const c = await rawContext(o); await c.addInitScript(() => { localStorage.setItem('nextstation-poster', 'common-fare-2027-v3'); if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('nextstation-lang', 'th'); } }); return c; };
b.newPage = async o => (await b.newContext(o)).newPage();
let fails = 0;
const ok = (cond, what, extra = '') => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', what, extra); };
try {
  /* ---------- Android (Pixel) ---------- */
  const ctx = await b.newContext({ ...devices['Pixel 7'] }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.__pct = []; addEventListener('sw-progress', e => window.__pct.push(e.detail)); });
  await p.goto(URL0);
  const man = await p.evaluate(async () => { const m = await (await fetch('manifest.webmanifest')).json(); const st = await Promise.all(m.icons.map(i => fetch(i.src).then(r => r.status))); return { m, st }; });
  ok(man.m.display === 'standalone' && man.m.icons.some(i => i.purpose === 'maskable') && man.st.every(s => s === 200), `manifest ok: ${man.m.short_name}, icons ${man.st.join(',')}`);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller);
  const cached = await p.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks[0]); return { k: ks, n: (await c.keys()).length }; });
  const nfiles = Object.keys(JSON.parse(fs.readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8').match(/const FILES=(.*?);\r?\n/)[1])).length;
  ok(cached.n >= nfiles, `service worker active, cache ${cached.k.join(',')} has ${cached.n} entries for ${nfiles} app files (map tiles included)`);
  ok(!(await p.isVisible('#install')), 'Android: no install offer before the browser allows it');
  await p.click('#menubtn'); await p.waitForTimeout(400);   // the install button lives in the menu
  // the browser's install event -> the offer appears -> tapping it calls prompt()
  await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
  ok(await p.isVisible('#install'), 'Android: install offer shown after beforeinstallprompt');
  await p.click('#install'); await p.waitForTimeout(300);
  ok((await p.textContent('#mbox')).includes('เพิ่มไปยังหน้าจอโฮม') && (await p.textContent('#mbox')).includes('ติดตั้งแอป'), 'Android: the install button opens a card with the steps for Android and iPhone');
  await p.click('#doinstall'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => window.__prompted === true), 'Android: tapping it opens the install prompt');
  ok(await p.evaluate(() => document.querySelector('#install').classList.contains('busy') && !document.querySelector('#install').hidden),
    'Android: after "install" the button spins until the phone has installed the app');
  await p.evaluate(() => dispatchEvent(new Event('appinstalled'))); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.querySelector('#install').hidden), 'Android: the offer goes once the app is installed');
  // offline
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(600);
  await p.evaluate(() => { sessionStorage.clear(); window.__app.clear(); window.__app.pick('N8'); window.__app.pick('BL26'); }); await p.waitForTimeout(400);
  const sheet = (await p.innerText('#sbody')).replace(/\s+/g, ' ');
  ok(sheet.includes('47') && sheet.includes('บาท'), 'offline: map opens and the fare works', sheet.slice(0, 60));
  ok(await p.evaluate(() => document.querySelector('#base').naturalWidth > 0), 'offline: map picture comes from the cache');
  ok(await p.evaluate(() => document.fonts.check('600 16px "NS Display"', 'สถานี')), 'offline: the app font comes from the cache');
  const tiles = await p.evaluate(async () => { await window.__app.zoomTo(900, 900, 3); await new Promise(r => setTimeout(r, 900)); return [...document.querySelectorAll('img')].filter(i => /tiles/.test(i.src)).map(i => i.complete && i.naturalWidth > 0); });
  ok(tiles.length > 0 && tiles.every(Boolean), `offline: zoomed-in map tiles never seen before come from the cache (${tiles.length})`);
  await p.goto(URL0 + 'table.html?from=N8'); await p.waitForTimeout(400);
  ok((await p.$$eval('#tres tbody tr', xs => xs.length)) > 100, 'offline: the fare table opens');
  ok(errs.length === 0, 'no page errors', JSON.stringify(errs));
  await ctx.close();

  /* ---------- auto update: a new build is found at launch, the app says so, updates, and opens again ---------- */
  {
    let build = '';
    const us = await startServer(0, '127.0.0.1', { swExtra: () => build });
    const uc = await b.newContext({ ...devices['Pixel 7'] }); const up = await uc.newPage();
    await up.goto(us.url); await up.evaluate(() => navigator.serviceWorker.ready); await up.reload(); await up.waitForFunction(() => navigator.serviceWorker.controller);
    await up.waitForTimeout(500);
    ok(!(await up.isVisible('#upd')), 'update: nothing to do when the app is the latest build');
    build = '\n// next build';   // a new version goes live
    const reloaded = up.waitForEvent('load', { timeout: 20000 }).catch(() => null);
    await up.reload();
    const shown = await up.waitForSelector('#upd', { timeout: 8000 }).then(() => true, () => false);
    ok(shown, 'update: at launch the app finds the new build and shows "กำลังอัปเดตแอป"');
    await reloaded; await up.waitForLoadState('load'); await up.waitForTimeout(1500);
    const after = await up.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const t = await (await fetch('sw.js', { cache: 'no-store' })).text(); return { upd: !!document.querySelector('#upd'), active: !!(r && r.active), latest: t.includes('next build') }; });
    ok(after.active && !after.upd, 'update: the app opens again on the new build', JSON.stringify(after));
    await uc.close(); await us.close();
  }

  /* ---------- iPhone ---------- */
  const ic = await b.newContext({ ...devices['iPhone 15'] }); const ip = await ic.newPage(); await ip.goto(URL0); await ip.waitForTimeout(500);
  await ip.click('#menubtn'); await ip.waitForTimeout(400);
  ok(await ip.isVisible('#install'), 'iOS: install button in the menu');
  await ip.click('#install'); await ip.waitForTimeout(250);
  const txt = (await ip.innerText('#mbox')).replace(/\s+/g, ' ');
  ok(txt.includes('เพิ่มไปยังหน้าจอโฮม'), 'iOS: instructions', txt.slice(0, 80));
  const head = await ip.evaluate(() => ({ t: document.querySelector('link[rel=apple-touch-icon]')?.href, c: document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content }));
  ok(head.t && head.c === 'yes', 'iOS: home-screen icon and full-screen tags present');
  await ip.click('#idone'); await ip.waitForTimeout(250);
  ok(!(await ip.isVisible('#mbox')), 'iOS: the instructions close');
  await ic.close();
} finally { await b.close(); await srv.close(); }
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
