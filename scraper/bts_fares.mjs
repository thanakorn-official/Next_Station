// BTS fares from https://www.bts.co.th/routemap.html, driven in a real browser (Playwright).
// usage: node scraper/bts_fares.mjs [limit] [delayMs]   (env ALL=1: every pair, WORKERS=n: parallel pages)
//        -> appends to data/bts_fares.jsonl; resumable, pairs already saved (either way round) are skipped
import { chromium } from 'playwright';
import fs from 'fs';
const limit = +process.argv[2] || Infinity, delay = +process.argv[3] || 800;   // limit 0 or none: every pair still missing
const DATA = new URL('../data/', import.meta.url);
const lines = JSON.parse(fs.readFileSync(new URL('bts_stations.json', DATA),'utf8'));
const lineOf = {}; const all=[];
for (const l of lines) for (const s of l.stations) if(!lineOf[s.key]){lineOf[s.key]=l.id; all.push(s.key);}
const F=new URL('bts_fares.jsonl', DATA);
const done = new Set(fs.existsSync(F)? fs.readFileSync(F,'utf8').split('\n').filter(Boolean).map(x=>{const j=JSON.parse(x);return j.from+'>'+j.to}):[]);
const seenP=new Set(); const todo=[];
if(process.env.ALL){ for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const k=all[i]+'>'+all[j]; if(!done.has(k)&&!done.has(all[j]+'>'+all[i])) todo.push([all[i],all[j]]);} }
for(const l of (process.env.ALL?[]:lines)){ const ks=l.stations.map(x=>x.key); for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){
  const k=ks[i]+'>'+ks[j]; if(seenP.has(k)||done.has(k)||done.has(ks[j]+'>'+ks[i]))continue; seenP.add(k); todo.push([ks[i],ks[j]]);}}
if(todo.length>limit) todo.length=limit;
// a pair that fails is retried the other way round (fares are the same both ways). Some pairs fail on the site
// even reversed, e.g. G1 or YL23 with Sukhumvit line stations; 149 pairs were still missing on 10 Dec 2026
console.log('within-line pairs todo',todo.length);
const b = await chromium.launch();
async function pick(p,type,key){
  const lid=lineOf[key];
  await p.click(`#searchst-${type}`); await p.waitForTimeout(250);
  const st=p.locator(`ul[data-type="${type}"] ul.station-lists[data-id="${lid}"] li[data-stkey="${key}"]`);
  if(!(await st.count())||!(await st.isVisible())){await p.click(`ul[data-type="${type}"] li.line[data-line-id="${lid}"]`);await p.waitForTimeout(250);}
  await st.click(); await p.waitForTimeout(150);
}
async function one(p,a,z){
  await p.goto('https://www.bts.co.th/routemap.html',{waitUntil:'networkidle'});
  await pick(p,'origin',a); await pick(p,'destination',z);
  await p.click('#btn-submitjourney');
  await p.getByText('ดูอัตราค่าโดยสาร').first().waitFor({timeout:15000});
  await p.getByText('ดูอัตราค่าโดยสาร').first().click();
  const m=p.locator('[class*=fare],[id*=fare],.modal.show,[class*=price]').first();
  await m.waitFor({timeout:10000});
  const txt=(await m.innerText()).split('\n').map(s=>s.trim()).filter(Boolean);
  const fares=[]; for(let i=0;i<txt.length;i++){const mm=txt[i].match(/^(\d+)\s*บาท$/); if(mm) fares.push({en:txt[i-1],th:txt[i-2],baht:+mm[1]});}
  const info=(await p.evaluate(()=>document.body.innerText)).match(/เปลี่ยนสาย\s*\n?\s*(\d+) ครั้ง[\s\S]*?(\d+) สถานี[\s\S]*?~\s*(\d+) นาที/);
  return {from:a,to:z,fares,transfers:info?+info[1]:null,stops:info?+info[2]:null,mins:info?+info[3]:null};
}
let n=0; const t0=Date.now(); const W=+process.env.WORKERS||3;
async function worker(){
  const p=await b.newPage({viewport:{width:1300,height:900}});
  while(todo.length){
    const [a,z]=todo.shift();
    try{ const r=await one(p,a,z); if(!r.fares.length)throw new Error('no fares'); fs.appendFileSync(F,JSON.stringify(r)+'\n'); n++; if(n%50==0)console.log(n,'left',todo.length,((Date.now()-t0)/1000).toFixed(0)+'s'); }
    catch(e){ console.log('FAIL',a,z,e.message.split('\n')[0]); todo.push([z,a]); if(++fails>200)return; }
    await new Promise(r=>setTimeout(r,delay));
  }
}
let fails=0;
await Promise.all(Array.from({length:W},worker));
console.log('done',n,'in',((Date.now()-t0)/1000).toFixed(0),'s');
await b.close();
// remember the day the BTS prices were collected (tools/build_data.py puts it in the app)
if(n){const S=new URL('scraped.json',DATA), d=new Date(), meta=fs.existsSync(S)?JSON.parse(fs.readFileSync(S,'utf8')):{};
  meta.bts=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  fs.writeFileSync(S,JSON.stringify(meta)+'\n');}
