// Shared by the map (index.html) and the fare table (table.html): icons, line colours tuned per theme,
// the light/dark switch, station-code badges and data dates.
(function(){
const $=s=>document.querySelector(s);
const svg=(p,c='')=>`<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ICON={
  search:svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  close:svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  swap:svg('<path d="M8 20V4M4.5 7.5 8 4l3.5 3.5M16 4v16m-3.5-3.5L16 20l3.5-3.5"/>'),
  plus:svg('<path d="M12 5v14M5 12h14"/>'),
  minus:svg('<path d="M5 12h14"/>'),
  moon:svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  sun:svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
  card:svg('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 14.5h4"/>'),
  down:svg('<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>'),
  install:svg('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7.5v7M8.8 11.5l3.2 3 3.2-3M10.5 18.5h3"/>'),
  info:svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>'),
  warn:svg('<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.4v.1"/>'),
  check:svg('<path d="M5 12.5 10 17.5 19 7"/>'),
  sliders:svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  globe:svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>'),
  speaker:svg('<path d="M3.5 10v4a1 1 0 0 0 1 1H7l9.5 4.5v-15L7 9H4.5a1 1 0 0 0-1 1z"/><path d="M7.5 15.2 8.7 20h2.6l-.9-4"/><path d="M19.5 9.5v5"/>'),
  deal:svg('<path d="M3 9V6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5V9a3 3 0 0 0 0 6v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5V15a3 3 0 0 0 0-6z"/><path d="M9.5 15l5-6"/><circle cx="9.5" cy="9.5" r=".8"/><circle cx="14.5" cy="14.5" r=".8"/>'),
  idcard:svg('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.6-1.6 1.7-2.3 3-2.3s2.4.7 3 2.3M14 10h4.5M14 13.5h3"/>'),
  refund:svg('<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/><path d="M12 8v4.5l2.5 1.5"/>'),
  clock:svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  stops:svg('<path d="M7.2 12h2.6M14.2 12h2.6"/><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>'),
  change:svg('<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>'),
  chev:svg('<path d="m6 9 6 6 6-6"/>','chev'),
  back:svg('<path d="m15 5-7 7 7 7"/>'),
  fit:svg('<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>'),
  arrow:svg('<path d="M5 12h14m-5-5 5 5-5 5"/>'),
  table:svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>'),
  clock:svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
  train:svg('<rect x="5" y="3.5" width="14" height="14" rx="3.5"/><path d="M5 11h14M8.5 21l2-3.5M15.5 21l-2-3.5"/><circle cx="8.8" cy="14.3" r=".6"/><circle cx="15.2" cy="14.3" r=".6"/>'),
  pinpt:svg('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
  coins:svg('<ellipse cx="9.5" cy="7" rx="5.5" ry="2.5"/><path d="M4 7v4c0 1.4 2.5 2.5 5.5 2.5S15 12.4 15 11V7"/><path d="M4 11v4c0 1.4 2.5 2.5 5.5 2.5M9 15.5h0"/><ellipse cx="15" cy="15" rx="5" ry="2.3"/><path d="M10 15v3c0 1.3 2.2 2.3 5 2.3s5-1 5-2.3v-3"/>'),
  person:svg('<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>'),
  child:svg('<circle cx="12" cy="8" r="3"/><path d="M9.5 20.5v-4L7 13.5c3-2 7-2 10 0l-2.5 3v4"/>'),
  history:svg('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.4"/><path d="M3.5 4v4.4h4.4M12 7.5V12l3 2"/>'),
  grad:svg('<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.2c1.5 1.4 3.4 2.1 5.5 2.1s4-.7 5.5-2.1v-4.2M21.5 9.5v5"/>'),
  senior:svg('<circle cx="11" cy="4.5" r="2"/><path d="M11 8.5 8.5 13l2.5 2v6M11 8.5l3 3.5 2.5-.5M11 15l-3 6"/><path d="M17.5 12v9"/>'),
  ext:svg('<path d="M14 4.5h5.5V10M19.5 4.5 11 13M17 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 4 18.5v-10A1.5 1.5 0 0 1 5.5 7H10"/>'),
  right:svg('<path d="m9 5 7 7-7 7"/>'),
  map:svg('<path d="m9 4.5-5.5 2v13l5.5-2 6 2 5.5-2v-13l-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>'),
};

/* ---------- line colours, tuned per theme (OKLab lightness) ---------- */
const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const lin=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4), gam=c=>c<=.0031308?12.92*c:1.055*Math.pow(c,1/2.4)-.055;
function toLab(h){const[r,g,b]=hx(h).map(lin);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];}
function fromLab(L,a,b){const l=Math.pow(L+.3963377774*a+.2158037573*b,3),m=Math.pow(L-.1055613458*a-.0638541728*b,3),s=Math.pow(L-.0894841775*a-1.291485548*b,3);
  return[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];}
function shade(h,f){const[L,a,b]=toLab(h),L2=f(L);let k=1,c;   // change lightness, shed chroma until it fits sRGB
  do{c=fromLab(L2,a*k,b*k);k-=.05;}while(k>0&&c.some(v=>v<-1e-4||v>1+1e-4));
  return'#'+c.map(v=>Math.round(gam(Math.min(1,Math.max(0,v)))*255).toString(16).padStart(2,'0')).join('');}
const lum=h=>{const[r,g,b]=hx(h).map(lin);return .2126*r+.7152*g+.0722*b;};
const contrast=(x,y)=>{const a=lum(x),b=lum(y);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
const INK='#15213b';
// ring: the line colour on the map; code: text that reads on the page; on: text that reads on the line colour
function linePalette(LN,dark){const P={};
  for(const k in LN){const c=LN[k][2], ring=dark?shade(c,L=>Math.max(L,.66)):c;
    P[k]={ring,code:dark?shade(c,L=>Math.max(L,.85)):shade(c,L=>Math.min(L,.47)),on:contrast(ring,'#ffffff')>=contrast(ring,INK)?'#ffffff':INK};}
  return P;}

/* ---------- theme: follow the phone, or the user's choice (also set before first paint by each page's <head>) ---------- */
const mq=window.matchMedia?matchMedia('(prefers-color-scheme: dark)'):{matches:false};
let mode='auto'; try{mode=localStorage.getItem('theme')||'auto';}catch(e){}
const subs=[], waits=[];
const reduceMotion=()=>!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
const theme={
  get mode(){return mode;},
  dark:()=>document.documentElement.dataset.theme==='dark',
  apply(){
    const d=mode==='dark'||(mode==='auto'&&mq.matches);
    document.documentElement.dataset.theme=d?'dark':'light';
    const m=$('meta[name=theme-color]'); if(m)m.content=d?'#10182b':'#ffffff';
    subs.forEach(f=>f(d));
  },
  // the user's choice cross-fades: the old look stays on screen until the new map picture is decoded
  set(t){mode=t;try{localStorage.setItem('theme',t);}catch(e){}
    if(!document.startViewTransition||reduceMotion()){theme.apply();return;}
    document.startViewTransition(()=>{theme.apply();return Promise.race([Promise.all(waits.map(f=>f())),new Promise(r=>setTimeout(r,700))]);});},
  on(f){subs.push(f);},
  wait(f){waits.push(f);},   // f() -> a promise the cross-fade waits for (at most 0.7 s)
  /* From Uiverse.io by andrew-demchenk0 - https://uiverse.io/andrew-demchenk0/nasty-frog-73
     MIT License, Copyright (c) andrew-demchenk0 (A)
     A round switch: ticked is dark mode, and the icon shows the mode you would switch to. */
  button(el){
    el.innerHTML=`<input class="theme-toggle-input" type="checkbox" role="switch" aria-label="โหมดมืด">`+
      `<svg width="24" viewBox="0 0 24 24" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" stroke="currentColor" height="24" fill="none" class="theme-toggle-icon theme-toggle-sun" aria-hidden="true"><circle r="5" cy="12" cx="12"></circle><line y2="3" y1="1" x2="12" x1="12"></line><line y2="23" y1="21" x2="12" x1="12"></line><line y2="5.64" y1="4.22" x2="5.64" x1="4.22"></line><line y2="19.78" y1="18.36" x2="19.78" x1="18.36"></line><line y2="12" y1="12" x2="3" x1="1"></line><line y2="12" y1="12" x2="23" x1="21"></line><line y2="18.36" y1="19.78" x2="5.64" x1="4.22"></line><line y2="4.22" y1="5.64" x2="19.78" x1="18.36"></line></svg>`+
      `<svg viewBox="0 0 24 24" class="theme-toggle-icon theme-toggle-moon" aria-hidden="true"><path d="m12.3 4.9c.4-.2.6-.7.5-1.1s-.6-.8-1.1-.8c-4.9.1-8.7 4.1-8.7 9 0 5 4 9 9 9 3.8 0 7.1-2.4 8.4-5.9.2-.4 0-.9-.4-1.2s-.9-.2-1.2.1c-1 .9-2.3 1.4-3.7 1.4-3.1 0-5.7-2.5-5.7-5.7 0-1.9 1.1-3.8 2.9-4.8zm2.8 12.5c.5 0 1 0 1.4-.1-1.2 1.1-2.8 1.7-4.5 1.7-3.9 0-7-3.1-7-7 0-2.5 1.4-4.8 3.5-6-.7 1.1-1 2.4-1 3.8-.1 4.2 3.4 7.6 7.6 7.6z"></path></svg>`;
    const input=el.querySelector('input'), paint=d=>{input.checked=d;};
    theme.on(paint); paint(theme.dark());
    input.addEventListener('change',()=>theme.set(input.checked?'dark':'light'));},
};
const onScheme=()=>{if(mode==='auto')theme.apply();};
if(mq.addEventListener)mq.addEventListener('change',onScheme); else if(mq.addListener)mq.addListener(onScheme);

