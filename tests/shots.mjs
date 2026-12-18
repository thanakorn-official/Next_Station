// Screenshots of the app for the README (docs/screenshots/) and for eyeballing a change.
// usage: node tests/shots.mjs
import { chromium, devices } from 'playwright';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { startServer } from '../tools/serve.mjs';

const OUT = fileURLToPath(new URL('../docs/screenshots/', import.meta.url)); fs.mkdirSync(OUT, { recursive: true });
const srv = await startServer();
const b = await chromium.launch();
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent };
const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
let errors = 0;
async function shot(name, opts, steps) {
  const ctx = await b.newContext(opts); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(srv.url); await p.waitForTimeout(900);
  await steps(p); await p.waitForTimeout(1100);
  await p.screenshot({ path: OUT + name + '.png' });
  if (errs.length) { errors += errs.length; console.log(name, 'errors:', errs); } else console.log('ok', name);
  await ctx.close();
}
const trip = (a, z) => p => p.evaluate(([a, z]) => { window.__app.pick(a); window.__app.pick(z); }, [a, z]);

await shot('phone-start', { ...phone, colorScheme: 'light' }, async () => {});
await shot('phone-fare', { ...phone, colorScheme: 'light' }, trip('N8', 'BL26'));
await shot('phone-route', { ...phone, colorScheme: 'light' }, async p => { await trip('E15', 'BL10')(p); await p.waitForTimeout(400); await p.click('#more'); });
await shot('phone-dark-route', { ...phone, colorScheme: 'dark' }, async p => { await trip('BRT05', 'BL10')(p); await p.waitForTimeout(400); await p.click('#more'); });
await shot('phone-cards', { ...phone, colorScheme: 'light' }, async p => { await p.click('#menubtn'); await p.waitForTimeout(400); await p.click('#setbtn'); await p.waitForTimeout(400); await p.click('#prefbtn'); });
await shot('phone-search', { ...phone, colorScheme: 'dark' }, async p => { await p.click('#srch'); await p.fill('#sq', 'สยาม'); });
await shot('phone-table', { ...phone, colorScheme: 'light' }, p => p.goto(srv.url + 'table.html?from=CEN'));
await shot('desktop-light', { ...desk, colorScheme: 'light' }, async p => { await trip('N8', 'BL26')(p); await p.waitForTimeout(400); await p.click('#more'); });
await shot('desktop-dark', { ...desk, colorScheme: 'dark' }, async p => { await trip('PK16', 'S12')(p); await p.waitForTimeout(400); await p.click('#more'); });
await b.close(); await srv.close();
console.log(errors ? `${errors} console errors` : 'no console errors');
process.exit(errors ? 1 : 0);
