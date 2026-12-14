// Checks the app's prices against the operators' own fare tables (data/*.jsonl, scraped from bts.co.th and
// metro.bemplc.co.th). Exit code 1 if anything differs. No browser needed.
// usage: node tests/fares.mjs
import fs from 'node:fs';
import vm from 'node:vm';

const R = new URL('..', import.meta.url);
const ctx = { window: {} }; vm.createContext(ctx);
for (const f of ['data', 'coords', 'route', 'core']) vm.runInContext(fs.readFileSync(new URL(`app/js/${f}.js`, R), 'utf8'), ctx);
const W = ctx.window, core = W.createCore(W.DATA, W.COORDS);
const rows = f => fs.readFileSync(new URL(`data/${f}`, R), 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l));

let fails = 0, checks = 0; const bad = [];
const ok = (cond, what) => { checks++; if (!cond) { fails++; if (bad.length < 40) bad.push(what); } };
const price = (a, b, who, cards) => core.plan(a, b, { who, cards }).price;
const CARD = { bts_stored: true, bts_single: false, mrt_card: true, mrt_token: false };
const TOKEN = { bts_stored: false, bts_single: true, mrt_card: false, mrt_token: true };
const WHO = ['adult', 'student', 'senior'];

// MRT: every pair, both ways, every passenger, card and token, exactly as BEM gives it
for (const r of rows('mrt_fares.jsonl')) for (const [a, b] of [[r.from, r.to], [r.to, r.from]]) for (const who of WHO) {
  const c = price(a, b, who, CARD);
  ok(c.total === r.card[who], `MRT ${a}>${b} ${who} card: app ${c.total}, BEM ${r.card[who]}`);
  if (r.token[who] != null) { const t = price(a, b, who, TOKEN); ok(t.total === r.token[who], `MRT ${a}>${b} ${who} token: app ${t.total}, BEM ${r.token[who]}`); }
}

// BTS: the app takes the shortest way, which may leave BTS (then it must be shorter). A trip that stays on BTS and
// that the site prices in full costs exactly what the site says. The site's figure
// leaves out the other system's part when its planner sends the trip through the MRT, and the Yellow/Pink/Gold part
// of some long trips; there the app charges each line's own fare, which is never below the site's partial figure
// unless the app found a cheaper real route through another system.
// a trip that leaves BTS must be no longer (stops ridden, walks counted) than the BTS-only way, or, when the site's
// fare left a part out, at most a walk longer and cheaper
const ROUTER = W.createRouter(W.DATA.stations.map(s => s.id), W.COORDS, {}, Object.fromEntries(W.DATA.stations.map(s => [s.id, s.op])));
const steps = q => q.legs.reduce((n, l) => n + (l.walk ? ROUTER.WALKCOST : l.stops.length - 1), 0);
const shorter = (a, b, est) => steps(core.plan(a, b, { who: 'adult', cards: CARD }).route) <= steps(ROUTER.path(a, b, ['BTS'])) + (est ? ROUTER.WALKCOST : 0);
const B = W.DATA.bts, SITE = { single: 0, student: 1, adult: 2, senior: 3 };
let exact = 0, summed = 0;
for (const r of rows('bts_fares.jsonl')) {
  const site = r.fares.map(f => f.baht), row = B[r.from + '|' + r.to];
  if (r.from === r.to || !row || site.every(x => !x)) continue;
  const sameAsSite = [0, 1, 2, 3].every(i => row[i] === site[i]) && !row[7];
  for (const who of WHO) {
    const p = price(r.from, r.to, who, CARD);
    const onBts = p.parts.every(x => x.op === 'BTS');
    if (sameAsSite && onBts) ok(p.total === site[SITE[who]], `BTS ${r.from}>${r.to} ${who}: app ${p.total}, site ${site[SITE[who]]}`);
    else if (onBts) ok(p.total >= site[SITE[who]], `BTS ${r.from}>${r.to} ${who}: app ${p.total} below the site's ${site[SITE[who]]}`);
    else ok(shorter(r.from, r.to, !!row[7]), `BTS ${r.from}>${r.to} ${who}: leaves BTS for a way that is not shorter`);
  }
  const s = price(r.from, r.to, 'adult', TOKEN);
  if (sameAsSite && s.parts.every(x => x.op === 'BTS')) ok(s.total === site[0], `BTS ${r.from}>${r.to} single: app ${s.total}, site ${site[0]}`);
  sameAsSite ? exact++ : summed++;
}

