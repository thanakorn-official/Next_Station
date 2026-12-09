// End-to-end check of the desktop app (Windows): launch the real Tauri build, attach to its WebView2 over CDP,
// and check the page gets its fares from the Rust core.
// usage: (cd tauri && node tools/prepare.mjs && cd src-tauri && cargo build) then node tests/tauri.mjs
import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import fs from 'node:fs';

const exe = fileURLToPath(new URL('../tauri/target/debug/skytrain-fare.exe', import.meta.url));
if (!fs.existsSync(exe)) { console.log('no desktop build at', exe, '- build it first (see the usage line)'); process.exit(1); }
const app = spawn(exe, [], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' } });
let fails = 0;
const ok = (cond, what, extra = '') => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', what, extra); };
const sheet = p => p.innerText('#sbody').then(t => t.replace(/\s+/g, ' '));
try {
  let b; for (let i = 0; i < 40 && !b; i++) { try { b = await chromium.connectOverCDP('http://127.0.0.1:9333'); } catch { await new Promise(r => setTimeout(r, 500)); } }
  const p = b.contexts()[0].pages()[0]; await p.waitForFunction(() => window.__app, null, { timeout: 15000 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  ok(await p.evaluate(() => window.__app.isTauri), 'the page runs inside the app and uses the Rust core');
  const rust = await p.evaluate(() => window.__TAURI__.core.invoke('plan', { a: 'N8', b: 'BL26', pref: { who: 'student', cards: { bts_stored: true, mrt_card: true } } })
    .then(r => ({ kind: r.fare.kind, adult: r.fare.total.adult, price: r.price.total, legs: r.route.legs.length })));
  ok(rust.kind === 'cross' && rust.adult === 44, 'Rust plan for N8 -> BL26', JSON.stringify(rust));
  await p.evaluate(() => { sessionStorage.clear(); window.__app.setPref('adult', { bts_stored: true, bts_single: false, mrt_card: true, mrt_token: false }); });
  await p.evaluate(() => { window.__app.clear(); window.__app.pick('N8'); window.__app.pick('BL26'); }); await p.waitForTimeout(800);
  ok((await p.innerText('.tk-price')) === '44', 'adult fare on the ticket', (await sheet(p)).slice(0, 80));
  await p.evaluate(() => window.__app.setPref('senior')); await p.waitForTimeout(500);
  ok((await p.innerText('.tk-price')) === '22', 'senior fare on the ticket');
  await p.evaluate(() => { window.__app.setPref('adult'); window.__app.clear(); window.__app.pick('N24'); window.__app.pick('S12'); }); await p.waitForTimeout(800);
  ok((await p.locator('#rsvg polyline').count()) > 0, 'route drawn on the map', `${await p.locator('#rsvg *').count()} svg elements`);
  ok(await p.evaluate(() => document.querySelector('#base').naturalWidth > 0), 'map picture loads in the app');
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
} finally { app.kill(); }
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
