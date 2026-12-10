// Check the BTS fares the app uses against https://www.bts.co.th/routemap.html, live, in a real browser (Playwright).
// usage: node tools/verify_bts.mjs N9>YL01 YL01>PK10 ...     the pairs named
//        ALL=1 node tools/verify_bts.mjs                      every pair in data/bts_fares.jsonl
//        SAMPLE=300 node tools/verify_bts.mjs                 a random 300 of them
//        env WORKERS=n (parallel pages, default 3), DELAY=ms between requests (default 800)
// -> tools/out/verify_bts.json (every answer), and prints each pair whose site fares differ from data/bts_fares.jsonl
import { chromium } from 'playwright';
import fs from 'fs';
const DATA = new URL('../data/', import.meta.url), OUT = new URL('./out/', import.meta.url); fs.mkdirSync(OUT, { recursive: true });
const lines = JSON.parse(fs.readFileSync(new URL('bts_stations.json', DATA), 'utf8'));
const lineOf = {}; for (const l of lines) for (const s of l.stations) if (!lineOf[s.key]) lineOf[s.key] = l.id;
const saved = new Map(fs.readFileSync(new URL('bts_fares.jsonl', DATA), 'utf8').split('\n').filter(Boolean).map(x => { const j = JSON.parse(x); return [j.from + '>' + j.to, j]; }));
let todo = process.argv.slice(2).map(x => x.split('>'));
if (process.env.ALL) todo = [...saved.keys()].map(k => k.split('>'));
if (process.env.SAMPLE) { const ks = [...saved.keys()]; for (let i = ks.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ks[i], ks[j]] = [ks[j], ks[i]]; } todo = ks.slice(0, +process.env.SAMPLE).map(k => k.split('>')); }
const delay = +process.env.DELAY || 800, W = +process.env.WORKERS || 3, total = todo.length;
console.log('pairs to check', total);

async function pick(p, type, key) {   // as scraper/bts_fares.mjs
  const lid = lineOf[key];
  await p.click(`#searchst-${type}`); await p.waitForTimeout(250);
  const st = p.locator(`ul[data-type="${type}"] ul.station-lists[data-id="${lid}"] li[data-stkey="${key}"]`);
  if (!(await st.count()) || !(await st.isVisible())) { await p.click(`ul[data-type="${type}"] li.line[data-line-id="${lid}"]`); await p.waitForTimeout(250); }
  await st.click(); await p.waitForTimeout(150);
}
async function one(p, a, z) {
  await p.goto('https://www.bts.co.th/routemap.html', { waitUntil: 'networkidle' });
  await pick(p, 'origin', a); await pick(p, 'destination', z);
  await p.click('#btn-submitjourney');
  await p.getByText('ดูอัตราค่าโดยสาร').first().waitFor({ timeout: 15000 });
  await p.getByText('ดูอัตราค่าโดยสาร').first().click();
  const m = p.locator('[class*=fare],[id*=fare],.modal.show,[class*=price]').first();
  await m.waitFor({ timeout: 10000 });
  const txt = (await m.innerText()).split('\n').map(s => s.trim()).filter(Boolean);
  const fares = []; for (let i = 0; i < txt.length; i++) { const mm = txt[i].match(/^(\d+)\s*บาท$/); if (mm) fares.push({ en: txt[i - 1], baht: +mm[1] }); }
  const body = await p.evaluate(() => document.body.innerText);
  const info = body.match(/เปลี่ยนสาย\s*\n?\s*(\d+) ครั้ง[\s\S]*?(\d+) สถานี[\s\S]*?~\s*(\d+) นาที/);
  return { from: a, to: z, fares, stops: info ? +info[2] : null, transfers: info ? +info[1] : null };
}
const key = f => f.map(x => `${x.en}=${x.baht}`).sort().join(' | ');
const results = [], diffs = [], failed = [];
const b = await chromium.launch();
async function worker() {
  const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
  while (todo.length) {
    const [a, z] = todo.shift();
    let r = null;
    for (let k = 0; k < 2 && !r; k++) try { r = await one(p, a, z); if (!r.fares.length) r = null; } catch (e) { /* try again */ }
    if (!r) { failed.push(a + '>' + z); continue; }
    results.push(r);
    const s = saved.get(a + '>' + z) || saved.get(z + '>' + a);
    if (!s || key(s.fares) !== key(r.fares)) { diffs.push({ pair: a + '>' + z, site: key(r.fares), data: s ? key(s.fares) : '(not saved)', stops: r.stops }); console.log('DIFF', a + '>' + z, '\n  site:', key(r.fares), '\n  data:', s ? key(s.fares) : '(not saved)'); }
    if (results.length % 50 === 0) console.log(results.length + '/' + total, 'checked,', diffs.length, 'differ');
    await new Promise(r => setTimeout(r, delay));
  }
}
await Promise.all(Array.from({ length: W }, worker));
await b.close();
fs.writeFileSync(new URL('verify_bts.json', OUT), JSON.stringify({ checked: new Date().toISOString(), results, diffs, failed }, null, 1));
console.log(`checked ${results.length} of ${total}: ${diffs.length} differ from the data, ${failed.length} could not be read`, failed.length ? failed.join(' ') : '');
