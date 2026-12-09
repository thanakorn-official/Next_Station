import { chromium, devices } from 'playwright';
const b = await chromium.launch(); const ctx = await b.newContext({...devices['Pixel 7']}); const p = await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
await p.goto('file:///C:/Users/Espresso/Desktop/SkyTrain/app/index.html'); await p.waitForTimeout(1000);
await p.screenshot({path:'m1.png'});
const st=()=>p.evaluate(()=>{const s=window.__app.state();return {A:s.A&&s.A.id,B:s.B&&s.B.id,s:+s.s.toFixed(2)}});
// 1) search -> A, search -> B
await p.click('#srch'); await p.fill('#sq','หมอชิต'); await p.click('#sl .it'); await p.waitForTimeout(400);
console.log('A set:',await st());
await p.screenshot({path:'m2.png'});
// 2) tap a station on the map (Asok E4) at real screen position
await p.evaluate(()=>{});
const pos=await p.evaluate(()=>{const a=window.__app.state();const c=window.COORDS['N4'];return {x:a.tx+c[0]*1932*a.s,y:a.ty+c[1]*1932*a.s}});
console.log('N4 on screen at',pos);
await p.mouse.click(pos.x,pos.y); await p.waitForTimeout(600);
console.log('after tap:',await st());
console.log('sheet:',(await p.innerText('#sbody')).replace(/\n+/g,' | '));
await p.screenshot({path:'m3.png'});
await p.click('#more'); await p.waitForTimeout(300); await p.screenshot({path:'m4.png'});
console.log('expanded:',(await p.innerText('#sbody')).replace(/\n+/g,' | ').slice(0,300));
// 3) coincident stations: Tao Poon -> chooser popup
await p.click('[data-clr=A]'); await p.click('[data-clr=B]');
await p.evaluate(()=>{});
await p.click('#srch'); await p.fill('#sq','BL10'); await p.click('#sl .it'); await p.waitForTimeout(500);
const tp=await p.evaluate(()=>{const a=window.__app.state();const c=window.COORDS['PP16'];return {x:a.tx+c[0]*1932*a.s,y:a.ty+c[1]*1932*a.s,s:a.s}});
await p.click('[data-clr=A]'); await p.waitForTimeout(100);
await p.evaluate(()=>{});
await p.click('#srch'); await p.fill('#sq','เตาปูน'); console.log('search results for เตาปูน:',await p.locator('#sl .it').count());
await p.click('#sx');
console.log('errors',errs);
await b.close();