// trips checked by hand against the operators' sites
const cases = [
  // MRT Kamphaeng Phet -> Lat Phrao (BEM table, 3 Jul 2026), then a walk to the Yellow Line: no BTS fare, no BTS card
  ['BL12', 'YL01', 'adult', CARD, 22, ['MRT']],
  ['BL12', 'YL01', 'student', CARD, 20, ['MRT']],
  // Sukhumvit + Yellow: the site adds the two lines' fares (17 + 28)
  ['E14', 'YL20', 'adult', CARD, 45, ['BTS']],
  // Khu Khot -> Lat Phrao (Yellow): BTS to Ha Yaek Lat Phrao, MRT Phahon Yothin -> Lat Phrao (the site leaves the 17 out)
  ['N24', 'YL01', 'adult', CARD, 62, ['BTS', 'MRT']],
  // Phetchaburi -> Min Buri Market: the short way (Blue, Sukhumvit, Pink), not round by Tao Poon and the Purple Line
  ['BL21', 'PK29', 'adult', CARD, 111, ['MRT', 'BTS']],
  // Chatuchak Park -> Asok: BTS the whole way at the site's fare, not a cheaper detour through the MRT
  ['N14', 'E4', 'adult', CARD, 65, ['BTS']],
];
for (const [a, b, who, cards, want, ops] of cases) {
  const p = price(a, b, who, cards), paid = p.parts.filter(x => x.price > 0).map(x => x.op);
  ok(p.total === want && paid.join() === ops.join(), `${a}>${b} ${who}: app ${p.total} via ${paid.join('+')}, want ${want} via ${ops.join('+')}`);
}

// a bank card (EMV contactless): the adult fare on MRT and on the Pink and Yellow lines; before 2027 not on Green or
// Gold, where someone with only a bank card buys a single ticket
const EMV = { emv: true };
const emv = (a, b, who) => price(a, b, who, EMV).parts.map(x => `${x.op}:${x.card}:${x.price}${x.fallback ? '*' : ''}`).join(' ');
const adult = (a, b) => price(a, b, 'adult', CARD).total;
ok(emv('BL12', 'BL15', 'student') === `MRT:emv:${adult('BL12', 'BL15')}`, `EMV on MRT is the adult fare: ${emv('BL12', 'BL15', 'student')}`);
ok(emv('PK01', 'PK10', 'senior') === `BTS:emv:${adult('PK01', 'PK10')}`, `EMV on the Pink line is the adult fare: ${emv('PK01', 'PK10', 'senior')}`);
ok(emv('YL01', 'YL10', 'adult') === `BTS:emv:${adult('YL01', 'YL10')}`, `EMV on the Yellow line: ${emv('YL01', 'YL10', 'adult')}`);
ok(/^BTS:bts_single:\d+\*$/.test(emv('N8', 'E4', 'adult')), `no EMV on the Green line yet: a single ticket (${emv('N8', 'E4', 'adult')})`);
ok(/^BTS:bts_single:\d+\*$/.test(emv('N17', 'PK10', 'adult')) || emv('N17', 'PK10', 'adult').startsWith('BTS:bts_single'), `a part from Green onto Pink is not EMV (${emv('N17', 'PK10', 'adult')})`);

// from 1 Jan 2027 a bank card works on every BTS line
const emv27 = (a, b) => core.plan(a, b, { who: 'adult', cards: EMV, today: '2027-01-01' }).price.parts.map(x => `${x.op}:${x.card}:${x.price}`).join(' ');
ok(emv27('N8', 'E4') === `BTS:emv:${adult('N8', 'E4')}`, `EMV on the Green line from 2027: ${emv27('N8', 'E4')}`);
ok(emv('N8', 'E4', 'adult').includes('bts_single'), 'still no EMV on the Green line before 2027');

