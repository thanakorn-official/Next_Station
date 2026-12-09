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
  check:svg('<path d="M5 12.5 10 17.5 19 7"/>'),
  clock:svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  stops:svg('<path d="M7.2 12h2.6M14.2 12h2.6"/><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>'),
  change:svg('<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>'),
  chev:svg('<path d="m6 9 6 6 6-6"/>','chev'),
  back:svg('<path d="m15 5-7 7 7 7"/>'),
  fit:svg('<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>'),
  arrow:svg('<path d="M5 12h14m-5-5 5 5-5 5"/>'),
  table:svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>'),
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
const subs=[];
const theme={
  get mode(){return mode;},
  dark:()=>document.documentElement.dataset.theme==='dark',
  apply(){
    const d=mode==='dark'||(mode==='auto'&&mq.matches);
    document.documentElement.dataset.theme=d?'dark':'light';
    const m=$('meta[name=theme-color]'); if(m)m.content=d?'#10182b':'#ffffff';
    subs.forEach(f=>f(d));
  },
  set(t){mode=t;try{localStorage.setItem('theme',t);}catch(e){} theme.apply();},
  on(f){subs.push(f);},
  // a round button that flips light/dark; its icon shows what you get
  button(el){const paint=d=>{el.innerHTML=d?ICON.sun:ICON.moon;el.setAttribute('aria-label',d?'เปลี่ยนเป็นโหมดสว่าง':'เปลี่ยนเป็นโหมดมืด');};
    theme.on(paint); el.addEventListener('click',()=>theme.set(theme.dark()?'light':'dark'));},
};
const onScheme=()=>{if(mode==='auto')theme.apply();};
if(mq.addEventListener)mq.addEventListener('change',onScheme); else if(mq.addListener)mq.addListener(onScheme);

/* ---------- small shared bits ---------- */
// station code badge, styled like the station markers on the map
const codeBadge=(id,st,pal)=>{const p=pal[st.lines[0]];return`<span class="code" style="--r:${p.ring};--t:${p.code}">${id}</span>`;};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=x=>(x||'').toLowerCase().replace(/\s+/g,'');
// "2026-12-10" -> "10 ธ.ค. 2569"
const thaiDate=iso=>{try{return new Date(iso+'T12:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'});}catch(e){return iso;}};
// where the prices come from, and when they were collected
function sourceNote(D){const u=D.updated||{};
  if(u.bts&&u.bts===u.mrt)return`ราคาจากหน้าคำนวณค่าโดยสารของ BTS และ BEM เก็บเมื่อ ${thaiDate(u.bts)}`;
  if(u.bts&&u.mrt)return`ราคาจากหน้าคำนวณค่าโดยสารของ BTS (เก็บเมื่อ ${thaiDate(u.bts)}) และ BEM (เก็บเมื่อ ${thaiDate(u.mrt)})`;
  return'ราคาจากหน้าคำนวณค่าโดยสารของ BTS และ BEM';}

window.UI={$,svg,ICON,shade,contrast,linePalette,INK,theme,codeBadge,esc,norm,thaiDate,sourceNote};
})();
