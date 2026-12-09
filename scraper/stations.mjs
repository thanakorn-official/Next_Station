// BTS station lists for every line from https://www.bts.co.th/routemap.html -> data/bts_stations.json
// usage: node scraper/stations.mjs
import { chromium } from 'playwright';
import fs from 'fs';
const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1300,height:900}});
await p.goto('https://www.bts.co.th/routemap.html',{waitUntil:'networkidle'});
await p.click('#searchst-origin'); await p.waitForTimeout(500);
const lines = await p.$$eval('ul[data-type="origin"] > li.line', ls=>ls.map(l=>({id:l.dataset.lineId, name:l.innerText.replace(/\n+/g,' / ').trim()})));
const out=[];
for (const l of lines){
  await p.click(`ul[data-type="origin"] li.line[data-line-id="${l.id}"]`); await p.waitForTimeout(500);
  const sts = await p.$$eval(`ul[data-type="origin"] ul.station-lists[data-id="${l.id}"] li`, xs=>xs.map(x=>({key:x.dataset.stkey,name:x.querySelector('.st-name').innerText.trim()})));
  out.push({...l, stations:sts});
  await p.click(`ul[data-type="origin"] li.line[data-line-id="${l.id}"]`); await p.waitForTimeout(300);
}
fs.writeFileSync(new URL('../data/bts_stations.json', import.meta.url), JSON.stringify(out,null,1));
for (const l of out) console.log(l.id,l.name,l.stations.length,l.stations.map(s=>s.key).join(' '));
await b.close();