/* ---------- small shared bits ---------- */
// station code badge, styled like the station markers on the map (BRT stations have no codes on the map: "BRT")
const codeBadge=(id,st,pal)=>{const p=pal[st.lines[0]];return`<span class="code" style="--r:${p.ring};--t:${p.code}">${st.op==='BRT'?'BRT':id}</span>`;};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=x=>(x||'').toLowerCase().replace(/\s+/g,'');
// "2026-12-10" -> "10 ธ.ค. 2569"
// by hand: the first toLocaleDateString('th-TH') loads the Thai locale data, which stalled opening the trip details
const TH_MONTHS=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const thaiDate=iso=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');return m&&TH_MONTHS[m[2]-1]?`${+m[3]} ${TH_MONTHS[m[2]-1]} ${+m[1]+543}`:iso;};
// where the prices come from, and when they were collected
function sourceNote(D){const u=D.updated||{};
  if(u.bts&&u.bts===u.mrt)return`ราคาจากหน้าคำนวณค่าโดยสารของ BTS และ BEM เก็บเมื่อ ${thaiDate(u.bts)}`;
  if(u.bts&&u.mrt)return`ราคาจากหน้าคำนวณค่าโดยสารของ BTS (เก็บเมื่อ ${thaiDate(u.bts)}) และ BEM (เก็บเมื่อ ${thaiDate(u.mrt)})`;
  return'ราคาจากหน้าคำนวณค่าโดยสารของ BTS และ BEM';}
