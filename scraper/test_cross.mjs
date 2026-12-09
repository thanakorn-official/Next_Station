import { chromium, devices } from 'playwright';
const b = await chromium.launch(); const ctx = await b.newContext({...devices['Pixel 7']}); const p = await ctx.newPage();
await p.goto('file:///C:/Users/Espresso/Desktop/SkyTrain/app/index.html'); await p.waitForTimeout(700);
await p.evaluate(()=>window.__app.setPref('student',{bts_stored:true,mrt_card:true}));
await p.evaluate(()=>{window.__app.pick('N17');window.__app.pick('BL26');}); await p.waitForTimeout(300);
await p.click('#more'); await p.waitForTimeout(300);
console.log((await p.innerText('#sbody')).replace(/\n+/g,' | ').slice(0,900));
await p.screenshot({path:'c1.png'});
await b.close();
