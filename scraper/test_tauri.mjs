// End-to-end: launch the real Tauri app, attach to its WebView2 over CDP, check the page talks to Rust.
import { chromium } from 'playwright'; import { spawn } from 'child_process';
const exe='C:/Users/Espresso/Desktop/SkyTrain/tauri/target/debug/next-station.exe';
const app=spawn(exe,[],{env:{...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port=9333'}});
try{
  let b; for(let i=0;i<40&&!b;i++){ try{ b=await chromium.connectOverCDP('http://127.0.0.1:9333'); }catch{ await new Promise(r=>setTimeout(r,500)); } }
  const p=b.contexts()[0].pages()[0]; await p.waitForFunction(()=>window.__app,null,{timeout:15000});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  console.log('url',p.url(),'| IS_TAURI',await p.evaluate(()=>IS_TAURI));
  console.log('rust plan N8>BL26:',JSON.stringify(await p.evaluate(()=>window.__TAURI__.core.invoke('plan',{a:'N8',b:'BL26',pref:{who:'student',cards:{bts_stored:true,mrt_card:true}}}).then(r=>({kind:r.fare.kind,adult:r.fare.total.adult,price:r.price.total,legs:r.route.legs.length})))));
  await p.evaluate(()=>{sessionStorage.clear();window.__app.setPref('adult',{bts_stored:true,bts_single:false,mrt_card:true,mrt_token:false});});
  await p.evaluate(()=>{window.__app.pick('N8');window.__app.pick('BL26');}); await p.waitForTimeout(800);
  console.log('sheet adult:',(await p.innerText('#sbody')).replace(/\n+/g,' | ').slice(0,120));
  await p.evaluate(()=>window.__app.setPref('senior')); await p.waitForTimeout(500);
  console.log('sheet senior:',(await p.innerText('#sbody')).replace(/\n+/g,' | ').slice(0,120));
  await p.evaluate(()=>{window.__app.setPref('adult');window.__app.pick('N24');window.__app.pick('S12');}); await p.waitForTimeout(800);
  console.log('route svg elements:',await p.locator('#rsvg *').count(),'| sheet:',(await p.innerText('#sbody')).replace(/\n+/g,' | ').slice(0,120));
  await p.screenshot({path:'tauri1.png'});
  console.log('errors',errs);
  await b.close();
} finally { app.kill(); }
