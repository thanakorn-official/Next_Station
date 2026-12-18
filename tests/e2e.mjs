// End-to-end checks of the web app in Chromium (phone + desktop). Exit code 1 if anything fails.
// usage: node tests/e2e.mjs
import { chromium, devices } from 'playwright';
import { startServer } from '../tools/serve.mjs';

const srv = await startServer();
const b = await chromium.launch();
// a returning visitor: the first-visit poster is tested on its own
const rawContext = b.newContext.bind(b);
b.newContext = async o => { const c = await rawContext(o); await c.addInitScript(() => { localStorage.setItem('nextstation-poster', 'common-fare-2027-v3'); if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('nextstation-lang', 'th'); } }); return c; };
b.newPage = async o => (await b.newContext(o)).newPage();
let fails = 0;
const ok = (cond, what, extra = '') => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', what, extra); };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent };

async function open(opts) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(srv.url); await p.waitForTimeout(700);
  return { ctx, p, errs };
}
const state = p => p.evaluate(() => { const s = window.__app.state(); return { A: s.A && s.A.id, B: s.B && s.B.id, s: s.s, tx: s.tx, ty: s.ty }; });
const text = (p, sel) => p.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
// phones keep the card down after a station is picked; raise it to read or press what is inside
const up = async p => { if (await p.$('#sheet.folded:not(.empty)')) { await p.click('#grab'); await p.waitForTimeout(450); } };
// the shortest way is shown first; these press "cheapest" where a check is about that way's price
const cheapest = async p => { await p.evaluate(() => [...document.querySelectorAll('#alts button')].find(b => b.innerText.includes('ถูกที่สุด'))?.click()); await p.waitForTimeout(450); };
const trip = async (p, a, z) => { await p.evaluate(([a, z]) => { window.__app.clear(); window.__app.pick(a); window.__app.pick(z); }, [a, z]); await p.waitForTimeout(350); await up(p); };

