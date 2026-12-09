import { chromium, devices } from 'playwright';
const b = await chromium.launch(); const ctx = await b.newContext({...devices['Pixel 7']}); const p = await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
await p.goto('file:///C:/Users/Espresso/Desktop/SkyTrain/app/index.html'); await p.waitForTimeout(800);
async function trip(a,z,shot){
  await p.evaluate(([a,z])=>{window.__app.clear&&window.__app.clear();},[a,z]);
  await p.evaluate(([a,z])=>{sessionStorage.clear();},[a,z]);
  await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(id=>window.__app.pick(id),a); await p.evaluate(id=>window.__app.pick(id),z); await p.waitForTimeout(500);
  await p.waitForTimeout(300);
  console.log(a,'>',z,'|',(await p.innerText('#sbody')).replace(/\n+/g,' | ').slice(0,420));
  await p.screenshot({path:shot});
}
await trip('PK30','S12','r1.png');
await trip('N8','BL26','r2.png');
await trip('YL01','E15','r3.png');
console.log('errors',errs);
await b.close();