// the systems whose prices are typed in from a table or a rule (data/srt_fares.json, arl_fares.json, brt_fares.json)
const srtArlNote='ราคาสายสีแดงและแอร์พอร์ต เรล ลิงก์มาจากตารางค่าโดยสาร ซึ่งมีแต่ราคาปกติ แอปจึงใช้ราคานี้กับผู้โดยสารทุกประเภท';
const brtNote='BRT ราคา 15 บาทตลอดสาย นักเรียน นักศึกษา และผู้สูงอายุที่ใช้บัตร Rabbit จ่าย 11 บาท';
const otherNote=srtArlNote+' '+brtNote;

// Updates for the installed app (and the site): on every launch ask the server whether sw.js has changed. If a newer
// build exists, cover the page with "updating", let the new offline cache install (it takes over at once), and reload,
// so the app is never used on an old version while a new one is out. Offline or slow: carry on after 4 s.
// A build found later on reloads the next time the page is hidden, so it never jumps under you.
// how far the worker got storing the app (0-100), as a window event 'sw-progress'; 100 once it is all stored
let swPct=null;
if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('message',e=>{const m=e.data||{};
    if(m.type==='sw-progress')swPct=Math.min(100,Math.floor(m.done*100/Math.max(1,m.total)));
    else if(m.type==='sw-ready')swPct=100; else return;
    dispatchEvent(new CustomEvent('sw-progress',{detail:swPct}));});
  navigator.serviceWorker.getRegistration().then(r=>{const w=r&&(r.installing||r.waiting);if(w)w.postMessage('sw-progress?');}).catch(()=>{});
}
function swReload(reg){
  if(reg&&reg.installing)reg.installing.postMessage('sw-progress?');
  if(!('serviceWorker' in navigator)||!navigator.serviceWorker.controller)return;   // the first install needs no reload
  let shield=null, reloading=false;
  const reload=()=>{if(reloading)return;reloading=true;location.reload();};
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(shield||performance.now()<15000){reload();return;}
    document.addEventListener('visibilitychange',()=>{if(document.hidden)reload();},{once:true});
  });
  const show=()=>{if(shield)return;shield=document.createElement('div');shield.id='upd';shield.setAttribute('role','alert');
    shield.innerHTML='<img src="img/icon-192.png" alt=""><b>กำลังอัปเดตแอป</b><span>มีเวอร์ชันใหม่ รอสักครู่ แอปจะเปิดใหม่เอง</span><i class="upd-bar"><i></i></i><span class="upd-pct"></span>';
    document.body.appendChild(shield);};
  // the bar shows how far the new build has downloaded; while it keeps coming, the page keeps waiting for it
  let giveUp=0; const wait=()=>{clearTimeout(giveUp);giveUp=setTimeout(()=>hide(),20000);};
  addEventListener('sw-progress',e=>{if(!shield)return;shield.classList.add('known');shield.style.setProperty('--pct',e.detail+'%');
    shield.querySelector('.upd-pct').textContent=e.detail+'%';wait();});
  const hide=()=>{if(shield){shield.remove();shield=null;}};
  Promise.resolve(reg||navigator.serviceWorker.getRegistration()).then(r=>{
    if(!r)return;
    const waitFor=w=>{show();   // a newer build is installing: hold the page until it takes over (or give up after 20 s)
      w.addEventListener('statechange',()=>{if(w.state==='redundant')hide();});
      w.postMessage('sw-progress?'); wait();};
    if(r.installing||r.waiting){waitFor(r.installing||r.waiting);return;}
    r.addEventListener('updatefound',()=>{if(r.installing&&performance.now()<15000)waitFor(r.installing);});
    Promise.race([r.update(),new Promise(ok=>setTimeout(ok,4000))]).catch(()=>{});
  });
}
window.UI={swReload,$,svg,ICON,reduceMotion,shade,contrast,linePalette,INK,theme,codeBadge,esc,norm,thaiDate,sourceNote,srtArlNote,brtNote,otherNote};
})();