/* ---------- phone, light ---------- */
{
  const { ctx, p, errs } = await open({ ...phone, colorScheme: 'light' });
  ok(!(await p.isVisible('#sheet')), 'start: no sheet on a phone until a station is picked');
  ok((await p.$eval('html', e => e.dataset.theme)) === 'light' && (await p.$eval('#base', e => e.getAttribute('src'))) === 'map/light-th.webp', 'light theme follows the phone');

  // tap a station on the map (once the splash is gone, or it takes the tap)
  await p.waitForSelector('#splash', { state: 'detached', timeout: 10000 });
  await p.evaluate(() => { const c = window.COORDS.N4; window.__app.zoomTo(c[0] * 1932, c[1] * 1932, 1.6); }); await p.waitForTimeout(900);   // close in: at 0.8 N5 is within a finger of N4 and the app asks which
  const pos = await p.evaluate(() => { const a = window.__app.state(), c = window.COORDS.N4; return { x: a.tx + c[0] * 1932 * a.s, y: a.ty + c[1] * 1932 * a.s }; });
  await p.touchscreen.tap(pos.x, pos.y); await p.waitForTimeout(600);
  ok((await state(p)).A === 'N4', 'tapping N4 on the map sets the origin', JSON.stringify(await state(p)));
  ok(!!(await p.$('#sheet.folded')), 'on a phone the card stays down once a station is picked');
  await up(p);
  ok((await text(p, '.guide li.now')).includes('แตะสถานีที่จะลง'), 'then step 2 asks for the destination');

  // destination by search
  await p.click('#srch'); await p.fill('#sq', 'BL26'); await p.click('#sl .it'); await p.waitForTimeout(500); await up(p);
  ok((await state(p)).B === 'BL26', 'search sets the destination');
  ok(await p.isVisible('.ticket'), 'ticket shows once both stations are set');

  // fares by passenger and card
  await trip(p, 'N8', 'BL26');
  ok((await text(p, '.fare-n')) === '47', 'N8 -> BL26 opens on the shortest way, 47', await text(p, '.fare-n'));
  await cheapest(p); await up(p);
  await p.evaluate(() => window.__app.setPref('adult', { bts_stored: true, bts_single: false, mrt_card: true, mrt_token: false })); await p.waitForTimeout(250);
  ok((await text(p, '.fare-n')) === '44', 'N8 -> BL26 adult fare is 44', await text(p, '.fare-n'));
  await p.evaluate(() => window.__app.setPref('senior')); await p.waitForTimeout(250);
  ok((await text(p, '.fare-n')) === '22', 'senior fare is 22', await text(p, '.fare-n'));
  await p.evaluate(() => window.__app.setPref('adult', { mrt_card: false, mrt_token: false })); await p.waitForTimeout(250);
  await p.click('#pinfo'); await p.waitForTimeout(300);
  ok((await text(p, '.fare-n')) !== '—' && (await p.getAttribute('#pinfo', 'class')).includes('warn') && (await text(p, '#mbox')).includes('เหรียญโดยสาร'),
    'no MRT card: the token fare is used, and its info card says so', await text(p, '#mbox'));
  await p.click('#idone2'); await p.waitForTimeout(250);
  await p.evaluate(() => window.__app.setPref('adult', { mrt_card: true })); await p.waitForTimeout(250);

  // a way to pay with no fare for the chosen passenger cannot be pressed
  await p.evaluate(() => document.querySelector('#prefbtn').click()); await p.waitForTimeout(400);   // the raised card covers the menu here
  const off = () => p.$$eval('.pay input:disabled', xs => xs.map(x => x.dataset.card).sort().join());
  ok(await off() === '', 'adult: every way to pay can be chosen', await off());
  await p.click('input[value=child] + .i'); await p.waitForTimeout(250);
  ok(await off() === 'bts_stored,emv', 'child: no Rabbit card or bank card', await off());
  await p.click('.pay.no .nope'); await p.waitForTimeout(350);
  ok((await text(p, '.pay.asked .why')).includes('ราคาเด็ก'), 'a tap on one that cannot be pressed says why', await text(p, '.pay.asked .why'));
  await p.click('input[value=student] + .i'); await p.waitForTimeout(250);
  ok(await off() === 'emv,mrt_token', 'student: no bank card or token', await off());
  await p.click('input[value=adult] + .i'); await p.click('#pdone'); await p.waitForTimeout(300);

  // the menu's station list, and the time card above the coupon
  await trip(p, 'YL01', 'PK22');
  ok(await p.evaluate(() => { const s = document.querySelector('.sum'), d = document.querySelector('.deal'); return !!(s.compareDocumentPosition(d) & 4); }) && /\d+ สถานี/.test(await text(p, '.sum')), 'time and station count sit above the coupon', await text(p, '.sum'));
  await p.evaluate(() => { document.querySelector('#menubtn').click(); }); await p.waitForTimeout(450);
  ok(await p.evaluate(() => { const o = [...document.querySelectorAll('#mitems > *')].filter(x => !x.classList.contains('off') && !x.hidden).map(x => x.id); return o.indexOf('stbtn') === o.indexOf('aboutbtn') + 1; }), 'the station list has its own menu button, after About');
  await p.evaluate(() => document.querySelector('#stbtn').click()); await p.waitForTimeout(400);
  await p.click('.stl summary'); await p.waitForTimeout(250);
  ok((await p.$$('.stl')).length === 11 && (await text(p, '.stl[open]')).includes('คูคต'), 'the station list names every line and its stations', (await text(p, '.stl[open] summary')));
  ok((await text(p, '.stl[open] summary .hrs')).includes('05:00') && (await text(p, '.stl[open] summary .hrs')).includes('01:00'), 'a line card shows its opening and closing times', await text(p, '.stl[open] summary .hrs'));
  ok((await text(p, '.stl summary')).includes('สายสุขุมวิท') && (await text(p, '#stlist')).includes('MRT — รถไฟฟ้ามหานคร') && (await text(p, '#stlist')).includes('สายเฉลิมรัชมงคล') && (await text(p, '#stlist')).includes('สายสีน้ำเงิน') && !(await text(p, '#stlist')).includes('MRT สาย'), 'lines are grouped by operator, the official name first, the colour as sub text', (await text(p, '.stl summary')));
  await p.fill('#stq', 'แดง'); await p.waitForTimeout(250);
  const hit = await p.$$eval('.stl', xs => xs.map(x => x.innerText.replace(/\s+/g, ' ').slice(0, 40)));
  ok(hit.some(h => h.includes('สายสีแดงเข้ม')) && hit.some(h => h.includes('สายสีแดงอ่อน')), 'the station list can be searched, by colour too', hit.join(' | '));
  await p.fill('#stq', 'หมอชิต'); await p.waitForTimeout(250);
  ok((await p.$$('.stl')).length >= 1 && (await text(p, '#stsum')).includes('พบ'), 'and by station name', await text(p, '#stsum'));
  await p.click('#stclose'); await p.waitForTimeout(300);

  // other ways to go: the shortest first, a tap takes another
  await trip(p, 'E4', 'N8'); await p.click('#grab'); await p.waitForTimeout(600);
  const tags = await p.$$eval('#alts button', xs => xs.map(x => x.innerText.replace(/\s+/g, ' ')));
  ok(tags.length > 1 && tags[0].includes('สั้นที่สุด'), 'other ways are offered, the shortest first', JSON.stringify(tags));
  await p.click('#alts button[data-alt="1"]'); await p.waitForTimeout(600);
  ok((await p.getAttribute('#alts button[data-alt="1"]', 'aria-pressed')) === 'true' && !!(await p.$('#rsvg .alt')), 'a tap switches to that way; the other is dashed');
  const at = () => p.$eval('#rsvg .runner circle', c => { const r = c.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)}`; });
  const was = await at(); await p.waitForTimeout(500);
  ok(was !== await at(), 'a train runs along the chosen way', was);
  await p.evaluate(() => document.querySelector('.pin.b .pin-x').click()); await p.waitForTimeout(500);
  ok((await state(p)).B === null && (await state(p)).A === 'E4', 'the x beside a pin name takes that pin off', JSON.stringify(await state(p)));
  await trip(p, 'N8', 'BL26'); await cheapest(p); await up(p);

  // route steps, per-system prices, transfers
  await p.click('#more'); await p.waitForTimeout(250);
  const strip = await text(p, '.strip');
  ok(strip.includes('สวนจตุจักร') && strip.includes('MRT 44'), 'route steps walk to Chatuchak Park and price the MRT part', strip.slice(0, 120));
  await trip(p, 'E1', 'BL10'); await p.click('#more'); await p.waitForTimeout(250);
  ok((await text(p, '.sum')).includes('เปลี่ยนสาย 1 ครั้ง'), 'BTS -> MRT trip counts one change of trains', await text(p, '.sum'));
  const parts = await p.$$eval('.box .fr .num', xs => xs.map(x => parseInt(x.innerText)));
  ok(parts.length === 3 && parts[0] + parts[1] === parts[2] && String(parts[2]) === await text(p, '.fare-n'), 'per-system fares add up to the ticket', JSON.stringify(parts));
  await p.click('#pinfo'); await p.waitForTimeout(250);
  ok((await text(p, '#mbox')).includes('ไม่ได้ประกาศราคารวมนี้'), 'combined BTS + MRT fare is labelled as not official, in its info card', await text(p, '#mbox'));
  await p.click('#idone2'); await p.waitForTimeout(250);

  // swap, clear, recent trips
  ok(await p.isVisible('#addstop') && await p.isVisible('.row .grip'), 'the + button and the three-bar handles show once both stations are chosen');
  const oldB = await p.evaluate(() => window.__app.state().B.id);
  await p.click('#addstop'); await p.waitForTimeout(500);
  ok((await p.$$('.row')).length === 3 && !(await p.isVisible('#sl')), 'the + button adds a row without opening the search');
  await p.evaluate(() => window.__app.pick('CEN')); await p.waitForTimeout(700);
  const via = () => p.evaluate(() => window.__app.state().VIA.map(x => x.id).join());
  ok(await via() === oldB && (await state(p)).B === 'CEN', 'the new row takes the next station picked and becomes the destination, the old destination is now a stop', await via());
  await up(p);
  ok((await p.$$('.mt-leg')).length === 2 && (await text(p, '.mt-total')).includes('บาท'), 'a trip with a stop shows one card per leg and a total');
  ok((await p.$$('.mt-w')).length === 4 && (await p.$$('.mt-k')).length === 5, 'the trip card lets you pick the passenger type and the cards right there');
  await p.click('.mt-w[data-who=senior]'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.querySelector('.mt-w.on').dataset.who) === 'senior', 'choosing a passenger type there takes effect');
  await p.click('.mt-w[data-who=adult]'); await p.waitForTimeout(400);
  await p.focus('.row[data-i="1"] .grip'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(700);
  ok((await state(p)).A === oldB, 'the arrow keys on the handle move a row up, and the trip follows the new order');
  await p.click('#addstop'); await p.waitForTimeout(300); await p.evaluate(() => window.__app.pick('S1')); await p.waitForTimeout(500);
  await p.click('#addstop'); await p.waitForTimeout(300); await p.evaluate(() => window.__app.pick('N5')); await p.waitForTimeout(500);
  ok((await p.$$('.row')).length === 3 && await p.isVisible('.row.sum'), 'over three rows the card folds into three: first, the stops between, last');
  await p.click('.row.sum'); await p.waitForTimeout(800);
  ok(await p.isVisible('.sumh') && (await p.$$('.row')).length > 3, 'tapping the middle row shows every stop, with a button to fold them again');
  await p.click('.sumh'); await p.waitForTimeout(800);
  ok(await p.isVisible('.row.sum'), 'the fold button folds them again');
  await trip(p, 'BL10', 'E1');
  await p.click('[data-clr=A]'); await p.click('[data-clr=B]'); await p.waitForTimeout(300);
  ok((await state(p)).A === null && !(await p.isVisible('#sheet')), 'clearing both hides the sheet again');
  await p.click('.row[data-slot=A] .tx'); await p.waitForTimeout(300);
  ok(await p.isVisible('#sl .rt') && (await p.$$('#sl .rt')).length <= 2, 'the last trips are offered in search, two at most');
  const found = async q => { await p.fill('#sq', q); return p.$$eval('#sl .it', xs => xs.map(x => x.dataset.id)); };
  const red = await found('สีแดง'), mrt = await found('mrt'), silom = await found('สีลม');
  ok(red.includes('RN06') && red.every(id => /^R[NW]/.test(id)), 'search by colour finds that line', red.join());
  ok(mrt.includes('BL26') && !mrt.includes('N8') && (await found('bts')).includes('N8'), 'search by operator finds its lines', String(mrt.length));
  ok(silom.includes('BL26') && silom.length < 5, 'a full station name stays that station', silom.join());
  await p.fill('#sq', '');
  await p.click('#sl .rt'); await p.waitForTimeout(400);
  ok((await state(p)).A === 'BL10' && (await state(p)).B === 'E1', 'tapping a recent trip loads it');

  // survives a reload
  await p.reload(); await p.waitForTimeout(700);
  ok((await state(p)).A === 'BL10' && await p.isVisible('.ticket'), 'reload keeps the trip');

  // sharp tiles when zoomed in
  await p.evaluate(() => { const c = window.COORDS.CEN; window.__app.zoomTo(c[0] * 1932, c[1] * 1932, 2.2); }); await p.waitForTimeout(400);
  await p.waitForFunction(() => { const xs = [...document.querySelectorAll('#tiles img')]; return xs.length > 0 && xs.every(x => x.complete); }, null, { timeout: 10000 }).catch(() => {});
  const tiles = await p.$$eval('#tiles img', xs => xs.map(x => [x.getAttribute('src'), x.complete && x.naturalWidth]));
  ok(tiles.length > 0 && tiles.every(t => t[1] === 514) && tiles.some(t => t[0].includes('/light-th/2/')), 'zooming in loads sharp level-2 tiles', `${tiles.length} tiles`);

  // dark mode
  await p.click('[data-clr=A]'); await p.click('#menubtn'); await p.waitForTimeout(400); await p.click('#setbtn'); await p.waitForTimeout(400); await p.click('#themebtn'); await p.waitForTimeout(1200);
  ok((await p.$eval('html', e => e.dataset.theme)) === 'dark' && (await p.$eval('#base', e => e.getAttribute('src'))) === 'map/dark-th.webp', 'theme button switches to the dark map');
  ok((await p.$$eval('#tiles img', xs => xs.every(x => x.getAttribute('src').includes('/dark-th/')))), 'tiles switch to dark too');
  ok((await p.evaluate(() => localStorage.getItem('theme'))) === 'dark', 'the choice is remembered');

  // search closes with Escape
  const under = await p.evaluate(() => { const r = document.querySelector('[data-slot=A]').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('.row'); });
  ok(!under && (await p.$$eval('#mitems > [data-label]', xs => xs.filter(x => x.offsetParent).every(x => getComputedStyle(x, '::before').content !== 'none') && xs.some(x => x.offsetParent))) === true, 'with the menu open the screen behind it cannot be pressed, and its buttons are named', String(under));
  await p.click('#menubtn'); await p.waitForTimeout(500);
  await p.click('[data-slot=A]'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(!(await p.isVisible('#search')), 'Escape closes the search');
  ok(errs.length === 0, 'no console errors on the phone', errs.join(' | '));
  await ctx.close();
}

/* ---------- phone, dark scheme ---------- */
{
  const { ctx, p, errs } = await open({ ...phone, colorScheme: 'dark' });
  ok((await p.$eval('html', e => e.dataset.theme)) === 'dark', 'dark phone opens in dark mode');
  ok(errs.length === 0, 'no console errors in dark mode', errs.join(' | '));
  await ctx.close();
}

/* ---------- links, the fare table, walkways ---------- */
{
  const { ctx, p, errs } = await open({ ...phone, colorScheme: 'light' });
  await p.goto(srv.url + '?from=N8&to=BL26'); await p.waitForTimeout(700);
  ok(JSON.stringify(await state(p)).includes('"A":"N8","B":"BL26"') && await p.isVisible('.ticket'), 'a link with ?from=N8&to=BL26 opens that trip');
  ok((await p.textContent('#live')).includes('47 บาท'), 'the fare is announced to screen readers', await p.textContent('#live'));
  await trip(p, 'E4', 'E6');
  ok(new URL(p.url()).search === '?from=E4&to=E6', 'the address follows the trip, so it can be shared', new URL(p.url()).search);
  await trip(p, 'N8', 'BL13');
  ok((await text(p, '#sbody')).includes('ทางเดินเชื่อม') && !(await p.isVisible('.who')), 'two stations joined by a walkway say so, without a card row');

  await p.goto(srv.url + 'table.html?from=N8'); await p.waitForTimeout(500);
  const rows = await p.$$eval('#tres tbody tr', xs => xs.length), all = await p.evaluate(() => window.DATA.stations.length);
  ok(rows === all - 1 && all === 207, 'fare table from Mo Chit lists every other station', `${rows} rows of ${all} stations`);
  const rangsit = await p.$eval('#tres a[href*="to=RN10"]', a => a.closest('tr').innerText.replace(/\s+/g, ' ')).catch(() => '');
  ok(/รวม \d ระบบ/.test(rangsit), 'a trip to the SRT Red Line is marked as adding systems', rangsit);
  const e4 = await p.$eval('#tres a[href*="to=E4"]', a => a.closest('tr').innerText.replace(/\s+/g, ' ')).catch(() => '');
  await p.goto(srv.url + '?from=N8&to=E4'); await p.waitForTimeout(500);
  ok(e4.includes(await text(p, '.fare-n')), 'table price matches the map for Mo Chit to Asok', `${e4} / ${await text(p, '.fare-n')}`);
  await p.goto(srv.url + 'table.html?from=N8'); await p.waitForTimeout(400);
  await p.click('#wseg [data-w=senior]'); await p.waitForTimeout(150);
  const senior = await p.$eval('#tres a[href*="to=E4"]', a => a.closest('tr').querySelector('td').innerText).catch(() => '');
  ok(+senior > 0 && +senior < parseInt(e4.match(/\b(\d+)\b/g).slice(-2)[0]), 'switching to senior prices changes the column', `senior ${senior}`);
  await p.fill('#tf', 'อโศก'); await p.waitForTimeout(150);
  ok((await p.$$eval('#tres tbody tr', xs => xs.length)) === 1, 'the filter narrows the table');
  await p.click('#tres a'); await p.waitForURL(/index\.html\?from=N8&to=E4/); await p.waitForTimeout(500);
  ok((await state(p)).B === 'E4', 'tapping a destination opens it on the map');
  await p.goto(srv.url + 'table.html'); await p.waitForTimeout(300);
  await p.click('#oq'); await p.keyboard.type('สยาม'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  ok((await p.inputValue('#oq')).includes('CEN') && (await p.$$eval('#tres tbody tr', xs => xs.length)) > 100, 'origin picker works with the keyboard', await p.inputValue('#oq'));
  ok(errs.length === 0, 'no console errors on links and the table', errs.join(' | '));
  await ctx.close();
}

/* ---------- SRT Red, Airport Rail Link, BRT, and trips across three systems ---------- */
{
  const { ctx, p, errs } = await open({ ...phone, colorScheme: 'light' });
  const mine = { bts_stored: true, bts_single: false, mrt_card: true, mrt_token: false };
  const fare = async (a, z, who, cards) => { await p.evaluate(([w, c]) => window.__app.setPref(w, c), [who, cards]); await trip(p, a, z); await cheapest(p); return text(p, '.fare-n'); };
  const info = async () => { if (!(await p.$('#pinfo'))) return ''; await p.click('#pinfo'); await p.waitForTimeout(250); const s = await text(p, '#mbox'); await p.click('#idone2'); await p.waitForTimeout(250); return s; };
  ok(await fare('RN10', 'RN01', 'adult', mine) === '42', 'SRT Rangsit -> Krung Thep Aphiwat is 42 (fare table)', await text(p, '.fare-n'));
  ok(await fare('A8', 'A1', 'adult', mine) === '45', 'ARL Phaya Thai -> Suvarnabhumi is 45', await text(p, '.fare-n'));
  const withRabbit = await fare('BRT01', 'BRT14', 'student', mine), cash = await fare('BRT01', 'BRT14', 'student', { bts_stored: false });
  ok(withRabbit === '11' && cash === '15', 'BRT is 11 for a student with Rabbit, 15 in cash', `${withRabbit} / ${cash}`);
  ok((await text(p, '.who')).includes('เงินสด'), 'the BRT cash fare says it is paid in cash', await text(p, '.who'));
  await fare('BRT05', 'BL10', 'adult', mine); await p.click('#more'); await p.waitForTimeout(250);
  const parts = await p.$$eval('.box .fr .num', xs => xs.map(x => parseInt(x.innerText))), strip = await text(p, '.strip');
  ok(parts.length === 4 && parts[0] + parts[1] + parts[2] === parts[3] && String(parts[3]) === await text(p, '.fare-n') && /BRT.*BTS.*MRT/.test(strip),
    'BRT -> BTS -> MRT trip prices each system and adds them up', JSON.stringify(parts));
  ok((await info()).includes('BRT กับ BTS กับ MRT'), 'a three-system fare names the systems it adds, in its info card');
  ok(await fare('N24', 'YL21', 'adult', mine) === '90' && (await info()).includes('แอปคำนวณเอง'),
    'a BTS fare the site underpriced is the lines summed, and says so', await text(p, '.fare-n'));
  ok(await fare('BL21', 'PK29', 'adult', mine) === '111' && !/PP/.test(await text(p, '#sbody')),
    'Phetchaburi -> Min Buri Market takes the short way, not round by the Purple line', await text(p, '.fare-n'));
  await fare('BL21', 'PP11', 'adult', mine); if (!(await p.isVisible('.strip'))) await p.click('#more'); await p.waitForTimeout(250);
  ok((await p.$$eval('.og', g => g.map(x => x.querySelectorAll('.sn-s').length).join())) === '2' && (await text(p, '.og .sn-p')).includes('รวม 2 สาย'),
    'MRT Blue + Purple, paid as one fare, are framed together beside that fare', await p.$$eval('.og', g => g.length));
  ok(await fare('YL12', 'N8', 'adult', mine) === '65' && (await info()).includes('MRT'),
    'Yellow -> Mo Chit goes through the MRT at Lat Phrao (no BTS track joins them)', await text(p, '.fare-n'));
  ok(await fare('N8', 'E4', 'adult', mine) && !(await info()).includes('แอปคำนวณเอง'), 'a fare from the BTS site carries no computed note');
  await fare('N17', 'PK16', 'adult', mine);
  ok((await text(p, '#sbody')).includes('ทางเดินเชื่อม'), 'Wat Phra Sri Mahathat on two BTS lines is a walk, not a ride', await text(p, '#sbody'));
  ok(errs.length === 0, 'no console errors on the new lines', errs.join(' | '));
  await ctx.close();
}

/* ---------- the common fare 17-45 baht: a coupon on the trip, from 1 Jan 2027 ---------- */
{
  const ctx = await b.newContext({ ...phone, colorScheme: 'light' }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '?from=E4&to=A1&today=2026-12-31'); await p.waitForTimeout(600);
  ok((await p.$$('.coupon')).length > 0 && (await text(p, '.cp-preview')).includes('เริ่มจริง 1 ม.ค. 2570') && (await p.$$('.coupon')).length === 1 && (await text(p, '.fare-n')) === '52', 'before 1 Jan 2027 the upcoming fare is shown as a preview');
  await p.goto(srv.url + '?from=E4&to=A1&today=2027-01-10'); await p.waitForTimeout(600);
  ok((await text(p, '.coupon')).includes('ลด 7 บาท') && !(await p.$('.cp-preview')) && (await text(p, '.fare-n')) === '52', 'in 2027 the trip offers the common fare without preview label', await text(p, '.coupon'));
  await p.click('.cp-b[data-plan=trip]'); await p.waitForTimeout(300);
  ok((await text(p, '.fare-n')) === '45' && (await text(p, '.fare-old')) === '52' && (await text(p, '.coupon')).includes('คืน 7 บาท'), 'applying it: 45 baht, 52 struck through, 7 refunded', await text(p, '.coupon'));
  await p.click('#pinfo'); await p.waitForTimeout(300);
  ok((await text(p, '.iparts')).includes('−7') && (await text(p, '#mbox')).includes('เป๋าตัง'), 'the price card lists the refund and the conditions');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.goto(srv.url + '?from=E4&to=A1&today=2027-01-10'); await p.waitForTimeout(600);
  ok((await text(p, '.fare-n')) === '45', 'the choice is remembered');
  await p.goto(srv.url + '?from=RN10&to=PP01&today=2027-01-10'); await p.waitForTimeout(600);
  ok((await text(p, '.coupon.off')).includes('40 บาทตลอดวัน') && (await text(p, '.fare-n')) === '45', 'with plan 1 chosen, a Red/Purple trip points to plan 2', await text(p, '.coupon'));
  await p.click('.coupon.off .cp-b'); await p.waitForTimeout(300);
  ok((await text(p, '.fare-n')) === '40' && (await text(p, '.coupon.on')).includes('40 บาทตลอดวัน') && (await text(p, '.fare-old')) === '84', 'switching to plan 2: 40 baht for the day, 84 struck through', await text(p, '.coupon'));
  await p.click('.coupon.on .cp-b'); await p.waitForTimeout(300);
  ok((await p.$$('.coupon')).length === 2 && (await text(p, '.fare-n')) === '84', 'cancelling offers both plans again');
  await p.goto(srv.url + '?from=E4&to=A1&today=2027-01-10'); await p.waitForTimeout(600);
  ok((await text(p, '.fare-n')) === '52' && (await text(p, '.cp-b')) === 'ใช้สิทธิ', 'cancelled: back to 52');
  ok(errs.length === 0, 'no errors with the coupon', errs.join(' | '));
  await ctx.close();
}

/* ---------- the first-visit poster: shown once, closes into the menu ---------- */
{
  const ctx = await rawContext({ ...phone, colorScheme: 'light' }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url); await p.waitForSelector('.mbox.poster', { timeout: 8000 });
  await p.click('#poclose'); await p.waitForTimeout(900);
  ok(!(await p.isVisible('#modal')), 'the poster closes');
  await p.reload(); await p.waitForTimeout(3000);
  ok(!(await p.isVisible('#modal')), 'the poster is shown only once');
  ok(errs.length === 0, 'no errors with the poster', errs.join(' | '));
  await ctx.close();
}

/* ---------- the menu's about dialog: data sources and credits ---------- */
{
  const ctx = await b.newContext({ ...phone, colorScheme: 'light' }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url); await p.waitForTimeout(600);
  await p.click('#menubtn'); await p.waitForTimeout(450);
  await p.click('#aboutbtn'); await p.waitForTimeout(350);
  const t = await text(p, '#mbox');
  ok(t.includes('เกี่ยวกับแอป') && t.includes('ไม่ใช่แอปทางการ') && t.includes('thanakorn-official') && t.includes('SIL Open Font License'), 'the about dialog has the disclaimer, sources and credits');
  ok(await p.$eval('#menubtn', e => e.getAttribute('aria-expanded')) === 'false', 'opening it closes the menu');
  await p.click('#adone'); await p.waitForTimeout(300);
  ok(errs.length === 0, 'no errors in the about dialog', errs.join(' | '));
  await ctx.close();
}

/* ---------- the map picture fails to load, then loads on retry ---------- */
{
  const ctx = await b.newContext({ ...phone, colorScheme: 'light' }), p = await ctx.newPage();
  await ctx.route('**/map/light-th.webp', r => r.abort());
  await p.goto(srv.url); await p.waitForTimeout(800);
  ok(await p.isVisible('#mapretry') && (await text(p, '#mapmsg')).includes('โหลดแผนที่ไม่ได้'), 'a failed map says so and offers a retry', await text(p, '#mapmsg'));
  await ctx.unroute('**/map/light-th.webp'); await p.click('#mapretry'); await p.waitForTimeout(900);
  ok(!(await p.isVisible('#mapmsg')) && await p.$eval('#base', i => i.naturalWidth > 0), 'retry loads the map');
  await ctx.close();
}

/* ---------- keyboard: shortcut, dialogs keep and return focus ---------- */
{
  const { ctx, p, errs } = await open({ viewport: { width: 1280, height: 800 } });
  await p.keyboard.press('/'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.activeElement.id === 'sq'), '"/" opens station search');
  await p.keyboard.type('อโศก'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  ok((await state(p)).A === 'E4', 'arrow keys and Enter pick a search result');
  await p.click('#menubtn'); await p.waitForTimeout(400); await p.click('#setbtn'); await p.waitForTimeout(400); await p.focus('#prefbtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.activeElement.id === 'mbox'), 'opening a dialog moves focus into it');
  await p.focus('input[value=senior]'); await p.keyboard.press('Space'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.activeElement.value === 'senior' && document.querySelector('input[value=senior]').checked), 'changing an option keeps focus on it');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.activeElement.id === 'prefbtn'), 'closing the dialog returns focus to its button');
  await p.evaluate(() => window.__app.setPref('adult'));
  ok(errs.length === 0, 'no console errors with the keyboard', errs.join(' | '));
  await ctx.close();
}

/* ---------- how to use the common fare: plans with their lines, and the cards that work ---------- */
{
  const { ctx, p, errs } = await open({ ...phone, colorScheme: 'light' });
  await p.evaluate(() => { document.querySelector('#menubtn').click(); }); await p.waitForTimeout(450);
  await p.evaluate(() => document.querySelector('#newsbtn').click()); await p.waitForTimeout(600);
  const g = await p.evaluate(() => ({ plans: document.querySelectorAll('.pp-plan').length, counts: [...document.querySelectorAll('.pp-cnt b')].map(x => x.textContent), dots: [...document.querySelectorAll('.pp-plan')].map(x => x.querySelectorAll('.pl:not(.off)').length), ok: document.querySelectorAll('.pc:not(.no)').length, no: document.querySelectorAll('.pc.no').length, steps: document.querySelectorAll('.ps li').length }));
  ok(g.plans === 2 && g.counts.join() === '8,2' && g.dots.join() === '8,2', 'each plan shows how many lines it covers, with a coloured dot per line', JSON.stringify(g));
  ok(g.ok === 6 && g.no === 1 && g.steps === 4, 'the cards that work and the one that does not are pictured; four steps', JSON.stringify(g));
  const look = () => p.evaluate(() => ({ day: document.querySelector('.pp-sel b').textContent, mm: getComputedStyle(document.querySelector('.promo-card-art.mangmoom')).backgroundImage, rb: getComputedStyle(document.querySelector('.promo-card-art.rabbit')).backgroundImage, bank: document.querySelector('.pg + .pcg + .pg + .pcg .pc > small').textContent }));
  const before = await look(); await p.evaluate(() => document.querySelector('[data-who=student]').click()); await p.waitForTimeout(250); const after = await look();
  ok(before.day === '40' && after.day === '30' && before.mm !== after.mm && before.rb !== after.rb && after.bank.includes('นักเรียน'), 'choosing a passenger type changes the card colours and the prices', JSON.stringify([before.day, after.day, after.bank]));
  ok(errs.length === 0, 'no console errors in the common fare guide', errs.join(' | '));
  await ctx.close();
}


/* ---------- language: Thai / English ---------- */
{
  const { ctx, p, errs } = await open({ ...phone, colorScheme: 'light', locale: 'en-US' });
  await p.evaluate(() => localStorage.removeItem('nextstation-lang')); await p.reload(); await p.waitForSelector('#splash', { state: 'detached' });
  ok((await p.evaluate(() => LANG.get())) === 'en' && (await p.$eval('#base', e => e.getAttribute('src'))) === 'map/light-en.webp', 'an English phone starts in English, with the English map');
  ok((await p.$eval('#bar', e => e.textContent)).includes('Tap a station on the map'), 'the page text is English');
  await p.evaluate(() => { document.querySelector('#menubtn').click(); document.querySelector('#setbtn').click(); }); await p.waitForTimeout(500);
  ok((await p.getAttribute('#langbtn', 'data-label')) === 'Language · English', 'the language button shows the current language');
  await p.evaluate(() => document.querySelector('#langbtn').click()); await p.waitForTimeout(700);
  ok((await p.evaluate(() => LANG.get())) === 'th' && (await p.$eval('#base', e => e.getAttribute('src'))) === 'map/light-th.webp' && (await p.$eval('#bar', e => e.textContent)).includes('แตะสถานีบนแผนที่'), 'switching gives Thai text and the Thai map');
  ok((await p.evaluate(() => localStorage.getItem('nextstation-lang'))) === 'th', 'the choice is remembered');
  await p.goto(p.url().split('?')[0] + '?from=CEN&to=BL34'); await p.waitForSelector('#splash', { state: 'detached' }); await p.waitForTimeout(1200);
  ok((await p.$eval('#bar', e => e.textContent)).includes('สยาม'), 'Thai station names in Thai');
  await p.evaluate(() => { document.querySelector('#menubtn').click(); document.querySelector('#setbtn').click(); }); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('#langbtn').click()); await p.waitForTimeout(900);
  const bar = await p.$eval('#bar', e => e.textContent);
  ok(bar.includes('Siam') && bar.includes('Bang Wa') && !/[\u0E00-\u0E7F]/.test(bar), 'a trip bar shows English station names after the switch', bar);
  const left = await p.evaluate(() => { const o = []; const w = document.createTreeWalker(document.querySelector('#sheet'), 4); for (let n = w.nextNode(); n; n = w.nextNode()) if (/[\u0E00-\u0E7F]/.test(n.nodeValue)) o.push(n.nodeValue.trim()); return o; });
  ok(left.length === 0, 'the fare sheet has no Thai text left in English', left.join(' | '));
  const tiles = await p.evaluate(async () => { await window.__app.zoomTo(900, 900, 3); await new Promise(r => setTimeout(r, 1200)); return [...document.querySelectorAll('#tiles img')].map(i => i.getAttribute('src')); });
  ok(tiles.length > 0 && tiles.every(t => t.includes('light-en/')), 'zoomed tiles are the English ones', tiles.slice(0, 2).join(' '));
  ok(errs.length === 0, 'no console errors switching language', errs.join(' | '));
  await ctx.close();
}

/* ---------- desktop: mouse panning never drags the map image ---------- */
{
  const { ctx, p, errs } = await open({ viewport: { width: 1280, height: 800 } });
  await p.evaluate(() => { window.__drag = 0; addEventListener('dragstart', () => window.__drag++, true); });
  const pan = async (label, x, y) => {
    const a = await state(p);
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 160, y + 90, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(150);
    const z = await state(p), d = await p.evaluate(() => window.__drag);
    ok(d === 0 && Math.abs(z.tx - a.tx - 160) < 4 && Math.abs(z.ty - a.ty - 90) < 4, label, `moved ${Math.round(z.tx - a.tx)},${Math.round(z.ty - a.ty)} dragstart ${d}`);
  };
  await pan('mouse drag pans the map', 700, 300);
  await p.mouse.dblclick(800, 420); await p.waitForTimeout(400);
  await pan('drag after a double-click zoom still pans', 760, 380);
  await p.keyboard.press('Control+A');
  await pan('drag after select-all still pans', 700, 330);
  ok(errs.length === 0, 'no console errors on desktop', errs.join(' | '));
  await ctx.close();
}

await b.close(); await srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
