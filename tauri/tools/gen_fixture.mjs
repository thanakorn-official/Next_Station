// Runs the JS reference (app/js/core.js) on every ordered station pair and writes a compact
// expected-results file that the Rust tests (fare-core/tests/parity.rs) must reproduce exactly.
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module'; import {fileURLToPath} from 'url';
const require=createRequire(import.meta.url), here=path.dirname(fileURLToPath(import.meta.url));
const D=JSON.parse(fs.readFileSync(path.join(here,'..','fare-core','data','app_data.json'),'utf8'));
const {createRouter}=require('../../app/js/route.js'); const {createCore}=require('../../app/js/core.js');
const core=createCore(D,D.coords,createRouter);
export const PREFS=[
  {who:'adult',  cards:{bts_stored:true, bts_single:false,mrt_card:true, mrt_token:false}},
  {who:'student',cards:{bts_stored:true, bts_single:true, mrt_card:true, mrt_token:true}},
  {who:'senior', cards:{bts_stored:false,bts_single:true, mrt_card:false,mrt_token:true}},
  {who:'child',  cards:{bts_stored:true, bts_single:false,mrt_card:true, mrt_token:false}},
  {who:'student',cards:{bts_stored:false,bts_single:false,mrt_card:false,mrt_token:false,emv:true}},   // a bank card only
  {who:'adult',  cards:{bts_stored:true, bts_single:false,mrt_card:true, mrt_token:false,emv:true}, today:'2027-03-01',cap:'trip'},  // the common fare, used
  {who:'student',cards:{bts_stored:true, bts_single:true, mrt_card:true, mrt_token:false},          today:'2027-03-01',cap:''},      // offered, not used
  {who:'senior', cards:{bts_stored:false,bts_single:false,mrt_card:false,mrt_token:false,emv:true}, today:'2028-01-01',cap:'day'},   // after it ended
  {who:'adult',  cards:{bts_stored:true, bts_single:false,mrt_card:true, mrt_token:false},          today:'2027-12-31',cap:'day'},   // the 40-baht day plan, used
  {who:'student',cards:{bts_stored:true, bts_single:false,mrt_card:true, mrt_token:false},          today:'2027-06-01',cap:'day'},   // students: 30 a day
];
// the other passengers, for whom a trip between systems may change at other interchanges
export const WHO=['student','senior','child','single'];
const v=x=>x===undefined?null:x;
function norm(p,a,b){
  if(!p)return null;
  const f=p.fare,t=f.total;
  const legs=p.route?p.route.legs:null;
  return {
    k:f.kind,
    t:t?[t.adult,t.student,t.senior,t.child,t.single,t.mins,t.stops,t.transfers].map(v).concat(t.est?1:0):null,
    v:f.viaIds||null,
    r:legs?legs.map(l=>l.walk?`W:${l.from}>${l.to}`:`${l.line}:${l.stops.join(',')}`).join('|'):null,
    g:legs?Math.round(legs.reduce((s,l)=>s+l.pts.reduce((q,[x,y])=>q+x+2*y,0),0)*1000)/1000:null,
    p:PREFS.map(pr=>{const q=f.kind==='missing'?null:core.priceFor(f,pr);return q?[q.total,q.parts.map(x=>`${x.op}:${x.card}:${x.price}`).join(' ')+(q.cap?` cap:${q.cap.save}:${q.cap.gate}:${q.cap.net}:${q.cap.refund}:${q.cap.used}`:'')+(q.day?` day:${q.day.save}:${q.day.gate}:${q.day.net}:${q.day.refund}:${q.day.used}`:''),q.missing.join(' ')]:null;}),
    w:WHO.map(w=>{const r=core.fare(a,b,w);return r.viaIds?r.viaIds.join(','):r.kind;}).join(' ')
  };
}
const ids=D.stations.map(s=>s.id), out={prefs:PREFS,who:WHO,cases:{}};
for(const a of ids)for(const b of ids){if(a!==b)out.cases[a+'>'+b]=norm(core.plan(a,b,PREFS[0]),a,b);}
fs.writeFileSync(path.join(here,'..','fare-core','tests','fixture.json'),JSON.stringify(out));
console.log('fixture:',Object.keys(out.cases).length,'ordered pairs');