// the common fare 17-45 baht (1 Jan - 31 Dec 2027): offered when it caps a trip, applied when the user asks
const capAt = (a, b, today, use, who = 'adult', cards = CARD) => core.plan(a, b, { who, cards, today, cap: use === true ? 'trip' : use || '' }).price;
const asok = capAt('E4', 'A1', '2027-01-01', false);
ok(asok.total === 52 && asok.cap && asok.cap.save === 7 && asok.cap.gate === 52 && !asok.cap.used, `Asok -> Suvarnabhumi offers the common fare: ${JSON.stringify(asok.cap)}`);
const used = capAt('E4', 'A1', '2027-12-31', true);
ok(used.total === 45 && used.cap.used && used.cap.refund === 7 && used.parts.reduce((s, x) => s + x.price, 0) === 52, `applied: 45 after a 7 baht refund (${used.total})`);
ok(capAt('E4', 'A1', '2026-12-31', true).cap == null && capAt('E4', 'A1', '2026-12-31', true).total === 52, 'not before 1 Jan 2027');
ok(capAt('E4', 'A1', '2028-01-01', true).cap == null, 'not after 31 Dec 2027');
ok(capAt('BL10', 'BL26', '2027-06-01', true).cap == null, 'a trip of 45 or less (MRT 44) is not capped');
const ids = W.DATA.stations.map(s => s.id);
let capped = 0, worse = 0, brtIn = 0;
for (const a of ids) for (const b of ids) {
  if (a === b) continue;
  const q = capAt(a, b, '2027-06-01', true); if (!q || !q.cap) continue;
  capped++;
  const normal = capAt(a, b, '2027-06-01', false);
  if (!(q.total < normal.total) || q.cap.gate <= 45) worse++;
  if (q.parts.some(x => x.op === 'BRT')) { brtIn++; const brt = q.parts.filter(x => x.op === 'BRT').reduce((s, x) => s + x.price, 0); ok(q.total === 45 + brt, `${a}->${b}: BRT is paid on top of the cap (${q.total})`); }
}
ok(capped > 1000 && worse === 0, `the common fare only when it lowers a capped trip: ${capped} trips, ${worse} not cheaper`);
ok(brtIn > 0, `trips with a BRT part keep paying BRT (${brtIn} trips)`);

// plan 2, 40 baht a day on the Red and Purple lines only: Rangsit -> Khlong Bang Phai is 84, 40 with the plan
const rp = capAt('RN10', 'PP01', '2027-03-01', 'day');
ok(rp.total === 40 && rp.day.used && !rp.cap.used && rp.day.refund === 44, `Rangsit -> Khlong Bang Phai on the day plan: ${rp.total}`);
ok(capAt('RN10', 'PP01', '2026-12-31', 'day').day == null, 'no day plan before 2027');
const rs = capAt('RN10', 'PP01', '2027-03-01', 'day', 'student');
ok(rs.total === 30 && rs.day.net === 30, `students pay at most 30 a day: ${rs.total}`);
const RP = new Set(['RN', 'RW', 'PP']);
let dayed = 0, dayBad = 0;
for (const a of ids) for (const b of ids) {
  if (a === b) continue;
  const q = capAt(a, b, '2027-06-01', 'day'); if (!q || !q.day) continue;
  dayed++;
  const legs = core.plan(a, b, { who: 'adult', cards: CARD }).fare.legs.filter(l => l.from !== l.to);
  const onRP = legs.every(l => [l.from, l.to].every(id => core.ST[id].lines.some(x => RP.has(x))) && (l.op === 'SRT' || l.op === 'MRT'));
  const gate = q.parts.reduce((s, x) => s + x.price, 0);
  if (!onRP || q.total !== Math.min(40, gate) || (q.cap && q.cap.used)) dayBad++;
}
ok(dayed > 100 && dayBad === 0, `the day plan only on the Red and Purple lines, at most 40: ${dayed} trips, ${dayBad} wrong`);

for (const m of bad) console.log('FAIL', m);
console.log(`${checks} fare checks (BTS: ${exact} pairs exact, ${summed} priced by line), ${fails} failed`);
process.exit(fails ? 1 : 0);
