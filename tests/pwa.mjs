// Installable web app checks: manifest, service worker, offline use, install prompts (Android + iOS).
// usage: node tests/pwa.mjs   (exit code 1 if anything fails)
import { chromium, devices } from 'playwright';
import { startServer } from '../tools/serve.mjs';

const srv = await startServer(); const URL0 = srv.url;
const b = await chromium.launch();
let fails = 0;
const ok = (cond, what, extra = '') => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', what, extra); };
try {
  /* ---------- Android (Pixel) ---------- */
  const ctx = await b.newContext({ ...devices['Pixel 7'] }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL0);
  const man = await p.evaluate(async () => { const m = await (await fetch('manifest.webmanifest')).json(); const st = await Promise.all(m.icons.map(i => fetch(i.src).then(r => r.status))); return { m, st }; });
  ok(man.m.display === 'standalone' && man.m.icons.some(i => i.purpose === 'maskable') && man.st.every(s => s === 200), `manifest ok: ${man.m.short_name}, icons ${man.st.join(',')}`);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller);
  const cached = await p.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks[0]); return { k: ks, n: (await c.keys()).length }; });
  ok(cached.n >= 26, `service worker active, cache ${cached.k.join(',')} has ${cached.n} files`);
  ok(!(await p.isVisible('#install')), 'Android: no install offer before the browser allows it');
  // the browser's install event -> the offer appears -> tapping it calls prompt()
  await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
  ok(await p.isVisible('#install'), 'Android: install offer shown after beforeinstallprompt');
  await p.click('#install'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => window.__prompted === true), 'Android: tapping it opens the install prompt');
  // offline
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(600);
  await p.evaluate(() => { sessionStorage.clear(); window.__app.clear(); window.__app.pick('N8'); window.__app.pick('BL26'); }); await p.waitForTimeout(400);
  const sheet = (await p.innerText('#sbody')).replace(/\s+/g, ' ');
  ok(sheet.includes('44') && sheet.includes('บาท'), 'offline: map opens and the fare works', sheet.slice(0, 60));
  ok(await p.evaluate(() => document.querySelector('#base').naturalWidth > 0), 'offline: map picture comes from the cache');
  ok(await p.evaluate(() => document.fonts.check('600 16px "NS Display"', 'สถานี')), 'offline: the app font comes from the cache');
  await p.goto(URL0 + 'table.html?from=N8'); await p.waitForTimeout(400);
  ok((await p.$$eval('#tres tbody tr', xs => xs.length)) > 100, 'offline: the fare table opens');
  ok(errs.length === 0, 'no page errors', JSON.stringify(errs));
  await ctx.close();

  /* ---------- iPhone ---------- */
  const ic = await b.newContext({ ...devices['iPhone 15'] }); const ip = await ic.newPage(); await ip.goto(URL0); await ip.waitForTimeout(500);
  ok(await ip.isVisible('#install'), 'iOS: install offer shown under the steps');
  await ip.click('#install'); await ip.waitForTimeout(250);
  const txt = (await ip.innerText('#mbox')).replace(/\s+/g, ' ');
  ok(txt.includes('เพิ่มไปยังหน้าจอโฮม'), 'iOS: instructions', txt.slice(0, 80));
  const head = await ip.evaluate(() => ({ t: document.querySelector('link[rel=apple-touch-icon]')?.href, c: document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content }));
  ok(head.t && head.c === 'yes', 'iOS: home-screen icon and full-screen tags present');
  await ip.click('#inever'); await ip.waitForTimeout(150);
  ok(!(await ip.isVisible('#install')), 'iOS: "don\'t show again" hides the offer');
  await ip.reload(); await ip.waitForTimeout(400);
  ok(!(await ip.isVisible('#install')), 'iOS: and it stays hidden after a reload');
  await ic.close();
} finally { await b.close(); await srv.close(); }
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
