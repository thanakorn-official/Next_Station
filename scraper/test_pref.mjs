import { chromium, devices } from 'playwright';
const b = await chromium.launch(); const ctx = await b.newContext({...devices['Pixel 7']}); const p = await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
await p.goto('file:///C:/Users/Espresso/Desktop/SkyTrain/app/index.html'); await p.waitForTimeout(700);
const txt=async()=> (await p.innerText('#sbody')).replace(/\n+/g,' | ');
await p.evaluate(()=>window.__app.pick('N8')); await p.evaluate(()=>window.__app.pick('BL26')); await p.waitForTimeout(300);
console.log('adult/default:',(await txt()).slice(0,200));
for (const w of ['student','senior','child']){ await p.evaluate(w=>window.__app.setPref(w),w); console.log(w+':',(await txt()).slice(0,200)); }
await p.evaluate(()=>window.__app.setPref('adult',{mrt_card:false,mrt_token:true})); console.log('MRT token only:',(await txt()).slice(0,160));
await p.evaluate(()=>window.__app.setPref('adult',{mrt_card:false,mrt_token:false})); console.log('no MRT card:',(await txt()).slice(0,200));
await p.evaluate(()=>window.__app.setPref('adult',{mrt_card:true,mrt_token:false}));
// transfer-heavy trip with fare: Mo Chit -> Si Lom through cross; and BTS within: N24->S12 (green+silom)
await p.evaluate(()=>{window.__app.pick('N24');window.__app.pick('S12');}); await p.waitForTimeout(300);
await p.click('#more'); await p.waitForTimeout(300);
console.log('N24>S12 expanded:',(await txt()).slice(0,700));
await p.screenshot({path:'p1.png'});
await p.click('#prefl'); await p.waitForTimeout(300); await p.screenshot({path:'p2.png'});
console.log('errors',errs);
await b.close();
