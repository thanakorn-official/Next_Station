// The map app: tap two stations (or search for them), see the fare for your own cards and the way to go.
// Loaded after data.js, coords.js, tiles.js, route.js, core.js and ui.js.
const {$,ICON,linePalette,theme,codeBadge,norm,sourceNote}=UI, sn=LANG.nm;
const D=window.DATA, LN=D.lines, CO=window.COORDS, ST={}, W=1932;
D.stations.forEach(s=>ST[s.id]=s);
let PAL={};
const code=id=>codeBadge(id,ST[id],PAL);
const linePill=l=>`<span class="lp" style="background:${PAL[l].ring};color:${PAL[l].on}">${LN[l][0]}</span>`;
const opOf=l=>LN[l][3];

/* ---------- fares + route: Rust (Tauri app) or core.js (web) ---------- */
const CORE=createCore(D,CO);
const IS_TAURI=!!(window.__TAURI__&&window.__TAURI__.core);
let PLAN=null;
async function computePlan(){
  if(!(A&&B))ALTS=[];
  if(!(A&&B)){PLAN=null;return;}
  // Preview the announced 2027 policy before its start date; the fare card labels this as a preview.
  const fareDate=today()<'2027-01-01'?'2027-01-01':today();
  const pref={...PREF,cards:chosen(),today:fareDate};   // the date decides the common fare (2027) and where a bank card works
  if(!VIA.length)try{PLAN=IS_TAURI?await window.__TAURI__.core.invoke('plan',{a:A.id,b:B.id,pref}):CORE.plan(A.id,B.id,pref);}
  catch(e){console.error(e);PLAN=null;}
  // the ways to go (worked out here in the app too): the shortest is shown until another is chosen
  MULTI=null;
  if(VIA.length){
    const S=STOPS.filter(Boolean), legs=[];
    for(let i=1;i<S.length;i++){const o=CORE.options(S[i-1].id,S[i].id,pref)[0]; if(!o){legs.length=0;break;} legs.push({a:S[i-1],b:S[i],...o});}
    if(!legs.length){PLAN=null;ALTS=[];return;}
    const missing=legs.some(l=>l.price.total==null);
    // the day plan covers the whole day on the Red and Purple lines: the legs that use it share one ceiling
    const dl=legs.filter(l=>l.price.day&&l.price.day.used), dsum=dl.reduce((n,l)=>n+l.price.day.gate,0);
    const total=missing?null:legs.reduce((n,l)=>n+(dl.includes(l)?0:l.price.total),0)+(dl.length?Math.min(dsum,dayMax()):0);
    const offer={trip:legs.some(l=>l.price.cap),day:legs.some(l=>l.price.day)};
    const sum=k=>legs.reduce((n,l)=>n+((l.fare.total&&l.fare.total[k])||0),0);
    MULTI={legs,total,missing,offer,mins:sum('mins'),stops:legs.reduce((n,l)=>n+(l.fare.total&&l.fare.total.stops||l.route.legs.filter(x=>!x.walk).reduce((m,x)=>m+x.stops.length-1,0)),0)};
    PLAN={fare:{kind:'multi',total:{}},route:{legs:legs.flatMap(l=>l.route.legs)},price:{total}};
    ALTS=[]; altKey=''; return;
  }
  const key=`${A.id}>${B.id}`; if(key!==altKey){altKey=key;altSel=0;}
  ALTS=PLAN?CORE.options(A.id,B.id,pref):[];
  if(altSel>=ALTS.length)altSel=0;
  const o=ALTS[altSel]; if(o)PLAN={fare:o.fare,route:o.route,price:o.price};
}
let ALTS=[],altSel=0,altKey='';
function chooseAlt(i){if(i===altSel||!ALTS[i])return;altSel=i;lastRouteKey='';render().then(fitRoute);}
const altTag=o=>[o.short?'สั้นที่สุด':'',o.cheap?'ถูกที่สุด':''].filter(Boolean).join(' · ')||'ทางอื่น';
function renderAlts(){
  const box=$('#alts'), many=!!(A&&B)&&ALTS.length>1;
  box.hidden=!many;
  box.innerHTML=many?ALTS.map((o,i)=>`<button data-alt="${i}" aria-pressed="${i===altSel}"><i aria-hidden="true"></i><span>${altTag(o)}</span><b>${o.price.total!=null?o.price.total+' บาท':'—'}</b></button>`).join(''):'';
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>chooseAlt(+b.dataset.alt));
}

/* ---------- my cards ---------- */
const WHO=[['adult','บุคคลทั่วไป','ผู้ใหญ่',''],['student','นักเรียน / นักศึกษา','นักศึกษา','ลด 10% ตามเว็บ MRT'],['senior','ผู้สูงอายุ','ผู้สูงอายุ','ลด 50%'],['child','เด็ก','เด็ก','ราคาเด็กมีเฉพาะ MRT']];
// ways to pay: name in the fare breakdown, short name for the chip, and how it looks in the dialog
// (kind: card, ticket or coin; a row per operator, in the operator's main line colour)
const CARDS=[
  {id:'bts_stored',name:'บัตรแรบบิท',short:'บัตรแรบบิท',op:'BTS',label:'BTS และ BRT',kind:'card',title:'บัตรแรบบิท',sub:'บัตรเติมเงิน',use:['BTS','BRT'],tall:true,color:['#f7931e','#2b1500']},
  {id:'bts_single',name:'ตั๋วโดยสารเที่ยวเดียว BTS',short:'ตั๋วเที่ยวเดียว',op:'BTS',kind:'ticket',title:'ตั๋วเที่ยวเดียว',sub:'ซื้อที่สถานี'},
  {id:'mrt_card',name:'บัตร MRT EMV',short:'MRT EMV',op:'MRT',kind:'card',title:'MRT EMV',sub:'บัตรเติมเงิน'},
  {id:'emv',name:'บัตรเครดิต/เดบิต EMV Contactless',short:'เครดิต/เดบิต',op:'MRT',kind:'card',title:'บัตรเครดิต/เดบิต',sub:'แตะจ่าย',color:['#2b2f3a','#fff']},
  {id:'mrt_token',name:'เหรียญโดยสาร MRT',short:'เหรียญโดยสาร',op:'MRT',kind:'coin',title:'เหรียญ',sub:'ซื้อที่สถานี',color:['#23262e','#fff']}];
const OPLINE={BTS:'1',MRT:'BL'};
// the other ways a part of a trip is paid, which need no choice: SRT and ARL at their normal fare, BRT in cash
const OTHERPAY=[['srt_fare','ราคาปกติ','ตั๋วสายสีแดง'],['arl_fare','ราคาปกติ','ตั๋ว ARL'],['brt_cash','เงินสด','เงินสด BRT']];
// not every way to pay has a fare for every passenger: no child fare with a Rabbit card on BTS, no student token on MRT,
// and a bank card is always charged the adult fare
const supports=(id,who)=>!(id==='bts_stored'&&who==='child')&&!(id==='mrt_token'&&who==='student')&&!(id==='emv'&&who!=='adult');
const WHY={bts_stored:'BTS ไม่มีราคาเด็กสำหรับบัตรแรบบิท',mrt_token:'MRT ไม่มีราคาเหรียญสำหรับนักเรียน',emv:'บัตรเครดิต/เดบิตคิดราคาบุคคลทั่วไปเท่านั้น'};
const chosen=()=>Object.fromEntries(Object.entries(PREF.cards).map(([id,on])=>[id,on&&supports(id,PREF.who)]));   // what the fare is worked out with
const CARDNAME=Object.fromEntries([...CARDS.map(c=>[c.id,c.name]),...OTHERPAY.map(([k,n])=>[k,n])]);
const CARDSHORT=Object.fromEntries([...CARDS.map(c=>[c.id,c.short]),...OTHERPAY.map(([k,,s])=>[k,s])]);
let PREF={who:'adult',cards:{bts_stored:true,bts_single:false,mrt_card:true,mrt_token:false,emv:false},cap:''};
try{const sv=JSON.parse(localStorage.getItem('fare-pref')||'null');if(sv){PREF.who=sv.who||PREF.who;Object.assign(PREF.cards,sv.cards||{});PREF.cap=['trip','day'].includes(sv.cap)?sv.cap:sv.capUse?'trip':'';delete PREF.capUse;}}catch(e){}
// today on this device, YYYY-MM-DD (?today=2027-01-05 to try another day)
const START_QUERY=location.search;   // the app tidies the address bar after reading it
const TODAY_Q=(/[?&]today=(\d{4}-\d\d-\d\d)/.exec(location.search)||[])[1];   // read once: the address is tidied after load
function today(){if(TODAY_Q)return TODAY_Q;const d=new Date();return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
const PLANS={trip:{name:'17–45 บาท'},day:{get name(){return`${dayMax()} บาทตลอดวัน`;}}};   // the common fare's two plans
const dayMax=()=>PREF.who==='student'?30:40;   // the day plan's ceiling: students pay less
const savePref=()=>{try{localStorage.setItem('fare-pref',JSON.stringify(PREF));}catch(e){}};
const who=()=>WHO.find(w=>w[0]===PREF.who);
const cardsShort=()=>CARDS.filter(c=>chosen()[c.id]).map(c=>c.short).join(' + ')||'ยังไม่ได้เลือกบัตร';

// run when the phone has nothing else to do
const idle=window.requestIdleCallback?(f,o)=>window.requestIdleCallback(f,o):f=>setTimeout(f,400), unidle=id=>(window.cancelIdleCallback||clearTimeout)(id);
/* ---------- state ---------- */
let A=null,B=null,VIA=[],expanded=false,ready=false;
// the trip is a list of stops read from top to bottom (empty rows are stops still to choose); A is the first chosen
// stop, B the last, VIA those between. Everything else reads A, B and VIA, which sync() keeps up to date.
let STOPS=[null,null];
const MAXSTOPS=6;
function sync(){const S=STOPS.filter(Boolean);A=S[0]||null;B=S.length>1?S[S.length-1]:null;VIA=S.slice(1,-1);}
function setStops(l){STOPS=[...l];while(STOPS.length<2)STOPS.push(null);sync();}
const slotName=(i,n=STOPS.length)=>i===0?'A':i===n-1?'B':'V'+i;
const slotIdx=sl=>sl==='A'?0:sl==='B'?STOPS.length-1:+String(sl).slice(1);
const tripKey=()=>A&&B?[A,...VIA,B].map(x=>x.id).join('>'):'';
let barOpen=false;   // more than three rows fold into three: first, how many between, last
let MULTI=null;   // the legs of a trip with stops between, worked out one after another

/* ---------- map picture: loading, failed, light/dark ---------- */
const base=$('#base'), mapmsg=$('#mapmsg'); let mapTimer=0;
function mapStatus(st){
  clearTimeout(mapTimer);
  if(st==='ok'){mapmsg.hidden=true;return;}
  const show=err=>{mapmsg.classList.toggle('err',err);
    $('#mapmsgt').textContent=err?'โหลดแผนที่ไม่ได้ ตรวจสอบอินเทอร์เน็ต แล้วลองอีกครั้ง':'กำลังโหลดแผนที่…';
    $('#mapretry').hidden=!err; mapmsg.hidden=false; placeMsg();};
  if(st==='err')show(true); else mapTimer=setTimeout(()=>show(false),400);   // only say "loading" if it is slow
}
const mapName=d=>`${d?'dark':'light'}-${LANG.get()}`;   // the map picture comes in both themes and both languages
function setMapSrc(d){const src=`map/${mapName(d)}.webp`;if(base.getAttribute('src')!==src){mapStatus('loading');base.setAttribute('src',src);}}
base.addEventListener('load',()=>{mapStatus('ok');$('#vp').classList.remove('sk-map');});
base.addEventListener('error',()=>mapStatus('err'));
$('#mapretry').onclick=()=>{const u=base.getAttribute('src');base.removeAttribute('src');mapStatus('loading');requestAnimationFrame(()=>base.setAttribute('src',u));};
function placeMsg(){const f=freeRect();mapmsg.style.left=(f.x0+f.x1)/2+'px';mapmsg.style.top=(f.y0+f.y1)/2+'px';}

theme.on(d=>{PAL=linePalette(LN,d);setMapSrc(d);updateTiles();});
const decoded=im=>im.decode?im.decode().catch(()=>{}):Promise.resolve();
theme.wait(()=>Promise.all([decoded(base),...freshTiles.map(decoded)]));
let other=null;   // the other theme's map picture, fetched and decoded early so switching does not wait for it
idle(()=>{other=new Image();other.src=`map/${mapName(!theme.dark())}.webp`;decoded(other);},{timeout:5000});
theme.button($('#themebtn'));
theme.on(()=>{if(ready)render();});

/* ---------- map viewport (pan / pinch / wheel / double tap) ---------- */
const vp=$('#vp'), world=$('#world');
let s=0.5, tx=0, ty=0; const MIN=()=>Math.max(0.18,Math.min(innerWidth,innerHeight)/W*0.9), MAX=2.4;
const clampS=v=>Math.min(MAX,Math.max(MIN(),v));
function apply(){
  s=clampS(s);
  const m=120; tx=Math.min(innerWidth-m,Math.max(m-W*s,tx)); ty=Math.min(innerHeight-m,Math.max(m-W*s,ty));
  world.style.transform=`translate(${tx}px,${ty}px) scale(${s})`; world.style.setProperty('--inv',1/s);
  save(); queueTiles();
}
let moveTimer=0;
function moving(on){clearTimeout(moveTimer); if(on)world.classList.add('moving'); else moveTimer=setTimeout(()=>world.classList.remove('moving'),180);}

/* ---------- sharp map tiles, rendered from the PDF by tools/map_tiles.py ---------- */
const TL=window.TILES, tileBox=$('#tiles'), shown=new Map(); let tileTimer=0;
function tileLevel(){   // how many device pixels a map unit covers decides which picture is sharp enough
  const d=s*(window.devicePixelRatio||1); let z=0, have=TL.base/W;
  TL.levels.forEach((l,i)=>{if(d>have*1.25){z=i+1;have=TL.size*l.n/W;}});
  return z;
}
let freshTiles=[];   // the tiles the last update asked for, which a theme cross-fade waits on
function updateTiles(){
  const added=[], z=tileLevel(), th=mapName(theme.dark()), want=new Set();
  if(z){
    const L=TL.levels[z-1], n=L.n, ts=W/n, pad=ts/2;
    const x0=-tx/s-pad, y0=-ty/s-pad, x1=(innerWidth-tx)/s+pad, y1=(innerHeight-ty)/s+pad;
    for(let j=Math.max(0,Math.floor(y0/ts));j<=Math.min(n-1,Math.floor(y1/ts));j++)
      for(let i=Math.max(0,Math.floor(x0/ts));i<=Math.min(n-1,Math.floor(x1/ts));i++)
        if(L.have[j*n+i]==='1')want.add(`${th}/${z}/${j}-${i}`);
  }
  for(const [k,el] of shown) if(!want.has(k)){   // tiles of another level stay a moment, until the new ones have loaded
    shown.delete(k); if(+k.split('/')[1]===z&&k.startsWith(th))el.remove(); else setTimeout(()=>el.remove(),900);
  }
  for(const k of want) if(!shown.has(k)){
    const p=k.split('/'), [j,i]=p[2].split('-').map(Number), ts=W/TL.levels[p[1]-1].n, sz=ts*(TL.size+TL.bleed)/TL.size;
    const im=new Image(); im.alt=''; im.draggable=false; im.decoding='async';im.onload=()=>im.classList.add('ready');
    im.style.cssText=`left:${i*ts}px;top:${j*ts}px;width:${sz}px;height:${sz}px`;
    im.src=`map/tiles/${k}.webp`; tileBox.appendChild(im); shown.set(k,im); added.push(im);
  }
  freshTiles=added;
}
const queueTiles=()=>{clearTimeout(tileTimer);tileTimer=setTimeout(updateTiles,120);};
function zoomAt(cx,cy,ns){ns=clampS(ns);tx=cx-(cx-tx)*(ns/s);ty=cy-(cy-ty)*(ns/s);s=ns;apply();}
// an eased zoom about a screen point (double tap, + / -): the point under the finger stays put; any touch or wheel stops it
let zoomAnim=0,cameraAnim=0;
function stopCamera(){if(cameraAnim){cancelAnimationFrame(cameraAnim);cameraAnim=0;moving(false);}}
function cameraTo(ns,nx,ny,ms=440){
  stopZoom();stopCamera();ns=clampS(ns);
  if(UI.reduceMotion()||ms<=0||(Math.abs(ns-s)<1e-3&&Math.abs(nx-tx)<1&&Math.abs(ny-ty)<1)){s=ns;tx=nx;ty=ny;apply();return;}
  const s0=s,x0=tx,y0=ty,t0=performance.now(),k=Math.log(ns/s0);moving(true);
  const step=now=>{const p=Math.min(1,(now-t0)/ms),e=1-Math.pow(1-p,3),r=Math.exp(k*e);
    s=s0*r;tx=x0+(nx-x0)*e;ty=y0+(ny-y0)*e;apply();
    if(p<1)cameraAnim=requestAnimationFrame(step);else{cameraAnim=0;moving(false);}};
  cameraAnim=requestAnimationFrame(step);
}
function zoomSmooth(cx,cy,ns,ms=320){
  stopCamera();cancelAnimationFrame(zoomAnim); ns=clampS(ns);
  if(UI.reduceMotion()||Math.abs(ns-s)<1e-3){zoomAt(cx,cy,ns);return;}
  const s0=s,x0=tx,y0=ty,t0=performance.now(),k=Math.log(ns/s0); moving(true);
  const step=now=>{const p=Math.min(1,(now-t0)/ms),e=1-Math.pow(1-p,3),r=Math.exp(k*e);
    s=s0*r;tx=cx-(cx-x0)*r;ty=cy-(cy-y0)*r;apply();
    if(p<1)zoomAnim=requestAnimationFrame(step);else{zoomAnim=0;moving(false);}};
  zoomAnim=requestAnimationFrame(step);
}
const stopZoom=()=>{if(zoomAnim){cancelAnimationFrame(zoomAnim);zoomAnim=0;moving(false);}};
const wide=()=>innerWidth>=900;
function freeRect(){   // the part of the screen not covered by the panels or the zoom buttons
  const t=$('#top').getBoundingClientRect(), sh=$('#sheet').getBoundingClientRect();
  if(wide())return{x0:Math.max(t.right,sh.right)+24,y0:$('.chips').getBoundingClientRect().bottom+16,x1:innerWidth-90,y1:innerHeight-24};
  const sheetTop=$('#sheet').offsetHeight?innerHeight-$('#sheet').offsetHeight:innerHeight;
  return{x0:20,y0:t.bottom+14,x1:innerWidth-($('#ctl').offsetWidth?70:20),y1:Math.max(t.bottom+80,sheetTop-14)};
}
function centerOn(wx,wy,ns){const z=clampS(ns||s),f=freeRect(),x=(f.x0+f.x1)/2-wx*z,y=(f.y0+f.y1)/2-wy*z;cameraTo(z,x,y,ready?440:0);}
const ptr=new Map(); let g=null;
vp.addEventListener('pointerdown',e=>{stopZoom();stopCamera();if(e.pointerType==='mouse')e.preventDefault();   // a mouse press on the map never starts a text selection or a drag of one
  vp.setPointerCapture(e.pointerId);moving(true);ptr.set(e.pointerId,{x:e.clientX,y:e.clientY});g={moved:0,t:Date.now(),x0:e.clientX,y0:e.clientY};if(ptr.size===2)g.moved=99;closePop();});
vp.addEventListener('pointermove',e=>{
  const p=ptr.get(e.pointerId); if(!p)return;
  if(ptr.size===1){const dx=e.clientX-p.x,dy=e.clientY-p.y;g.moved=Math.max(g.moved,Math.hypot(e.clientX-g.x0,e.clientY-g.y0));tx+=dx;ty+=dy;apply();p.x=e.clientX;p.y=e.clientY;}
  else if(ptr.size===2){
    const [q1,q2]=[...ptr.values()]; const d0=Math.hypot(q1.x-q2.x,q1.y-q2.y), c0={x:(q1.x+q2.x)/2,y:(q1.y+q2.y)/2};
    p.x=e.clientX;p.y=e.clientY; const [r1,r2]=[...ptr.values()]; const d1=Math.hypot(r1.x-r2.x,r1.y-r2.y), c1={x:(r1.x+r2.x)/2,y:(r1.y+r2.y)/2};
    tx+=c1.x-c0.x;ty+=c1.y-c0.y; if(d0>0)zoomAt(c1.x,c1.y,s*d1/d0); else apply();
  }
});
let lastTap=0;
function up(e){
  const had=ptr.has(e.pointerId); ptr.delete(e.pointerId);
  if(had&&g&&ptr.size===0&&g.moved<8&&Date.now()-g.t<500&&e.type==='pointerup'){
    const now=Date.now();
    if(now-lastTap<300){zoomSmooth(e.clientX,e.clientY,s*1.8);lastTap=0;g=null;moving(false);return;}
    lastTap=now; const x=e.clientX,y=e.clientY; setTimeout(()=>{if(lastTap===now){lastTap=0;tap(x,y);}},280);
  }
  if(ptr.size===0){g=null;moving(false);}
}
vp.addEventListener('pointerup',up); vp.addEventListener('pointercancel',up);
vp.addEventListener('dragstart',e=>e.preventDefault());   // a selection over the map must never turn a pan into a native image drag
vp.addEventListener('wheel',e=>{e.preventDefault();stopZoom();stopCamera();moving(true);moving(false);zoomAt(e.clientX,e.clientY,s*Math.exp(-e.deltaY*0.0015));},{passive:false});
const zoomMid=k=>{const f=freeRect();zoomSmooth((f.x0+f.x1)/2,(f.y0+f.y1)/2,s*k,260);};
$('#zi').onclick=()=>zoomMid(1.5); $('#zo').onclick=()=>zoomMid(1/1.5);
$('#fit').onclick=()=>{if(PLAN&&PLAN.route)fitRoute();else fitAll();};
addEventListener('resize',()=>{apply();layout();});

/* ---------- tap on the map -> station ---------- */
let popEl=null; function closePop(){if(popEl){popEl.remove();popEl=null;}}
function stationsNear(wx,wy){
  const R=Math.max(9,26/s); const c=[];
  for(const id in CO){const d=Math.hypot(CO[id][0]*W-wx,CO[id][1]*W-wy); if(d<=R)c.push([d,id]);}
  c.sort((a,b)=>a[0]-b[0]); if(!c.length)return[];
  return c.filter(x=>x[0]-c[0][0]<9).map(x=>ST[x[1]]);   // coincident stations (e.g. BL10 / PP16)
}
function tap(cx,cy){
  const wx=(cx-tx)/s, wy=(cy-ty)/s, near=stationsNear(wx,wy);
  if(!near.length){closePop();return;}
  if(near.length===1){pick(near[0]);return;}
  closePop(); popEl=document.createElement('div'); popEl.className='pop';
  popEl.style.left=(CO[near[0].id][0]*W)+'px'; popEl.style.top=(CO[near[0].id][1]*W+14/s)+'px';
  popEl.innerHTML='<p>ตรงนี้มีหลายสาย เลือกสายที่จะใช้</p>';
  near.forEach(st=>{const b=document.createElement('button');b.innerHTML=`${code(st.id)}<span>${sn(st)}</span>`;b.onclick=ev=>{ev.stopPropagation();closePop();pick(st);};popEl.appendChild(b);});
  popEl.addEventListener('pointerdown',e=>e.stopPropagation()); world.appendChild(popEl);
}
function pick(st,slot){
  if(!wide())setFolded(true);   // phones: the card stays down while stations are picked, so the map and the route show
  let i;
  if(slot==null){i=STOPS.indexOf(null); if(i<0){setStops([st]);i=-1;}}   // every row full: a tap on the map starts a new trip
  else i=slotIdx(slot);
  if(i>=0){
    const pv=STOPS[i-1], nx=STOPS[i+1];
    if(slot==null&&((pv&&pv.id===st.id)||(nx&&nx.id===st.id)))return Promise.resolve();
    STOPS[i]=st;
    if(slot!=null){if(pv&&pv.id===st.id)STOPS[i-1]=null;else if(nx&&nx.id===st.id)STOPS[i+1]=null;}   // the same station twice in a row: the old row empties
    sync();
  }
  const both=!!(A&&B); if(expanded){expanded=false;discardUiBack('details');}if(both&&!folded)pushUiBack('sheet');
  return render().then(()=>{if(both)fitRoute();});
}
// take a row away (the last two rows stay, empty)
function dropRow(i){if(STOPS.length>2)STOPS.splice(i,1);else STOPS[i]=null;sync();expanded=false;}
function moveStop(from,to,focus){
  if(from===to||to<0||to>=STOPS.length)return;
  const [x]=STOPS.splice(from,1);STOPS.splice(to,0,x);sync();expanded=false;
  render().then(()=>{if(A&&B)fitRoute();if(focus){const g=$(`#bar .grip[data-i="${to}"]`);if(g)g.focus();}});
}
function addStop(){
  if(STOPS.length>=MAXSTOPS)return;
  if(!wide())setFolded(true);
  STOPS.push(null);sync();expanded=false;barOpen=false;
  render();   // the new row waits, marked as next: a tap on the map fills it, or a tap on the row opens search
}

/* ---------- route on the map + pins ---------- */
let pins=[]; const pinAt={};
let lastRouteKey='';
function drawRoute(){
  const svgEl=$('#rsvg'); svgEl.innerHTML=''; const RT=PLAN?PLAN.route:null,key=RT&&A&&B?tripKey():'';
  const fresh=!!key&&key!==lastRouteKey;lastRouteKey=key;if(!RT)return;
  const NS='http://www.w3.org/2000/svg', el=(t,a,st)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);if(st)e.style.stroke=st;svgEl.appendChild(e);return e;};
  el('rect',{x:0,y:0,width:W,height:W,class:'dim'});
  const pts=l=>l.pts.map(p=>p.join(',')).join(' ');
  // the ways not chosen, dashed; a wide unseen line under each finger takes the tap
  ALTS.forEach((o,i)=>{if(i===altSel)return;o.route.legs.forEach(l=>{
    el('polyline',{points:pts(l),class:'alt'});
    const hit=el('polyline',{points:pts(l),class:'alt-hit'});
    hit.addEventListener('pointerdown',e=>e.stopPropagation()); hit.addEventListener('click',e=>{e.stopPropagation();chooseAlt(i);});
  });});
  RT.legs.forEach(l=>el('polyline',{points:pts(l),pathLength:1,class:'cas'+(fresh?' draw':'')}));
  RT.legs.forEach(l=>el('polyline',{points:pts(l),pathLength:1,class:'seg'+(l.walk?' walk':'')+(fresh&&!l.walk?' draw':'')},l.walk?null:PAL[l.line].ring));
  RT.legs.forEach(l=>{if(!l.walk)l.stops.slice(1,-1).forEach(id=>el('circle',{cx:CO[id][0]*W,cy:CO[id][1]*W,r:4,class:'st'}));});
  const xf=new Set();RT.legs.forEach(l=>{if(l.walk){xf.add(l.from);xf.add(l.to);}});
  RT.legs.forEach((l,i)=>{if(!l.walk&&i>0&&!RT.legs[i-1].walk)xf.add(l.from);});
  xf.forEach(id=>{if(id!==A.id&&id!==B.id)el('circle',{cx:CO[id][0]*W,cy:CO[id][1]*W,r:7,class:'xf'});});
  // a little train runs from the origin to the destination, again and again (not with reduced motion)
  if(!UI.reduceMotion()){
    const path=RT.legs.flatMap(l=>l.pts), len=path.reduce((n,p,i)=>i?n+Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1]):0,0);
    const g=el('g',{class:'runner'}), add=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);g.appendChild(e);return e;};
    add('circle',{r:10}); add('circle',{r:4,class:'core'});
    // moved by CSS (offset-path), not by an SVG <animateMotion>: the browser can run it off the main thread
    g.style.offsetPath=`path('M${path.map(p=>p.join(' ')).join('L')}')`;
    g.style.animationDuration=Math.min(7,Math.max(2,len/220))+'s';
  }
}
function fitBox(x0,y0,x1,y1,maxS,pad=[0,0,0,0]){   // map box -> free screen area, less pad [top,right,bottom,left] in screen px
  const f=freeRect(), fx0=f.x0+pad[3], fy0=f.y0+pad[0], fx1=f.x1-pad[1], fy1=f.y1-pad[2];
  const aw=Math.max(40,fx1-fx0), ah=Math.max(40,fy1-fy0), bw=Math.max(60,x1-x0), bh=Math.max(60,y1-y0);
  const z=clampS(Math.min(maxS,aw/bw,ah/bh)),x=(fx0+fx1)/2-(x0+x1)/2*z,y=(fy0+fy1)/2-(y0+y1)/2*z;cameraTo(z,x,y,ready?480:0);
}
function fitRoute(){
  const RT=PLAN&&PLAN.route; if(!RT)return; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  RT.legs.forEach(l=>l.pts.forEach(([x,y])=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}));
  fitBox(x0,y0,x1,y1,1.6,[78,46,12+$('#alts').offsetHeight,46]);   // pins and their labels stand above the stations
}
function fitAll(){fitBox(80,40,W-80,W-40,1);}
function drawPins(){
  pins.forEach(p=>p.remove()); pins=[];
  const filled=STOPS.map((st,i)=>[st,i]).filter(([st])=>st), last=filled.length-1, seen={};
  filled.forEach(([st,i],n)=>{
    const k=n===0?'A':n===last&&last>0?'B':String(n), was=pinAt[st.id+'/'+k]; seen[st.id+'/'+k]=1;
    const[x,y]=CO[st.id];
    const pin=document.createElement('div');pin.className='pin '+(k==='A'?'a':k==='B'?'b':'v')+(!was&&ready?' new':'');pin.style.cssText=`left:${x*W}px;top:${y*W}px`;
    const what=k==='A'?'ต้นทาง':k==='B'?'ปลายทาง':'จุดแวะ';
    pin.innerHTML=`<span class="lbl">${sn(st)}<button class="pin-x" aria-label="เอาหมุด${what}ออก">${ICON.close}</button></span><span class="tear"></span><i>${k}</i>`;
    const x1=pin.querySelector('.pin-x'); x1.addEventListener('pointerdown',e=>e.stopPropagation());
    x1.onclick=e=>{e.stopPropagation();dropRow(i);render();};
    world.append(pin);pins.push(pin);
  });
  for(const k in pinAt)delete pinAt[k]; Object.assign(pinAt,seen);
}

/* ---------- top card ---------- */
function renderBar(){
  const n=STOPS.length, nextI=STOPS.indexOf(null), filled=STOPS.filter(Boolean).length;
  const mid=STOPS.slice(1,-1), foldable=n>3&&mid.every(Boolean), folded3=foldable&&!barOpen, grips=(filled>=2||n>2)&&!folded3;
  const GRIP='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>';
  const row=(i,st)=>{const sl=slotName(i,n), k=i===0?'a':i===n-1?'b':'v', nm=i===0?L2('ต้นทาง','Start'):i===n-1?L2('ปลายทาง','Destination'):L2(`จุดแวะที่ ${i}`,`Stop ${i}`);
    return`<div class="row${nextI===i?' next':''}" data-slot="${sl}" data-i="${i}"><span class="mk ${k}"${st&&k==='b'?` style="--mkc:${PAL[st.lines[0]].ring}"`:''}></span><button class="tx"><span class="rl">${nm}</span>`+
      (st?`<span class="nmr"><span class="nm">${sn(st)}</span>${code(st.id)}</span></button><button class="x" data-clr="${sl}" aria-label="${L2('ล้าง','Clear')} ${nm}">${ICON.close}</button>`
         :`<span class="nm ph">${nextI===i?'แตะสถานีบนแผนที่':'ยังไม่ได้เลือก'}</span></button>${n>2?`<button class="x" data-clr="${sl}" aria-label="${L2('เอาแถวนี้ออก','Remove this row')}">${ICON.close}</button>`:''}`)+
      (grips?`<button class="grip" data-i="${i}" aria-label="${L2('ลากเพื่อเรียงลำดับ หรือกดลูกศรขึ้นลง','Hold and drag to reorder, or use the arrow keys')}" title="${L2('กดค้างแล้วลาก','Hold and drag')}">${GRIP}</button>`:'')+`</div>`;};
  const bar=$('#bar');
  const sumRow=()=>{const one=mid.length===1, op=false;   // the one stop's name, or how many
    return`<div class="row sum${op?' open':''}" data-sum="1"><span class="mk v"></span><button class="tx"><span class="rl">${L2('จุดแวะ','Stops between')}</span><span class="nmr"><span class="nm">${op?L2('หุบจุดแวะ','Fold the stops'):one?sn(mid[0]):L2(`${mid.length} สถานี`,`${mid.length} stations`)}</span>${!op&&one?code(mid[0].id):''}</span></button><span class="sum-c">${op?'':L2('แตะเพื่อดูทั้งหมด','Tap to show all')}${ICON.chev}</span></div>`;};
  const rowsHtml=foldable?(barOpen?row(0,STOPS[0])+`<div class="mid">${STOPS.slice(1,-1).map((st,i)=>row(i+1,st)).join('')}</div>`+row(n-1,STOPS[n-1])+`<button class="sumh">${L2('หุบจุดแวะ','Fold the stops')}${ICON.chev}</button>`:row(0,STOPS[0])+sumRow()+row(n-1,STOPS[n-1])):STOPS.map((st,i)=>row(i,st)).join('');
  bar.innerHTML=`<div class="rows${folded3?' folded':''}${foldable&&barOpen?' open':''}">${rowsHtml}</div>`;
  // add a stop, and clear everything; a page from an older cache may not have these buttons, so they are optional
  const ad=$('#addstop'); if(ad){ad.hidden=!(A&&B)||n>=MAXSTOPS; ad.innerHTML=ICON.plus; ad.onclick=addStop;}
  const ca=$('#clrall'); if(ca){ca.hidden=!(A||B); ca.innerHTML=ICON.close; ca.onclick=()=>{setStops([]);expanded=false;if(uiBackStack.at(-1)==='details')discardUiBack('details');discardUiBack('sheet');render().then(()=>{const f=$('#bar .tx');if(f)f.focus();});};}
  bar.querySelectorAll('.sumh').forEach(b=>b.onclick=()=>tween(false));
  bar.querySelectorAll('.row').forEach(r=>r.onclick=e=>{
    if(r.dataset.sum){tween(true);return;}
    const c=e.target.closest('[data-clr]'); if(c){dropRow(slotIdx(c.dataset.clr)); render(); return;}
    openSearch(r.dataset.slot);
  });
  wireGrips(bar);
  $('#top').classList.toggle('compact',!!(A&&B));
  $('#prefbtn').innerHTML=ICON.card;
  $('#prefbtn').setAttribute('aria-label',`บัตรของฉัน: ${who()[1]}, ${cardsShort()}`); $('#prefbtn').title=`${who()[2]} ${cardsShort()}`;
}
// the three-bar handle: hold it (a touch waits a moment, a mouse starts at once), drag the row up or down, let go
// fold / unfold: the rows between make room by growing their height, and the last row is pushed down with them
let tweening=false;
function tween(open){
  if(tweening)return;
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  if(open){
    const sr=$('#bar .row.sum'), h0=sr?sr.offsetHeight:0;
    barOpen=true; renderBar();
    const m=$('#bar .mid'); if(!m||calm)return;
    const h=m.scrollHeight; tweening=true;
    m.style.cssText=`height:${h0}px;overflow:hidden`; m.getBoundingClientRect();
    m.style.transition='height .42s cubic-bezier(.32,.72,0,1)'; m.style.height=h+'px';
    setTimeout(()=>{m.style.cssText='';tweening=false;},440);
  }else{
    const m=$('#bar .mid'); if(!m||calm){barOpen=false;renderBar();return;}
    tweening=true; const sh=$('#bar .sumh'), ease='cubic-bezier(.4,0,.2,1)', t='.3s '+ease;
    m.style.cssText=`height:${m.offsetHeight}px;overflow:hidden`; if(sh)sh.style.cssText=`height:${sh.offsetHeight}px;overflow:hidden`; m.getBoundingClientRect();
    m.style.transition='height '+t; m.style.height=Math.min(m.offsetHeight,59)+'px';
    if(sh){sh.style.transition='height '+t+',min-height '+t+',border-width '+t; sh.style.height='0px'; sh.style.minHeight='0px'; sh.style.borderTopWidth='0px';}
    setTimeout(()=>{barOpen=false;tweening=false;renderBar();},300);
  }
}
function wirePlans(root){root.querySelectorAll('.mt-plan').forEach(b=>b.onclick=()=>{PREF.cap=b.dataset.plan;savePref();render();});}
function wireGrips(bar){
  bar.querySelectorAll('.grip').forEach(g=>{
    const i0=+g.dataset.i;
    g.addEventListener('click',e=>e.stopPropagation());
    g.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();moveStop(i0,i0+(e.key==='ArrowUp'?-1:1),true);}});
    g.addEventListener('pointerdown',e=>{
      e.stopPropagation(); if(e.button>0)return;
      const rows=[...bar.querySelectorAll('.row:not(.sum)')], row=rows[i0], h=row.offsetHeight, y0=e.clientY; let on=false, to=i0, tmr=0;
      const start=()=>{on=true;row.classList.add('lift');bar.classList.add('sorting');if(navigator.vibrate)try{navigator.vibrate(8);}catch(_){}};
      if(e.pointerType==='mouse')start(); else tmr=setTimeout(start,220);
      const off=()=>{clearTimeout(tmr);removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);};
      const mv=ev=>{
        if(!on){if(Math.abs(ev.clientY-y0)>10)off();return;}
        ev.preventDefault(); const dy=ev.clientY-y0;
        row.style.transform=`translateY(${dy}px)`;
        to=Math.max(0,Math.min(rows.length-1,Math.round(i0+dy/h)));
        rows.forEach((r,k)=>{if(k===i0)return;r.style.transform=(i0<to&&k>i0&&k<=to)?`translateY(${-h}px)`:(i0>to&&k<i0&&k>=to)?`translateY(${h}px)`:'';});
      };
      const up=()=>{off(); if(!on)return; rows.forEach(r=>{r.style.transform='';}); row.classList.remove('lift'); bar.classList.remove('sorting'); moveStop(i0,to,false);};
      addEventListener('pointermove',mv,{passive:false}); addEventListener('pointerup',up); addEventListener('pointercancel',up);
    });
  });
}

/* ---------- bottom sheet ---------- */
const coarse=window.matchMedia?matchMedia('(pointer: coarse)').matches:true;
function recent(){try{return JSON.parse(localStorage.getItem('recent-trips')||'[]').filter(([a,b])=>ST[a]&&ST[b]);}catch(e){return[];}}
function pushRecent(a,b){const r=recent().filter(([x,y])=>!(x===a&&y===b));r.unshift([a,b]);try{localStorage.setItem('recent-trips',JSON.stringify(r.slice(0,6)));}catch(e){}}
const recentHtml=n=>{const R=recent().slice(0,n);return R.length?`<div class="recent">${R.map(([a,b])=>`<button class="rt" data-a="${a}" data-b="${b}"><span>${sn(ST[a])}</span>${ICON.arrow}<span>${sn(ST[b])}</span></button>`).join('')}</div>`:'';};
function wireRecent(root,after){root.querySelectorAll('.rt').forEach(b=>b.onclick=()=>{setStops([ST[b.dataset.a],ST[b.dataset.b]]);expanded=false;if(after)after();render().then(fitRoute);});}

function guideHtml(){
  const next=!A?'A':'B';
  const li=(state,n,html)=>`<li class="${state}"><span class="gn">${state==='done'?ICON.check:n}</span><div>${html}</div></li>`;
  const hint=coarse?'ใช้สองนิ้วซูม ลากเพื่อเลื่อนแผนที่':'ลากเพื่อเลื่อน หมุนล้อเมาส์เพื่อซูม';
  const s1=A?li('done',1,`<div class="gt">ขึ้นรถที่ <b>${sn(A)}</b> ${code(A.id)}</div>`)
            :li(next==='A'?'now':'',1,`<div class="gt">แตะสถานีที่จะขึ้นรถ</div>${next==='A'?`<div class="gs">${hint}</div>`:''}`);
  const s2=B?li('done',2,`<div class="gt">ลงที่ <b>${sn(B)}</b> ${code(B.id)}</div>`)
            :li(next==='B'?'now':'',2,`<div class="gt">แตะสถานีที่จะลง</div><div class="gs">เลือกจุดหมายบนแผนที่</div>`);
  const s3=li('',3,`<div class="gt">ดูค่าโดยสาร</div><div class="gs">ราคา${who()[1]} · ${cardsShort()}</div>`);
  return`<ol class="guide">${s1}${s2}${s3}</ol><button class="btn" id="srch" aria-keyshortcuts="/">${ICON.search}ค้นหาชื่อสถานีแทน${coarse?'':'<kbd aria-hidden="true">/</kbd>'}</button>`;
}
function stubBg(rt){
  const c=rt.legs.filter(l=>!l.walk).map(l=>PAL[l.line].ring);
  if(!c.length)return'var(--ink-2)'; if(c.length===1)return c[0];
  return`linear-gradient(to bottom,${c.map((x,i)=>`${x} ${(i*100/c.length).toFixed(1)}% ${((i+1)*100/c.length).toFixed(1)}%`).join(',')})`;
}
// the route, step by step; the rows paid as one (e.g. MRT Blue, the walk at Tao Poon, MRT Purple) are framed together
// with that system's price beside them
function stripHtml(rt,pf){
  const L=rt.legs, groups=[]; let pi=0;
  const WALK='repeating-linear-gradient(to bottom,var(--ink-2) 0 4px,transparent 4px 9px)';
  const row=(up,dn,nc,node,html)=>`<li class="sn" style="--up:${up};--dn:${dn};--nc:${nc}"><span class="rail"><i class="node ${node}"></i></span><div class="sn-b">${html}</div></li>`;
  const ride=i=>{for(let j=i;j<L.length;j++)if(!L[j].walk)return opOf(L[j].line);return null;};
  const back=i=>{for(let j=i;j>=0;j--)if(!L[j].walk)return opOf(L[j].line);return null;};
  let cur=null;
  const put=(op,html)=>{if(!cur||cur.op!==op){cur={op,rows:[]};groups.push(cur);}cur.rows.push(html);};
  L.forEach((l,i)=>{
    const prev=L[i-1], next=L[i+1];
    if(l.walk){
      const t=!prev?`เดินจาก <b>${sn(ST[l.from])}</b> ${code(l.from)} ตามทางเชื่อม`:!next?`เดินไป <b>${sn(ST[l.to])}</b> ${code(l.to)} ตามทางเชื่อม`:'เดินเปลี่ยนสาย ตามทางเชื่อม';
      const op=back(i-1)&&back(i-1)===ride(i+1)?back(i-1):null;   // a walk between two lines of one system is part of its trip
      put(op,`<li class="sn wk" style="--up:${prev?WALK:'transparent'};--dn:${next?WALK:'transparent'}"><span class="rail"></span><div class="sn-b"><div class="sn-w">${t}</div></div></li>`);return;}
    const c=PAL[l.line].ring, rd=`<div class="sn-s">${linePill(l.line)}<span class="ride">นั่ง ${l.stops.length-1} สถานี</span></div>`, op=opOf(l.line);
    if(!prev||prev.walk) put(op,row(prev?WALK:'transparent',c,c,'',`<div class="sn-t">ขึ้นที่ <b>${sn(ST[l.from])}</b> ${code(l.from)}</div>${rd}`));
    else put(op,row(PAL[prev.line].ring,c,'var(--ink)','xf',`<div class="sn-t">เปลี่ยนสายที่ <b>${sn(ST[l.from])}</b> ${code(l.from)}</div>${rd}`));
    if(!next||next.walk) put(op,row(c,next?WALK:'transparent',c,next?'':'end',`<div class="sn-t">ลงที่ <b>${sn(ST[l.to])}</b> ${code(l.to)}</div>`));
  });
  return`<ol class="strip">${groups.map(g=>{
    if(!g.op)return g.rows.join('');
    const p=pf&&pf.parts[pi]&&pf.parts[pi].op===g.op?pf.parts[pi++]:null;
    const n=g.rows.filter(h=>h.includes('class="sn-s"')).length;   // lines ridden on this one fare
    return`<li class="og"><ol>${g.rows.join('')}</ol><span class="sn-p"><span class="op">${g.op}</span>${p?`<span><b>${p.price}</b> บาท</span>`:''}${n>1?`<small>รวม ${n} สาย</small>`:''}</span></li>`;
  }).join('')}</ol>`;
}
// the fare for each kind of passenger, one row of three
const TYPES=[['บุคคลทั่วไป','adult'],['นักเรียน / นักศึกษา','student'],['ผู้สูงอายุ','senior']];
// a trip with stops: one card per leg, from the top row down, each priced on its own, and the total above them
// who is travelling and which cards they hold, chosen right here: every leg is priced again at once
function cardRow(){
  const wb=WHO.map(([k,n])=>`<button type="button" class="mt-w${PREF.who===k?' on':''}" role="radio" aria-checked="${PREF.who===k}" data-who="${k}">${n}</button>`).join('');
  const cb=CARDS.map(c=>{const ok=supports(c.id,PREF.who), on=ok&&!!PREF.cards[c.id];
    return`<button type="button" class="mt-k${on?' on':''}" aria-pressed="${on}" aria-label="${c.short}" data-card="${c.id}"${ok?'':' disabled'}>${miniCard(c.id)}</button>`;}).join('');
  return`<div class="mt-cards"><span class="mt-ph">${L2('ผู้โดยสาร','Passenger')}</span><div class="mt-ws" role="radiogroup">${wb}</div><span class="mt-ph">${L2('บัตรที่มี','Your cards')}</span><div class="mt-ks">${cb}</div></div>`;
}
function wireCards(root){
  root.querySelectorAll('.mt-w').forEach(b=>b.onclick=()=>{PREF.who=b.dataset.who;savePref();render();});
  root.querySelectorAll('.mt-k').forEach(b=>b.onclick=()=>{const id=b.dataset.card;PREF.cards[id]=!PREF.cards[id];savePref();render();});
}
function planRow(){
  const o=MULTI.offer, b=(k,icon,t,sm)=>{const on=PREF.cap===k;return`<button class="mt-plan${on?' on':''}" data-plan="${on?'':k}" aria-pressed="${on}"><i>${icon}</i><span><b>${t}</b><small>${on?L2('ใช้สิทธิอยู่ แตะเพื่อยกเลิก','In use, tap to cancel'):sm}</small></span></button>`;};
  if(!o.trip&&!o.day)return'';
  return`<div class="mt-plans"><span class="mt-ph">${L2('ใช้สิทธิค่าโดยสารร่วม (เลือกได้แบบเดียว)','Common fare plan (one at a time)')}</span>`+
    (o.trip?b('trip',ICON.train,'17–45 '+L2('บาท/เที่ยว','baht a trip'),L2('จ่ายไม่เกิน 45 บาทต่อช่วง','At most 45 baht a leg')):'')+
    (o.day?b('day',ICON.sun,`${dayMax()} ${L2('บาทตลอดวัน','baht all day')}`,L2('สายแดงและสายม่วง ใช้กี่เที่ยวก็ได้','Red and Purple lines, any trips')):'')+`</div>`;
}
function multiHtml(){
  const M=MULTI, n=M.legs.length;
  const chips=l=>[...new Set(l.route.legs.filter(x=>!x.walk).map(x=>x.line))].map(k=>`<i class="mt-l" style="background:${PAL[k].ring}"></i>`).join('');
  const saved='';
  return`<div class="mt"><div class="mt-total"><span class="mt-ic">${ICON.train}</span><div><b>${M.total!=null?`${saved}${M.total} ${L2('บาท','baht')}`:L2('ยังไม่มีราคาครบ','Some prices are missing')}</b><small>${L2(`รวม ${n} ช่วง`,`${n} legs in total`)} · ${L2('ราว','about')} ${M.mins} ${L2('นาที','min')} · ${M.stops} ${L2('สถานี','stations')}</small></div></div>
  ${cardRow()}
  ${planRow()}
  <ol class="mt-legs">${M.legs.map((l,i)=>`<li><details class="mt-leg"><summary><span class="mt-n">${i+1}</span><span class="mt-r"><b>${sn(l.a)} <em>→</em> ${sn(l.b)}</b><span class="mt-c">${chips(l)}<small>${l.fare.total&&l.fare.total.mins!=null?`${L2('ราว','about')} ${l.fare.total.mins} ${L2('นาที','min')}`:''}</small></span></span><span class="mt-p">${l.price.total!=null?`<b>${l.price.total}</b> ${L2('บาท','baht')}`:'—'}</span>${ICON.chev}</summary>${stripHtml(l.route,l.price.total!=null?l.price:null)}</details></li>`).join('')}</ol>
  <p class="mt-note">${ICON.info}<span>${L2('แต่ละช่วงคิดราคาแยกกันตามบัตรที่เลือก การใช้สิทธิค่าโดยสารร่วมนับเป็นรายช่วง ไม่ได้คิดต่อเนื่องเป็นเที่ยวเดียว','Each leg is priced on its own with your cards. The common fare plan is applied leg by leg, not as one continuous trip')}</span></p></div>`;
}
let howOpen=false;
function renderSheet(fresh){
  const body=$('#sbody'), grab=$('#grab');
  renderFold();
  
  if(!(A&&B)){
    body.innerHTML=guideHtml();
    $('#srch').onclick=()=>openSearch(slotName(Math.max(0,STOPS.indexOf(null)))); return;
  }
  if(!PLAN){   // only if the calculation itself failed (the Rust core in the app, or a bug)
    body.innerHTML=`<div class="warnbox">คำนวณค่าโดยสารไม่สำเร็จ <button class="link" id="retry">ลองอีกครั้ง</button></div>`;
    $('#retry').onclick=()=>render(); return;
  }
  if(MULTI){body.innerHTML=multiHtml();wirePlans(body);wireCards(body);return;}
  const r=PLAN.fare, rt=PLAN.route, pf=PLAN.price, t=r.total||{}, missing=r.kind==='missing';
  const walkOnly=(r.kind==='cross'&&r.legs.every(l=>l.from===l.to))   // e.g. Mo Chit <-> Chatuchak Park
    ||(r.kind==='direct'&&t.adult===0&&t.stops===0&&!!rt&&rt.legs.every(l=>l.walk));   // one station on two BTS lines, e.g. Krung Thon Buri
  const price=missing?null:pf.total, cap=missing?null:pf.cap||null, day=missing?null:pf.day||null;
  const used=cap&&cap.used?cap:day&&day.used?day:null, capUsed=!!used, plan=used===day?PLANS.day:PLANS.trip;
  const was=!used?null:used===cap?price+cap.save:(day.save+dayMax())/2;   // the price on the user's own cards
  const lc=rt&&rt.legs.find(l=>!l.walk)?PAL[rt.legs.find(l=>!l.walk).line].ring:'var(--ink-2)';   // the first line ridden tints the cards
  const xfers=rt?Math.max(0,rt.legs.filter(l=>!l.walk).length-1):(t.transfers||0);   // times you change trains, as drawn
  // summary: how long, how many stations, whether you change trains
  const stations=t.stops||(PLAN.route?PLAN.route.legs.filter(l=>!l.walk).reduce((n,l)=>n+l.stops.length-1,0):0);   // count them on the route when the fare does not say
  const sum=walkOnly?'':`<div class="sum${fresh?' new':''}" style="--lc:${lc}"><span class="sum-i">${ICON.train}</span><div class="sum-m">`+
    `<div class="sum-r">${t.mins!=null?`<span class="sum-t">ประมาณ <b>${t.mins}</b> นาที</span>`:''}${stations?`<span class="sum-s">${ICON.stops}<b>${stations}</b> สถานี</span>`:''}</div>`+
    `<span class="sum-x">${ICON.change}${xfers?`เปลี่ยนสาย ${xfers} ครั้ง`:'ไม่ต้องเปลี่ยนสาย'}</span></div></div>`;
  let warn='';
  if(walkOnly) warn=`<div class="info">สองสถานีนี้มีทางเดินเชื่อมถึงกัน ไม่ต้องนั่งรถไฟ</div>`;
  // what to know about the price: behind the (i) button of the price card, in a card of its own
  const notes=[];   // [warn?, title, text]
  if(missing) notes.push([1,'ยังไม่มีราคาของคู่สถานีนี้','ข้อมูลราคายังเก็บไม่ครบ']);
  else if(!walkOnly){
    const fb=[...new Set(pf.parts.filter(x=>x.fallback&&x.price>0).map(x=>x.op))];
    if(fb.length) notes.push([1,`ไม่ได้เลือกบัตรที่ใช้กับ ${fb.join(' และ ')}`,`จึงคิดราคา${fb.map(o=>o==='MRT'?'เหรียญ MRT':'ตั๋วเที่ยวเดียว BTS').join(' และ ')} ที่ซื้อได้ที่สถานี ถ้ามีบัตร กด “เปลี่ยนบัตร” แล้วเลือกบัตรนั้น`]);
    if(price==null) notes.push([1,'บัตรที่เลือกใช้ไม่ได้',`บัตรที่เลือกไว้ใช้กับ ${[...new Set(pf.missing)].join(' และ ')} ไม่ได้ กด “เปลี่ยนบัตร” เพื่อเลือกบัตรที่มี`]);
    const ops=[...new Set(pf.parts.filter(x=>x.price>0).map(x=>x.op))];
    if(pf.cap||pf.day) notes.push([0,'ค่าโดยสารร่วมมี 2 แบบ ต้องเลือกแบบเดียว','แบบที่ 1 ค่าโดยสาร 17–45 บาทต่อเที่ยว ทุกสายยกเว้น BRT แบบที่ 2 จ่าย 40 บาท (นักเรียน นักศึกษา 30 บาท) นั่งได้ทั้งวัน เฉพาะสายสีแดงและสายสีม่วง เลือกแบบตอนลงทะเบียนในแอปเป๋าตัง คนละ 1 แบบ 1 บัตร ใช้ได้ 1 ม.ค. – 31 ธ.ค. 2570 เฉพาะคนสัญชาติไทย']);
    if(pf.day) notes.push([0,`แบบที่ 2: ${dayMax()} บาทตลอดวัน`,`นั่งสายสีแดงและสายสีม่วงกี่เที่ยวก็ได้ในวันเดียวกัน จ่ายรวมไม่เกิน ${dayMax()} บาท ที่ประตูตัดเงินตามราคาปกติ แล้วคืนส่วนที่เกินเข้าเป๋าตัง ส่วนลดที่แอปแสดงคิดจากการเดินทางไปกลับในวันเดียวกัน เพดานของนักเรียน นักศึกษาคือ 30 บาท คนอื่น 40 บาท`]);
    if(pf.cap) notes.push([0,'แบบที่ 1: 17–45 บาทต่อเที่ยว','บัตร EMV ที่ลงทะเบียนในเป๋าตัง (เปิดลงทะเบียน 15 ธ.ค. 2569) ใช้บัตรใบเดียวแตะเข้าออกทุกช่วง เปลี่ยนสายภายใน 30 นาทีที่จุดเชื่อมต่อ และเดินทางรวมไม่เกิน 3 ชั่วโมง ที่ประตูจะตัดเงินเต็มราคาก่อน แล้วคืนส่วนที่เกิน 45 บาทเข้าเป๋าตังภายใน 3 วัน บัตร Rabbit ใบเดิมและ BRT ไม่ร่วมมาตรการ มาตรการไม่คิดค่าแรกเข้าซ้ำเมื่อเปลี่ยนสาย แต่ยังไม่มีตารางราคาประกาศ แอปจึงแสดงเพดาน 45 บาท ราคาจริงอาจต่ำกว่านี้']);
    if(r.kind==='cross'&&ops.length>1&&!capUsed) notes.push([0,`ราคารวม ${ops.length} ระบบ`,`ราคานี้คือ ${ops.join(' กับ ')} รวมกัน ต้องออกจากระบบหนึ่งแล้วจ่ายใหม่อีกระบบ ที่ ${r.via.join(' และ ')} ผู้ให้บริการไม่ได้ประกาศราคารวมนี้เอง แอปบวกราคาของแต่ละระบบให้`]);
    if(t.est) notes.push([0,'ราคา BTS ส่วนนี้แอปคำนวณเอง','บวกราคาของแต่ละสาย เพราะเว็บ BTS ไม่มีราคาคู่นี้ หรือให้ราคาที่ไม่ได้รวมค่าสายสีเหลือง ชมพู หรือทอง']);
  }
  const warnN=notes.filter(n=>n[0]).length;
  // the price on a ticket: the stations on the stub, the fare on the tear-off
  const ticket=walkOnly?'':`<div class="ticket${fresh?' new':''}" style="--lc:${lc}"><div class="tk-route" style="--stub:${rt?stubBg(rt):'var(--ink-2)'}">`+
    `<div class="tk-stop a"><span class="mk a"></span><span class="tk-name">${sn(A)} ${code(A.id)}</span></div>`+
    `<div class="tk-stop"><span class="mk b"></span><span class="tk-name">${sn(B)} ${code(B.id)}</span></div></div>`+
    `<div class="tk-fare" aria-label="${price!=null?`ค่าโดยสาร ${price} บาท${capUsed&&was>price?` หลังใช้สิทธิ จากราคาเต็ม ${was} บาท`:''}`:'ยังไม่มีราคา'}">${capUsed&&was>price?`<s class="fare-old">${was}</s>`:''}<div class="fare-n">${price!=null?price:'—'}</div><div class="tk-unit">บาท</div></div></div>`;
  // Only the plans that save money on this trip are shown, each with its own icon and colour. One plan at a time:
  // once applied, the other (if it works here too) offers to take its place.
  const cpn=(k,icon,title,save,small,chips)=>{const on=!!(k==='trip'?cap:day).used, other=!on&&capUsed;
    return`<div class="coupon p-${k}${on?' on':''}${other?' off':''}${fresh?' new':''}"><span class="cp-i">${icon}</span><div class="cp-t"><b>${title}</b><span class="cp-save">${save}</span><small>${small}</small><span class="cp-chips">${chips}</span></div>`+
      `<button class="cp-b" data-plan="${on?'':k}" aria-pressed="${on}" aria-label="${on?'ยกเลิกสิทธิ':other?'เปลี่ยนเป็นสิทธิ':'ใช้สิทธิ'} ${PLANS[k].name}">${on?'ยกเลิก':other?'เปลี่ยน':'ใช้สิทธิ'}</button></div>`;};
  const chip=(t,c)=>`<i style="--c:${c}">${t}</i>`;
  let coupon=(cap?cpn('trip',ICON.train,'จ่ายสูงสุด 45 บาท',cap.used?`✓ ใช้อยู่ · คืน ${cap.refund} บาท`:`เที่ยวนี้ลด ${cap.save} บาท`,'ต่อ 1 เที่ยว',chip('8 สาย','var(--deal)')):'')+
    (day?cpn('day',ICON.sun,`${dayMax()} บาทตลอดวัน`,day.used?(day.refund?`✓ ใช้อยู่ · คืน ${day.refund} บาท`:'✓ ใช้อยู่'):`ไปกลับลด ${day.save} บาท`,'นั่งกี่เที่ยวก็ได้ใน 1 วัน',chip('สายแดง','#b51412')+chip('สายม่วง','#8b3a9c')):'');
  const step=(icon,t)=>`<span><i>${icon}</i>${t}</span>`;   // how the discount comes back, as three pictures, folded away
  if(coupon)coupon=`<div class="deal ${cap?'p-trip':'p-day'}${howOpen?' open':''}">${coupon}<button class="cp-how" aria-expanded="${howOpen}">${today()<'2027-01-01'?'<b class="cp-preview">ตัวอย่าง เริ่มจริง 1 ม.ค. 2570</b>':'<b>รับส่วนลดยังไง</b>'}${ICON.chev}</button>`+
    `<div class="cp-fold"><div><div class="cp-steps">${step(ICON.card,'จ่ายเต็ม<br>ที่ประตู')}${ICON.arrow}${step(ICON.clock,'รอไม่เกิน<br>3 วัน')}${ICON.arrow}${step(ICON.coins,'ส่วนต่างคืน<br>เข้าเป๋าตัง')}</div></div></div></div>`;
  // who pays, and the cards they pay with, each drawn as a small card; then a way to change them
  const usedIds=missing||walkOnly?[]:[...new Set(pf.parts.filter(x=>x.price>0).map(x=>x.card))];   // a 0 baht part is a walk: no card
  const ibtn=notes.length?`<button class="ibtn${warnN?' warn':''}" id="pinfo" aria-haspopup="dialog">${warnN?ICON.warn:ICON.info}${warnN?'อ่านก่อน':'รายละเอียด'}</button>`:'';
  const pay=walkOnly?'':`<div class="who"><div class="who-t"><span class="who-h"><b>ราคา${who()[1]}</b>${ibtn}</span><span class="minis">${usedIds.length?usedIds.map(miniCard).join(''):missing?'':'<span class="nomini">ยังไม่มีบัตรที่ใช้ได้</span>'}</span></div>`+
    `<button class="fare-c" id="prefl">${ICON.card}เปลี่ยนบัตร</button></div>`;
  const more=`<button class="btn more" id="more" aria-expanded="${expanded}" aria-controls="sbody">${ICON.map}${expanded?'ซ่อนวิธีเดินทาง':'ดูวิธีเดินทาง'}${ICON.chev}</button>`;
  const TYI={adult:ICON.person,student:ICON.grad,senior:ICON.senior};
  const detailsHtml=()=>{let details='';
    details+=`<h4>${ICON.train}วิธีเดินทาง</h4>`+(rt?stripHtml(rt,missing?null:pf):'');
    if(!missing){
      if(pf.parts.length>1)details+=`<h4>${ICON.coins}ค่าโดยสารแต่ละช่วง</h4><div class="box">${pf.parts.map(x=>`<div class="fr"><span><b>${x.op}</b> ${sn(ST[x.from])} ถึง ${sn(ST[x.to])}<small>${CARDNAME[x.card]}</small></span><span class="num">${x.price} บาท</span></div>`).join('')}${capUsed&&used.refund?`<div class="fr"><span>ได้คืนจากสิทธิ ${plan.name}<small>เข้าเป๋าตังภายใน 3 วัน</small></span><span class="num">−${used.refund} บาท</span></div>`:''}<div class="fr tot"><span>รวม</span><span class="num">${pf.total!=null?pf.total+' บาท':'—'}</span></div></div>`;
      details+=`<hr class="sep"><h4>${ICON.coins}ราคาทุกประเภท</h4><div class="types" style="--lc:${lc}">${TYPES.map(([n,k])=>`<div class="ty${k===PREF.who?' on':''}">${TYI[k]}<span class="ty-n">${n}</span><span class="ty-p"><b>${t[k]==null?'—':t[k]}</b> บาท</span></div>`).join('')}</div>`;
    }
    // where the prices of the systems ridden come from
    const rode=new Set((r.legs||[]).filter(l=>l.from!==l.to).map(l=>l.op)); if(!rode.size){rode.add(A.op);rode.add(B.op);}
    const src=[...(rode.has('BTS')||rode.has('MRT')?[`${sourceNote(D)} ทั้งสองเว็บไม่ได้แยกราคา Rabbit กับ EMV`]:[]),...(rode.has('SRT')||rode.has('ARL')?[UI.srtArlNote]:[]),...(rode.has('BRT')?[UI.brtNote]:[])];
    // the fine print is folded away; the link to the full table stays in view
    details+=`<details class="how"><summary>${ICON.pinpt}ที่มาของราคา${ICON.chev}</summary><p class="note">${A.op==='BTS'&&r.kind==='direct'?'BTS ไม่มีราคาเด็ก ':''}เส้นทางที่แสดงเป็นการประมาณ บางคู่สถานีผู้ให้บริการอาจคิดราคาจากเส้นทางอื่น ${src.join(' ')}</p></details>`+
      `<a class="tlink" href="table.html?from=${A.id}">${ICON.ext}<span>ดูราคาจาก${sn(A)}ไปทุกสถานี</span>${ICON.right}</a>`;
    return details;};
  body.innerHTML=ticket+sum+coupon+pay+warn+more+(expanded?detailsHtml():'');
  const how=body.querySelector('.cp-how'); if(how)how.onclick=()=>{howOpen=!howOpen;how.setAttribute('aria-expanded',String(howOpen));how.parentElement.classList.toggle('open',howOpen);setTimeout(layout,320);};
  body.querySelectorAll('.cp-b').forEach(b=>b.onclick=()=>{PREF.cap=b.dataset.plan;savePref();render();});
  body.querySelectorAll('.benefit-option').forEach(b=>b.onclick=()=>{PREF.cap=b.dataset.benefit;savePref();render();});
  if(!expanded)warmLater(detailsHtml);
  $('#more').onclick=toggleExpand; const pl=$('#prefl'); if(pl)pl.onclick=openPref;
  const ib=$('#pinfo'); if(ib)ib.onclick=()=>openInfo(notes,missing?null:pf,price);
}
/* The first time a block of Thai text is shown, the browser shapes every word (about 0.1 s on a phone),
   which made the first "ดูวิธีเดินทาง" stall. Lay the hidden details out once while the phone is idle. */
let warmId=0;
function warmLater(make){unidle(warmId);warmId=idle(()=>{if(expanded||!PLAN)return;
  const w=document.createElement('div');w.className='warm';w.setAttribute('aria-hidden','true');w.innerHTML=make();
  $('#sbody').append(w);void w.offsetHeight;w.remove();},{timeout:3000});}
/* the sheet slides to its new size, moving only by transform so it stays smooth on phones */
function slideSheet(change){
  const sh=$('#sheet'); if(UI.reduceMotion()||!sh.animate||!sh.offsetHeight){change();return Promise.resolve();}   // not on screen yet: nothing to slide from
  const t0=sh.getBoundingClientRect().top; sh.getAnimations().forEach(a=>a.cancel());
  change(); const d=t0-sh.getBoundingClientRect().top; if(Math.abs(d)<2)return Promise.resolve();
  const o={duration:300,easing:'cubic-bezier(.2,.8,.2,1)'};
  if(d>0){return sh.animate([{transform:`translateY(${d}px)`},{transform:'none'}],o).finished.catch(()=>{});}   // grew: rise from where it was
  // shrank: fall from where it was; a strip below covers the gap, clipped to the sheet's resting edge
  const g=-d; sh.style.setProperty('--ext',g+'px'); sh.classList.add('sliding');
  const a=sh.animate([{transform:`translateY(${-g}px)`,clipPath:`inset(-48px -48px ${-g}px -48px)`},{transform:'none',clipPath:'inset(-48px -48px 0px -48px)'}],o);
  const end=()=>sh.classList.remove('sliding'); a.finished.then(end,end);return a.finished.catch(()=>{});
}
/* wide screens: the fare card folds to one bar so the map has the room */
let folded=false; try{folded=localStorage.getItem('sheet-folded')==='1';}catch(e){}
function renderFold(){
  const f=$('#fold'), both=!!(A&&B), price=both&&PLAN&&PLAN.fare.kind!=='missing'?PLAN.price.total:null;
  $('#sheet').classList.toggle('folded',folded); $('#sheet').classList.toggle('trip',both); $('#sheet').classList.toggle('empty',!A&&!B);
  f.setAttribute('aria-expanded',String(!folded));
  const gb=$('#grab'); gb.setAttribute('aria-expanded',String(!folded)); gb.setAttribute('aria-label',folded?'แสดงการ์ด':'ย่อการ์ด');
  f.setAttribute('aria-label',(folded?'แสดง':'ย่อ')+'การ์ดค่าโดยสาร');
  f.innerHTML=`<span class="ft">${folded&&both?`${sn(A)} ${VIA.length?`+${VIA.length} → `:'ถึง '}${sn(B)}`:'ค่าโดยสาร'}</span>${folded&&price!=null?`<span class="fp">${price} บาท</span>`:''}${ICON.chev}`;
}
function setFolded(v,fromPop=false){if(folded===v)return;if(v&&expanded){expanded=false;if(!fromPop)discardUiBack('details');}
  if(v&&!fromPop&&uiBackStack.at(-1)==='details')discardUiBack('details');if(v&&!fromPop)discardUiBack('sheet');if(!v&&A&&B)pushUiBack('sheet');folded=v;try{localStorage.setItem('sheet-folded',v?'1':'0');}catch(e){}slideSheet(renderFold);layout();}
$('#fold').onclick=()=>setFolded(!folded);
function toggleExpand(fromPop=false){if(!(A&&B&&PLAN))return;const next=!expanded;if(next)pushUiBack('details');else if(!fromPop)discardUiBack('details');expanded=next;slideSheet(()=>renderSheet(false));save();layout();}
/* the handle: tap or swipe up/down */
const grab=$('#grab'); let gy=null;
grab.addEventListener('pointerdown',e=>{gy=e.clientY;try{grab.setPointerCapture(e.pointerId);}catch(_){}});
grab.addEventListener('pointerup',e=>{if(gy==null)return;const dy=e.clientY-gy;gy=null;
  if(Math.abs(dy)<10)grabTap();
  else if(dy<0){if(folded)setFolded(false);else if(A&&B&&!expanded)toggleExpand();}   // up: unfold, then show the details
  else if(expanded)toggleExpand(); else setFolded(true);});                     // down: hide the details, then fold
grab.addEventListener('click',e=>{if(e.detail===0)grabTap();});   // keyboard
function grabTap(){setFolded(!folded);}   // tap: fold or unfold

function save(){if(!ready)return;try{sessionStorage.setItem('fare-state',JSON.stringify({S:STOPS.map(x=>x&&x.id),x:expanded,v:[s,tx,ty]}));}catch(e){}}
// the address shows the trip, so it can be bookmarked or shared: index.html?from=N8&to=BL26
function syncUrl(){
  if(!ready||IS_TAURI)return;
  const q=A&&B?`?from=${A.id}${VIA.length?`&via=${VIA.map(x=>x.id).join(',')}`:''}&to=${B.id}`:A?`?from=${A.id}`:'';
  if(location.search!==q)try{history.replaceState(history.state,'',q||location.pathname);}catch(e){}
}
// tell screen readers what just changed
let said='';
function announce(){
  let m='';
  if(A&&B){const pf=PLAN&&PLAN.price;
    m=`${sn(A)} ${VIA.map(x=>sn(x)+' ').join('')}ไป ${sn(B)} `+(!PLAN?'คำนวณค่าโดยสารไม่สำเร็จ':PLAN.fare.kind==='missing'?'ยังไม่มีข้อมูลราคา':pf&&pf.total!=null?`ค่าโดยสาร ${pf.total} บาท`:'บัตรที่เลือกใช้กับเส้นทางนี้ไม่ได้');}
  else if(A)m=`ต้นทาง ${sn(A)} ต่อไปเลือกสถานีปลายทาง`;
  else if(B)m=`ปลายทาง ${sn(B)} ต่อไปเลือกสถานีต้นทาง`;
  if(m!==said){said=m;$('#live').textContent=m;}
}
let renderSeq=0, lastTrip='',renderedOnce=false;
async function render(){
  const v=++renderSeq; await computePlan(); if(v!==renderSeq)return;
  const trip=tripKey();
  if(trip&&PLAN&&!VIA.length)pushRecent(A.id,B.id);
  drawRoute();drawPins();renderBar();renderAlts();const fresh=ready&&trip!==lastTrip;
  if(renderedOnce)slideSheet(()=>renderSheet(fresh));else renderSheet(fresh);renderedOnce=true;
  lastTrip=trip;save();syncUrl();announce();layout();
  $('#fit').innerHTML=ICON.fit; $('#fit').setAttribute('aria-label',PLAN&&PLAN.route?'ดูทั้งเส้นทาง':'ดูทั้งแผนที่');
}

/* ---------- dialogs: focus goes in, the page behind is inert, focus comes back ---------- */
const BEHIND=['#vp','#mapmsg','#top','#ctl','#alts','#sheet'].map(x=>$(x));
const setInert=on=>BEHIND.forEach(el=>{el.inert=on;});

/* ---------- search ---------- */
let slot=null, searchFrom=null, searchCloseTimer=0;
const SR=$('#search');
// words that find a whole line: its colour, its name and who runs it
const LINEWORDS={'1':'เขียว สีเขียว green','2':'เขียว สีเขียว green','3':'ทอง สีทอง gold','BL':'น้ำเงิน สีน้ำเงิน blue','PP':'ม่วง สีม่วง purple','4':'เหลือง สีเหลือง yellow',
  '5':'ชมพู สีชมพู pink','RN':'แดง สีแดง red','RW':'แดง สีแดง red','ARL':'arl แอร์พอร์ต airport','BRT':'brt'};
const lineHit=(l,q)=>`${LINEWORDS[l]||''} ${LN[l][0]} ${LN[l][0].replace(/^สาย/,'')} ${LN[l][3]}`.split(' ').concat(LN[l][0],LN[l][1]).some(w=>norm(w).startsWith(q));
function openSearch(sl){
  clearTimeout(searchCloseTimer);SR.classList.remove('closing');SR.setAttribute('aria-hidden','false');
  slot=sl; if(!SR.classList.contains('open'))searchFrom=document.activeElement;
  SR.classList.add('open'); setInert(true); $('#sq').value='';
  $('#slabel').textContent=sl==='B'?'เลือกสถานีปลายทาง (ที่จะลง)':sl==='A'?'เลือกสถานีต้นทาง (ที่จะขึ้นรถ)':'เลือกสถานีที่จะแวะ';
  fill(''); setTimeout(()=>$('#sq').focus(),50);
}
function closeSearch(back=true,fromPop=false){
  if(!SR.classList.contains('open')||SR.classList.contains('closing'))return;
  SR.classList.add('closing');SR.setAttribute('aria-hidden','true');setInert(false);
  if(back&&searchFrom&&searchFrom.isConnected)searchFrom.focus(); searchFrom=null;
  clearTimeout(searchCloseTimer);searchCloseTimer=setTimeout(()=>SR.classList.remove('open','closing'),170);
}
function fill(q){
  q=norm(q); const by={};
  const byLine=q.length>1&&!D.stations.some(st=>norm(st.th)===q||norm(st.en)===q);   // a full station name means that station, not the line named after it
  D.stations.forEach(st=>{if(q&&!(norm(st.th).includes(q)||norm(st.en).includes(q)||norm(st.id).includes(q)||(byLine&&st.lines.some(l=>lineHit(l,q)))))return;(by[st.lines[0]]=by[st.lines[0]]||[]).push(st);});
  const rec=!q?recentHtml(2):'';   // the last two trips
  const list=Object.keys(LN).filter(k=>by[k]).map(k=>`<div class="grp"><i style="background:${PAL[k].ring}"></i>${LN[k][0]}</div>`+
    by[k].map(st=>`<div class="it" data-id="${st.id}" role="button" tabindex="0">${code(st.id)}<div class="nm"><div class="th">${sn(st)}</div>${LANG.alt(st)!==sn(st)?`<div class="en" lang="${LANG.get()==='en'?'th':'en'}">${LANG.alt(st)}</div>`:''}</div></div>`).join('')).join('');
  const typed=UI.esc($('#sq').value);
  $('#sl').innerHTML=(rec?`<div class="grp hist" role="img" aria-label="เส้นทางล่าสุด" title="เส้นทางล่าสุด">${ICON.history}</div>${rec}`:'')+(list||`<div class="empty">ไม่พบสถานีที่ชื่อ “${typed}” ลองพิมพ์ชื่อสั้นลง หรือพิมพ์รหัส เช่น N8</div>`);
  wireRecent($('#sl'),()=>closeSearch(false));
}
function choose(it){
  const st=ST[it.dataset.id], sl=slot; closeSearch(false);
  pick(st,sl).then(()=>{const b=$(`#bar [data-slot=${sl}] .tx`);if(b)b.focus();});
  if(!(A&&B))centerOn(CO[st.id][0]*W,CO[st.id][1]*W,Math.max(s,0.7));
}
$('#sq').oninput=e=>fill(e.target.value);
$('#sq').onkeydown=e=>{
  if(e.key==='Enter'){const it=$('#sl .it');if(it)choose(it);}
  else if(e.key==='ArrowDown'){const it=$('#sl .it');if(it){e.preventDefault();it.focus();}}
};
$('#sx').onclick=()=>closeSearch();
$('#sl').onclick=e=>{const it=e.target.closest('.it');if(it)choose(it);};
$('#sl').onkeydown=e=>{
  const it=e.target.closest('.it'); if(!it)return;
  if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(it);}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();
    const all=[...$('#sl').querySelectorAll('.it')], n=all[all.indexOf(it)+(e.key==='ArrowDown'?1:-1)];
    if(n)n.focus(); else if(e.key==='ArrowUp')$('#sq').focus();}
};

/* ---------- my cards + display settings ---------- */
const modal=$('#modal'), mbox=$('#mbox'); let modalFrom=null,modalCloseTimer=0;
const uiBackStack=[];let skipUiBack=0;
function pushUiBack(kind){if(IS_TAURI||uiBackStack.includes(kind))return;history.pushState({...history.state,nextStationBack:kind},'',location.href);uiBackStack.push(kind);}
function discardUiBack(kind){if(IS_TAURI||uiBackStack.at(-1)!==kind)return;uiBackStack.pop();skipUiBack++;history.back();}
addEventListener('popstate',()=>{
  if(skipUiBack){skipUiBack--;syncUrl();return;}   // going back restores the old address; put the current trip's back
  const kind=uiBackStack.pop();if(!kind)return;
  if(modal.classList.contains('open')){closeModal(true);pushUiBack(kind);}
  else if(SR.classList.contains('open')){closeSearch(true,true);pushUiBack(kind);}
  else if(menu.classList.contains('open')){setMenu(false,true);pushUiBack(kind);}
  else if(kind==='details'&&expanded)toggleExpand(true);
  else if(kind==='details'&&!folded)setFolded(true,true);
  else if(kind==='sheet'&&!folded)setFolded(true,true);
});
function openModal(label,html){
  clearTimeout(modalCloseTimer);if(!modal.classList.contains('open')||modal.classList.contains('closing'))modalFrom=document.activeElement;
  mbox.getAnimations().forEach(a=>a.cancel()); modal.classList.remove('fly'); mbox.classList.remove('poster');
  mbox.setAttribute('aria-label',label); mbox.innerHTML=html;
  modal.classList.remove('closing');modal.classList.add('open');modal.setAttribute('aria-hidden','false');setInert(true);mbox.focus();
}
function closeModal(fromPop=false){
  if(!modal.classList.contains('open')||modal.classList.contains('closing'))return;
  modal.classList.add('closing');modal.setAttribute('aria-hidden','true');setInert(false);
  if(modalFrom&&modalFrom.isConnected)modalFrom.focus(); modalFrom=null;
  const ms=mbox.classList.contains('poster')?flyToMenu():220;
  clearTimeout(modalCloseTimer);modalCloseTimer=setTimeout(()=>modal.classList.remove('open','closing','fly'),ms);
}
// the ways to pay, grouped by who runs the line; cards are drawn like EMV cards (chip + contactless mark)
// Rabbit's colour tells its kind (BTS): adults orange, students green, seniors purple
const RABBIT={adult:['#f7931e','#2b1500'],student:['#3aa935','#fff'],senior:['#7d3c98','#fff']};
const MANGMOOM={adult:['#32b7df','#fff'],senior:['#83c943','#fff'],student:['#f59a16','#fff']};
function payColor(c){if(c.id==='bts_stored'){const r=RABBIT[PREF.who]||RABBIT.adult;return{ring:r[0],on:r[1]};}
  if(c.id==='mrt_card'){const r=MANGMOOM[PREF.who]||MANGMOOM.adult;return{ring:r[0],on:r[1]};}
  const p=PAL[OPLINE[c.op]];return c.color?{ring:c.color[0],on:c.color[1]}:{ring:p.ring,on:p.on};}
const OTHERLINE={srt_fare:'RN',arl_fare:'ARL',brt_cash:'BRT'};
function miniCard(id){
  const c=CARDS.find(x=>x.id===id);
  const p=c?payColor(c):{ring:PAL[OTHERLINE[id]].ring,on:PAL[OTHERLINE[id]].on}, kind=c?c.kind:'ticket';
  return`<span class="mc"><i class="mini${c&&c.tall?' tall':''}" data-kind="${kind}" style="--c:${p.ring};--on:${p.on}" aria-hidden="true">${kind==='card'?'<i class="emv"></i>':''}</i>${CARDSHORT[id]}</span>`;
}
// the price card's (i): the parts of the price, then what to know about it, one short card each
function openInfo(notes,pf,price){
  const parts=pf?pf.parts.filter(x=>x.price>0):[];
  openModal('รายละเอียดราคา',`<div class="mh"><h2>รายละเอียดราคา</h2><button class="x" id="iclose" aria-label="ปิด">${ICON.close}</button></div>`+
    `<div class="itot"><span>ราคา${who()[1]}</span><span><b>${price!=null?price:'—'}</b> บาท</span></div>`+
    (parts.length?`<ol class="iparts">${parts.map(x=>`<li>${miniCard(x.card)}<span class="ip-r"><b>${x.op}</b> ${sn(ST[x.from])} → ${sn(ST[x.to])}</span><span class="ip-p"><b>${x.price}</b> บาท</span></li>`).join('')}${[[pf.cap,PLANS.trip],[pf.day,PLANS.day]].filter(([c])=>c&&c.used&&c.refund).map(([c,k])=>`<li class="ip-cap"><span class="cp-i">${ICON.deal}</span><span class="ip-r">ได้คืนจากสิทธิ ${k.name}</span><span class="ip-p"><b>−${c.refund}</b> บาท</span></li>`).join('')}</ol>`:'')+
    notes.map(([w,h,s])=>`<div class="inote${w?' warn':''}">${w?ICON.warn:ICON.info}<div><b>${h}</b><p>${s}</p></div></div>`).join('')+
    `<div class="mfoot"><button class="btn primary" id="idone2">เข้าใจแล้ว</button></div>`);
  $('#iclose').onclick=closeModal; $('#idone2').onclick=closeModal;
}
// the menu's station list: every line, how many stations it has, and what each is called
// how the station list names a line: the colour first, the operator only as the small text under it
const LINETITLE={'1':'สายสีเขียว (สุขุมวิท)','2':'สายสีเขียวเข้ม (สีลม)','3':'สายสีทอง','4':'สายสีเหลือง','5':'สายสีชมพู','BL':'สายสีน้ำเงิน','PP':'สายสีม่วง','RN':'สายสีแดงเข้ม','RW':'สายสีแดงอ่อน','ARL':'แอร์พอร์ต เรล ลิงก์','BRT':'สาทร–ราชพฤกษ์'};
// what each line is called, by group (names as given for the About > stations card); [thai, english]
const L2=(th,en)=>LANG.get()==='en'?en:th;
const LINFO={   // t: the official name (the title), s: the colour name (sub text)
  '1':{t:['สายสุขุมวิท','Sukhumvit Line'],s:['สายสีเขียว','Green Line']},
  '2':{t:['สายสีลม','Silom Line'],s:['สายสีเขียวเข้ม','Dark Green Line']},
  '3':{t:['สายสีทอง','Gold Line']},
  'BL':{t:['สายเฉลิมรัชมงคล','Chaloem Ratchamongkhon Line'],s:['สายสีน้ำเงิน','Blue Line']},
  'PP':{t:['สายฉลองรัชธรรม','Chalong Ratchadham Line'],s:['สายสีม่วง','Purple Line']},
  '4':{t:['สายนัคราพิพัฒน์','Nakkharaphiphat Line'],s:['สายสีเหลือง','Yellow Line']},
  '5':{t:['สายวิวัฒน์นคร','Wiwat Nakhon Line'],s:['สายสีชมพู','Pink Line']},
  'RN':{t:['สายธานีรัถยา','Thani Rattaya Line'],s:['สายสีแดงเข้ม','Dark Red Line']},
  'RW':{t:['สายนครวิถี','Nakhon Withi Line'],s:['สายสีแดงอ่อน','Light Red Line']},
  'ARL':{t:['แอร์พอร์ต เรล ลิงก์','Airport Rail Link'],s:['สายสีแดงเลือดหมู','Maroon Line']},
  'BRT':{t:['สายสาทร–ราชพฤกษ์','Sathorn–Ratchaphruek Line']}};
const LGROUPS=[['BTS',['BTS — รถไฟฟ้าบีทีเอส','BTS — BTS Skytrain'],['1','2','3']],['MRT',['MRT — รถไฟฟ้ามหานคร','MRT — Mass Rapid Transit'],['BL','PP','4','5']],
  ['SRT',['SRT — รถไฟชานเมืองสายสีแดง','SRT — Red Line commuter rail'],['RN','RW']],['OTH',['ระบบขนส่งอื่น ๆ','Other systems'],['ARL','BRT']]];
// opening and closing times, only as the operators' own pages state them (read 18 Dec 2026); where a page gives none, the card says so
const OPEN0='เปิด 05:00 · ปิด 01:00';
const BTSH={s:OPEN0,d:['ขบวนสุดท้ายจากสยาม 00:02 ไปได้ทุกสถานี','ขบวนสุดท้ายจากสยาม 00:15 ไปถึงสถานีปลายทาง']};
const TOTAL='24:00 เป็นกรอบเวลาให้บริการโดยรวม ขบวนแรกและขบวนสุดท้ายของแต่ละสถานีและทิศทางไม่เท่ากัน';
const BLUEH={s:'เปิด 06:00 · ปิด 24:00',d:['เปิดทุกวัน 06:00 – 24:00',TOTAL]};
const PURPH={s:'เปิด 05:30–06:00 · ปิด 24:00',d:['จันทร์–ศุกร์ 05:30 – 24:00','เสาร์–อาทิตย์และวันหยุดนักขัตฤกษ์ 06:00 – 24:00',TOTAL]};
const GOLDH={s:'เปิด 06:00 · ปิด 24:00',d:['เปิดทุกวัน 06:00 – 24:00','ขบวนสุดท้ายจากคลองสานราว 23:35 ถ้าจะต่อ BTS สายสีเขียวให้ทันทุกสถานี']};
const ARLH={s:'เปิด 05:30 · ปิด 24:00',d:['เปิดทุกวัน 05:30 – 24:00','เข้าสถานีได้ตั้งแต่ 05:10']};
const STNH={s:OPEN0,d:[]};
const REDH=last=>({s:`ราว 05:00 – ${last}`,d:['ขบวนแรกราว 05:00',`ขบวนสุดท้ายราว ${last}`,'อ่านจากตารางเดินรถ ไม่ใช่เวลาที่ประกาศ']});
const HOURS={'1':BTSH,'2':BTSH,'3':GOLDH,'4':STNH,'5':STNH,'BL':BLUEH,'PP':PURPH,'RN':REDH('23:45'),'RW':REDH('23:40'),'ARL':ARLH,
  'BRT':{s:'06:00 – 23:40',d:['รถออกจากต้นทางทุกวัน 06:00 – 23:40','ความถี่ต่างกันระหว่างวันธรรมดากับวันหยุด']}};
function openStations(){
  const lines=[['1',['1']],['2',['2']],['3',['3']],['BL',['BLl','BLw']],['PP',['PP']],['4',['4']],['5',['5','5b']],['RN',['RN']],['RW',['RW']],['ARL',['ARL']],['BRT',['BRT']]]
    .map(([l,keys])=>[l,[...new Set(keys.flatMap(k=>window.LINESEQ[k]))].filter(id=>ST[id])]);
  const total=new Set(lines.flatMap(([,ids])=>ids)).size;
  openModal('สถานีทั้งหมด',`<div class="mh"><h2>สถานีทั้งหมด</h2><button class="x" id="stclose" aria-label="ปิด">${ICON.close}</button></div>
  <input id="stq" class="stq" type="search" autocomplete="off" enterkeyhint="search" aria-label="ค้นหาในรายการสถานี" placeholder="ค้นหาชื่อ รหัส สี หรือสาย">
  <p class="msub" id="stsum"></p><div id="stlist"></div><p class="msub hrs-note">เวลาของ BTS สายสีเหลือง สายสีชมพู สายสีแดง และ BRT มาจากเว็บไซต์ผู้ให้บริการ ณ 18 ธ.ค. 2569 ส่วนสายสีน้ำเงิน สายสีม่วง สายสีทอง และแอร์พอร์ต เรล ลิงก์ มาจากข้อมูลที่รวบรวมจากสื่อภายนอก ยังไม่ได้ตรวจกับเว็บไซต์ทางการ ตรวจประกาศล่าสุดก่อนเดินทาง</p>`);
  const draw=()=>{
    const q=norm($('#stq').value);
    const out=lines.map(([l,ids])=>{
      const own=!q||lineHit(l,q)||norm(LINETITLE[l]).includes(q);   // the line itself matches: all its stations
      const shown=ids.filter(id=>own||norm(ST[id].th).includes(q)||norm(ST[id].en).includes(q)||norm(id).includes(q));
      return[l,ids,shown];
    }).filter(([,,shown])=>shown.length);
    const n=new Set(out.flatMap(([,,shown])=>shown)).size;
    $('#stsum').innerHTML=q?(n?`พบ <b>${n}</b> สถานีใน <b>${out.length}</b> สาย`:'ไม่พบ ลองพิมพ์ชื่อสั้นลง รหัส เช่น N8 หรือสี เช่น แดง'):`<b>${lines.length}</b> สาย · <b>${total}</b> รหัสสถานีที่เปิดให้บริการ แตะสายเพื่อดูชื่อ`;
    const card=([l,ids,shown])=>{const I=LINFO[l], c=shown.length;
      return`<details class="stl" style="--c:${PAL[l].ring}"${q?' open':''}><summary><i aria-hidden="true"></i><span>${L2(I.t[0],I.t[1])}${I.s?`<small>${L2(I.s[0],I.s[1])}</small>`:''}<span class="hrs">${ICON.clock}${HOURS[l].s}</span></span><b>${q&&c<ids.length?`${c}/${ids.length}`:ids.length} ${L2('สถานี','stations')}</b>${ICON.chev}</summary>
        ${HOURS[l].d.length?`<ul class="hd">${HOURS[l].d.map(h=>`<li>${h}</li>`).join('')}</ul>`:''}<ol>${shown.map(id=>`<li>${code(id)}<span>${sn(ST[id])}${LANG.alt(ST[id])!==sn(ST[id])?`<small lang="${LANG.get()==='en'?'th':'en'}">${LANG.alt(ST[id])}</small>`:''}</span></li>`).join('')}</ol></details>`;};
    $('#stlist').innerHTML=LGROUPS.map(([g,h,ks])=>{const rows=out.filter(([l])=>ks.includes(l)).sort((x,y)=>ks.indexOf(x[0])-ks.indexOf(y[0]));
      return rows.length?`<h3 class="lgrp">${L2(h[0],h[1])}</h3>`+rows.map(card).join(''):'';}).join('');
  };
  $('#stq').oninput=draw; draw();
  $('#stclose').onclick=closeModal;
}
// the menu's (i): what the app is, where its data comes from, and who made it
function openAbout(){
  const ext=(h,t)=>`<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
  openModal('เกี่ยวกับแอป',`<div class="mh"><h2>เกี่ยวกับแอป</h2><button class="x" id="aclose" aria-label="ปิด">${ICON.close}</button></div>
  <p class="msub">Next Station แผนที่ค่าโดยสารรถไฟฟ้ากรุงเทพฯ แตะสถานีต้นทางและปลายทาง แล้วดูราคาตามบัตรที่คุณมี</p>
  <div class="inote warn">${ICON.warn}<div><b>ไม่ใช่แอปทางการ</b><p>แอปนี้ไม่ใช่แอปของผู้ให้บริการรายใด ราคาที่แสดงใช้เพื่อวางแผนเท่านั้น ราคาจริงให้ยึดตามที่สถานีและประกาศของผู้ให้บริการ</p></div></div>
  <h3>ที่มาของข้อมูล</h3>
  <ul class="about">
    <li>${sourceNote(D)}</li>
    <li>${UI.srtArlNote}</li>
    <li>${UI.brtNote}</li>
    <li>ราคาข้ามระบบคือราคาของแต่ละระบบบวกกัน ไม่ใช่ราคาที่ผู้ให้บริการประกาศ</li>
    <li>ค่าโดยสารร่วม 17–45 บาท และ 40 บาทตลอดวัน (นักเรียน นักศึกษา 30 บาท) ตามข่าวประกาศมาตรการปี 2570 รายละเอียดอาจเปลี่ยนตามประกาศจริง</li>
  </ul>
  <h3>เครดิต</h3>
  <ul class="about">
    <li>แผนที่เส้นทาง: แผนที่รถไฟฟ้าบีทีเอส (${ext('https://www.bts.co.th','bts.co.th')}) ลงวันที่ 14 พ.ค. 2568 ลิขสิทธิ์เป็นของเจ้าของแผนที่</li>
    <li>ราคาและเวลาเดินทาง: เว็บไซต์ ${ext('https://www.bts.co.th/routemap.html','BTS')} และ ${ext('https://metro.bemplc.co.th/Fare-Calculation','BEM')}</li>
    <li>ฟอนต์: IBM Plex Sans Thai และ IBM Plex Sans Thai Looped (${ext('fonts/OFL.txt','SIL Open Font License 1.1')})</li>
    <li>ปุ่มเมนูและปุ่มสลับธีม ดัดแปลงจาก Uiverse.io โดย JulanDeAlb และ andrew-demchenk0 (MIT License)</li>
  </ul>
  <h3>ผู้จัดทำ</h3>
  <p class="about-by">จัดทำโดย ${ext('https://github.com/thanakorn-official','thanakorn-official')}<br>© 2026 thanakorn-official สงวนลิขสิทธิ์ (All rights reserved) ห้ามคัดลอก แก้ไข หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาต ส่วนที่เป็นของผู้อื่นตามรายการเครดิตเป็นไปตามลิขสิทธิ์ของเจ้าของแต่ละราย</p>
  <div class="mfoot"><button class="btn primary" id="adone">ปิด</button></div>`);
  $('#aclose').onclick=closeModal; $('#adone').onclick=closeModal;
}
const ANNOUNCEMENT_KEY='nextstation-read-announcement',ANNOUNCEMENT_VERSION='common-fare-2027-v3';
function updateAnnouncementDot(){
  const b=$('#newsbtn'),read=(()=>{try{return localStorage.getItem(ANNOUNCEMENT_KEY)===ANNOUNCEMENT_VERSION;}catch(e){return false;}})();
  b.innerHTML=ICON.speaker;b.classList.toggle('unread',!read);
  b.setAttribute('aria-label',read?'ประชาสัมพันธ์':'ประชาสัมพันธ์ มีข้อมูลใหม่ที่ยังไม่ได้อ่าน');b.title='ประชาสัมพันธ์';
}
function openFareAnnouncement(){
  setMenu(false);
  try{localStorage.setItem(ANNOUNCEMENT_KEY,ANNOUNCEMENT_VERSION);}catch(e){}
  updateAnnouncementDot();
  let gw=PREF.who;   // the passenger type chosen in this card (it does not change the user's own settings)
  const art=(kind,brand,sub,col)=>`<span class="promo-card-art ${kind}"${col?` style="--cc:${col}"`:''} aria-hidden="true"><i></i><b>${brand}</b><small>${sub}</small></span>`;
  const chip=(k,th,en,off)=>`<span class="pl${off?' off':''}"><i style="background:${off?'':PAL[k].ring}"></i><small>${L2(th,en)}</small></span>`;
  const tile=(kind,brand,sub,th,en,note,ok=true,col='',warn=false)=>`<div class="pc${ok?'':' no'}"><em class="tk">${ok?ICON.check:ICON.close}</em>${art(kind,brand,sub,col)}<b>${L2(th,en)}</b>${note?`<small${warn?' class="warn"':''}>${note}</small>`:''}</div>`;
  const step=(n,icon,th,en)=>`<li><span class="ps-i">${icon}<i>${n}</i></span><b>${L2(th,en)}</b></li>`;
  const WHYT=()=>({adult:L2('15 ปีขึ้นไป ลงทะเบียนเองด้วยบัตรของตัวเอง','Aged 15 or over, register yourself with your own card'),
    student:L2('ราคานักเรียน/นักศึกษาใช้เมื่อใช้บัตร Mangmoom EMV หรือ MRT EMV สำหรับนักเรียน/นักศึกษา','The student fare applies with a student Mangmoom EMV or MRT EMV card'),
    senior:L2('อายุ 60 ปีขึ้นไป สัญชาติไทย ได้ราคาผู้สูงอายุ (ทหารผ่านศึกนอกประจำการก็ได้)','Aged 60 or over, Thai nationals, get the senior fare (so do retired veterans)'),
    child:L2('7–15 ปี ลงทะเบียนผ่านผู้ปกครอง · ไม่เกิน 7 ปี เดินทางฟรีที่สถานี','Ages 7–15 register through a guardian · up to 7 travel free at the station')})[gw];
  const WEN={adult:'adult',student:'student',senior:'senior',child:'child'};
  const body=()=>{
    const stu=gw==='student', typ=WHO.find(w=>w[0]===gw), mm=(MANGMOOM[gw]||MANGMOOM.adult)[0], rb=(RABBIT[gw]||RABBIT.adult)[0];
    const mrtNote=gw==='child'?'':L2(`MRT ราคา${typ[2]}`,`MRT at the ${WEN[gw]} fare`), bankNote=gw==='student'?L2('ไม่ได้ราคานักเรียน','No student fare'):'';
    return`<div class="pp">
    <section class="pp-plan"><div class="pp-top"><span class="pp-n">1</span><div><b class="pp-price">17–45</b><small>${L2('บาท / เที่ยว','baht / trip')}</small></div><span class="pp-cnt"><b>8</b>${L2('สาย','lines')}</span></div>
      <div class="pl-row">${chip('1','เขียว','Green')}${chip('3','ทอง','Gold')}${chip('BL','น้ำเงิน','Blue')}${chip('PP','ม่วง','Purple')}${chip('4','เหลือง','Yellow')}${chip('5','ชมพู','Pink')}${chip('RN','แดง','Red')}${chip('ARL','แอร์พอร์ต','Airport')}</div>
      <p class="pp-note">${ICON.check}<span>${L2('ค่าโดยสารต่อเที่ยวไม่เกิน 45 บาท','No more than 45 baht per trip')}</span></p><div class="pp-out">${chip('','BRT','BRT',true)}<span>${ICON.close}${L2('ไม่รวม','not included')}</span></div></section>
    <section class="pp-plan"><div class="pp-top"><span class="pp-n">2</span><div class="pp-two"><div class="pp-sel"><b class="pp-price">${stu?30:40}</b><small>${L2('บาท / วัน','baht / day')}</small></div><div class="pp-alt"><b>${stu?40:30}</b><small>${stu?L2('ทั่วไป','others'):L2('นร./นศ.','students')}</small></div></div><span class="pp-cnt"><b>2</b>${L2('สาย','lines')}</span></div>
      <div class="pl-row">${chip('RN','แดง','Red')}${chip('PP','ม่วง','Purple')}</div>
      <p class="pp-note">${ICON.check}<span>${L2('นั่งกี่เที่ยวก็ได้ในวันเดียวกัน เฉพาะ 2 สายนี้','Ride as often as you like in one day, on these 2 lines only')}</span></p><p class="pp-note">${ICON.info}<span>${L2('1–31 ธ.ค. 2569 ใช้หลักเดิมตามมติ ครม. 25 พ.ย. 2568','1–31 Dec 2026 follows the earlier cabinet resolution of 25 Nov 2025')}</span></p></section>
  </div>
  <section class="promo-cards"><div class="promo-section-head"><b>${L2('บัตรที่ใช้ได้','Cards that work')}</b><small>${L2('ได้ทั้ง 2 แบบ · ลงทะเบียน 1 ใบ','Both plans · register 1 card')}</small></div>
    <h4 class="pg">${L2('บัตร EMV ของผู้ให้บริการ','Operator EMV cards')}</h4>
    <div class="pcg">${tile('mangmoom','แมงมุม','EMV','แมงมุม EMV','Mangmoom EMV',mrtNote,true,mm)}${tile('mrt','MRT','EMV','MRT EMV','MRT EMV',mrtNote,true,mm)}${tile('rabbitvisa','rabbit','VISA','Rabbit Wallet VISA','Rabbit Wallet VISA')}</div>
    <h4 class="pg">${L2('บัตรธนาคาร','Bank cards')}</h4>
    <div class="pcg">${tile('credit','Visa','Mastercard','บัตรเครดิต','Credit card',bankNote||L2('ทุกธนาคารไทย','Every Thai bank'),true,'',!!bankNote)}${tile('debit','Visa','Mastercard','บัตรเดบิต','Debit card',bankNote||L2('6 ธนาคาร','6 banks'),true,'',!!bankNote)}${tile('prepaid','Visa','Mastercard','บัตรเติมเงิน','Prepaid card',bankNote||L2('ธนาคารไทย / e-money','Thai bank / e-money'),true,'',!!bankNote)}</div>
    <p class="promo-prepaid">${L2('เดบิต: กรุงไทย, UOB, SCB, กสิกร, ttb, กรุงศรี · UnionPay ใช้ได้กับเครดิตและเดบิต','Debit: Krungthai, UOB, SCB, Kasikorn, ttb, Krungsri · UnionPay works for credit and debit')}</p>
    <h4 class="pg">${L2('ใช้ไม่ได้','Does not work')}</h4>
    <div class="pcg">${tile('rabbit','rabbit','','Rabbit ทั่วไป','Regular Rabbit',L2('ใช้ได้เฉพาะ Rabbit Wallet VISA','Only Rabbit Wallet VISA works'),false,rb)}</div>
  </section>`;};
  const who=WHO.map(([k,,,])=>{const[icon,n]=WHOART[k];return`<button type="button" class="gw-o${gw===k?' on':''}" role="radio" aria-checked="${gw===k}" data-who="${k}">${ICON[icon]}<span>${L2(n.replace(' ','/'),{adult:'Adult',student:'Student',senior:'Senior',child:'Child'}[k])}</span></button>`;}).join('');
  openModal('ประชาสัมพันธ์: วิธีใช้ค่าโดยสารร่วม',`<div class="mh promo-dialog-head"><h2>วิธีใช้ค่าโดยสารร่วม</h2><button class="x" id="newsclose" aria-label="ปิด">${ICON.close}</button></div>
  <ol class="tl" aria-label="${L2('ลำดับเวลา','Timeline')}">
    <li><i>${ICON.card}</i><b>${L2('15 ธ.ค. 69','15 Dec 2026')}</b><small>${L2('ลงทะเบียนในเป๋าตัง 06:00–21:00 ทุกวัน','Register in Paotang, 06:00–21:00 daily')}</small></li>
    <li><i>${ICON.train}</i><b>${L2('1 ม.ค. 70','1 Jan 2027')}</b><small>${L2('เริ่มใช้สิทธิ 05:00 · เดินทางก่อนวันนี้ไม่คิดเงินคืน','Rights start 05:00 · earlier trips get no refund')}</small></li>
    <li><i>${ICON.check}</i><b>${L2('31 ธ.ค. 70','31 Dec 2027')}</b><small>${L2('สิ้นสุดมาตรการ 24:00','Scheme ends 24:00')}</small></li></ol>
  <section class="elig"><div class="promo-section-head"><b>${L2('ใครเข้าร่วมได้','Who can join')}</b><small>${L2('สัญชาติไทยและมีบัตรประชาชน','Thai nationals with an ID card')}</small></div>
    <div class="eg"><div class="et">${ICON.person}<b>${L2('15 ปีขึ้นไป','15 and over')}</b><small>${L2('ลงทะเบียนเอง ใช้บัตรของตัวเอง','Register yourself, use your own card')}</small></div>
      <div class="et">${ICON.child}<b>${L2('7–15 ปี','Ages 7–15')}</b><small>${L2('ลงทะเบียนผ่านผู้ปกครอง ใช้บัตรผู้ปกครองได้','Register through a guardian, who may lend a card')}</small></div>
      <div class="et free">${ICON.check}<b>${L2('ไม่เกิน 7 ปี / คนพิการ','Up to 7 / disabled')}</b><small>${L2('เดินทางฟรี ขอสิทธิที่หน้าสถานี ไม่ต้องลงทะเบียน','Travel free; ask at the station, no registration')}</small></div></div></section>
  <div class="promo-section-head"><b>${L2('ผู้โดยสาร','Passenger')}</b><small>${L2('กดเพื่อดูสีบัตรและราคา','Tap to see card colours and prices')}</small></div>
  <div class="gw" id="gw" role="radiogroup" aria-label="${L2('ประเภทผู้โดยสาร','Passenger type')}">${who}</div>
  <p class="gw-d" id="gwd">${WHYT()}</p>
  <div class="promo-section-head"><b>${L2('เลือก 1 แบบ','Choose 1 plan')}</b><small>${L2('ยืนยันแล้วเปลี่ยนสิทธิหรือบัตรได้รวม 1 ครั้ง','After you confirm, you can change the plan or the card once in total')}</small></div>
  <div id="gbody">${body()}</div>
  <div class="promo-section-head promo-step-title"><b>${L2('วิธีลงทะเบียน','How to register')}</b><small>${L2('ทำตาม 4 ขั้นตอน','Follow 4 steps')}</small></div>
  <ol class="ps">${step(1,ICON.idcard,'ยืนยันตัวตน G-Wallet','Verify G-Wallet')}${step(2,ICON.deal,'เลือก 1 สิทธิ','Pick 1 plan')}${step(3,ICON.plus,'ผูกบัตร EMV 1 ใบ','Link 1 EMV card')}${step(4,ICON.check,'รอผล แล้วแตะบัตร','Wait, then tap')}</ol>
  <p class="promo-limit">${L2('ยืนยันตัวตนผ่านธนาคารกรุงไทย (สาขาหรือ ATM) ยกเว้นผู้ที่เคยยืนยันกับโครงการรัฐอื่นแล้ว','Verify through Krungthai (branch or ATM), unless you already did for another state scheme')}</p>
  <div class="promo-section-head promo-step-title"><b>${L2('กติกาตอนเดินทาง','Rules on the trip')}</b><small>${L2('เพื่อให้ได้สิทธิ','To keep your discount')}</small></div>
  <div class="rg">
    <div class="rt2">${ICON.clock}<b>${L2('3 ชั่วโมง','3 hours')}</b><small>${L2('เดินทางต่อ 1 เที่ยวไม่เกิน 180 นาที รวมเวลาเปลี่ยนสาย','One journey up to 180 minutes, transfers included')}</small></div>
    <div class="rt2">${ICON.swap}<b>${L2('30 นาที','30 min')}</b><small>${L2('เปลี่ยนสายภายใน 30 นาที ที่สถานีเปลี่ยนสายที่กำหนด','Change lines within 30 minutes, at the set interchange stations')}</small></div>
    <div class="rt2">${ICON.card}<b>${L2('แตะบัตรใบเดิม','Same card')}</b><small>${L2('แตะเข้าและออกด้วยบัตรที่ลงทะเบียน ถ้าไม่ครบคิดค่าสูงสุดของสายนั้น','Tap in and out with the registered card; if not, the line’s maximum is charged')}</small></div>
    <div class="rt2 bad">${ICON.close}<b>${L2('ห้าม','Do not')}</b><small>${L2('แตะเข้าออกสถานีเดียวกัน หรือเดินทางย้อนกลับช่วงที่ใช้ไปแล้ว','tap in and out at the same station, or travel back over a stretch already used')}</small></div>
    <div class="rt2">${ICON.refund}<b>${L2('คืนใน 3 วัน','Refund in 3 days')}</b><small>${L2('ส่วนต่างโอนเข้า G-Wallet ภายใน 3 วันนับจากวันเดินทาง','The difference goes to G-Wallet within 3 days of the trip')}</small></div>
    <div class="rt2">${ICON.history}<b>${L2('เปลี่ยนได้ 1 ครั้ง','1 change')}</b><small>${L2('เปลี่ยนสิทธิหรือบัตร รวมกันได้ 1 ครั้งตลอดมาตรการ','Changing the plan or the card, 1 time in total')}</small></div>
  </div>
  <p class="promo-official"><a href="https://www.xn--17-45-ibr5ca7a6l1hkc.th/terms-conditions-consent" target="_blank" rel="noopener">ดูรายชื่อบัตรและเงื่อนไขทางการ ${ICON.ext}</a></p>
  `);
  mbox.classList.add('news');   // a card in the middle of the screen: closed with its x or a tap outside, no button
  $('#newsclose').onclick=closeModal;
  $('#gw').onclick=e=>{const b=e.target.closest('[data-who]');if(!b||b.dataset.who===gw)return;gw=b.dataset.who;
    $('#gw').querySelectorAll('.gw-o').forEach(x=>{const on=x.dataset.who===gw;x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on));});
    $('#gbody').innerHTML=body();$('#gwd').textContent=WHYT();};
}
// the common fare poster, shown once on the first visit; closing it shrinks it into the menu button, where the
// same news stays (the red dot)
const POSTER_KEY='nextstation-poster';
// a train at the platform, drawn here (not any operator's)
const PO_TRAIN=`<svg class="po-train" viewBox="0 0 240 96" aria-hidden="true"><g class="car"><rect x="34" y="14" width="172" height="62" rx="22" fill="#fff"/><rect x="34" y="52" width="172" height="10" fill="#ffd23f"/><g fill="#1d2b5c"><rect x="52" y="27" width="30" height="20" rx="6"/><rect x="90" y="27" width="26" height="20" rx="4"/><rect x="124" y="27" width="26" height="20" rx="4"/><rect x="158" y="27" width="30" height="20" rx="6"/></g><g fill="#0a1022"><circle cx="70" cy="78" r="8"/><circle cx="170" cy="78" r="8"/></g></g><path d="M6 89h228" stroke="#ffffff55" stroke-width="3" stroke-linecap="round"/></svg>`;
function openPoster(){
  const row=(icon,t,sub)=>`<li><span class="po-i">${icon}</span><span><b>${t}</b><small>${sub}</small></span></li>`;
  openModal('โครงการค่าโดยสารร่วม',`<button class="x" id="poclose" aria-label="ปิด">${ICON.close}</button>${PO_TRAIN}
  <p class="po-pill">${today()<'2026-12-15'?'ลงทะเบียน 15 ธ.ค. 69 ในเป๋าตัง':'ลงทะเบียนได้แล้วในเป๋าตัง'}</p>
  <h2 class="po-title">รถไฟฟ้า<b>17–45</b>บาทต่อเที่ยว</h2>
  <p class="po-lines" aria-hidden="true">${['1','2','BL','PP','4','5','RN','ARL'].map(l=>`<i style="background:${PAL[l].ring}"></i>`).join('')}</p>
  <ul class="po-list">${row(ICON.train,'ร่วม 8 สาย','BTS · MRT · สายสีแดง · แอร์พอร์ต เรล ลิงก์')}${row(ICON.sun,'40 บาทตลอดวัน','สายสีแดงและม่วง (นร./นศ. 30)')}${row(ICON.clock,'เริ่มใช้สิทธิ','1 ม.ค. – 31 ธ.ค. 2570')}</ul>
  <button class="btn po-go" id="pogo">ดูวิธีลงทะเบียน ${ICON.arrow}</button>
  <p class="po-note">แอปนี้ไม่ใช่สื่อทางการ ตรวจสอบประกาศล่าสุดก่อนใช้สิทธิ</p>`);
  mbox.classList.add('poster');
  $('#poclose').onclick=()=>closeModal(); $('#pogo').onclick=openFareAnnouncement;
}
function flyToMenu(){
  if(UI.reduceMotion())return 220;
  const a=mbox.getBoundingClientRect(), b=$('#menubtn').getBoundingClientRect();
  if(!a.width||!b.width)return 220;
  modal.classList.add('fly');
  const x=b.left+b.width/2-(a.left+a.width/2), y=b.top+b.height/2-(a.top+a.height/2);
  mbox.animate([{transform:'none',opacity:1,borderRadius:'22px'},{opacity:1,offset:.7},
    {transform:`translate(${x}px,${y}px) scale(${b.width/a.width},${b.height/a.height})`,opacity:0,borderRadius:'50%'}],
    {duration:560,easing:'cubic-bezier(.6,0,.2,1)',fill:'forwards'});
  setTimeout(()=>$('#menubtn').animate([{scale:1},{scale:1.35},{scale:.92},{scale:1}],{duration:420,easing:'ease-out'}),500);
  return 580;
}
// once, after the splash; not over a trip opened from a link, and not after the measure ends
function offerPoster(){
  try{if(localStorage.getItem(POSTER_KEY)===ANNOUNCEMENT_VERSION||today()>'2027-12-31'||/[?&](from|to)=/.test(START_QUERY))return;}catch(e){return;}
  if($('#splash')||modal.classList.contains('open')){setTimeout(offerPoster,300);return;}
  localStorage.setItem(POSTER_KEY,ANNOUNCEMENT_VERSION); openPoster();
}
// the dialog's ways to pay, by kind; each drawn after the real card or token (not a copy of it) with the lines it works on
const PAYGROUPS=[['บัตร','card',['bts_stored','mrt_card','emv']],['เที่ยวเดียว','coins',['bts_single','mrt_token']]];
const WHOART={adult:['person','บุคคลทั่วไป',''],student:['grad','นักเรียน นักศึกษา','−10%'],senior:['senior','ผู้สูงอายุ','−50%'],child:['child','เด็ก','']};
const PAYUSE={bts_stored:[['1','BTS'],['BRT','BRT']],bts_single:[['1','BTS']],mrt_card:[['BL','MRT']],mrt_token:[['BL','MRT']],
  emv:[['BL','MRT'],['5','ชมพู'],['4','เหลือง']]};
if(today()>='2027-01-01')PAYUSE.emv=[['BL','MRT'],['1','BTS'],['5','ชมพู'],['4','เหลือง']];   // BTS Green and Gold take bank cards from 1 Jan 2027
const WAVES='<svg class="nfc" viewBox="0 0 16 16"><path d="M5 4.5a5 5 0 0 1 0 7M8 2.8a8 8 0 0 1 0 10.4M11 1a11 11 0 0 1 0 14"/></svg>';
const ART={
  bts_stored:`<i class="ears"><i></i><i></i></i><b class="wm">rabbit</b>${WAVES}`,
  mrt_card:`<i class="web"></i><b class="wm">MRT</b><small>EMV</small>${WAVES}`,
  emv:`<i class="chip"></i><b class="wm">•••• 4821</b><small>DEBIT</small>${WAVES}<i class="mk"><i></i><i></i></i>`,
  bts_single:`<i class="band"></i><b class="wm">BTS</b><small>SINGLE JOURNEY</small>`,
  mrt_token:`<i class="rim"></i><b class="wm">MRT</b>`};
const RKIND={adult:'ADULT',student:'STUDENT',senior:'SENIOR'};
const rabbitStyle=()=>{const p=payColor(CARDS[0]);return` style="--rb:${p.ring};--rbo:${p.on}" data-kind="${RKIND[PREF.who]||'ADULT'}"`;};
const mangmoomStyle=()=>{const p=payColor(CARDS[2]);return` style="--mm:${p.ring}" data-kind="${PREF.who}"`;};
function openPref(){
  openModal('บัตรของฉัน',`<div class="mh"><h2>บัตรของฉัน</h2><button class="x" id="pclose" aria-label="ปิด">${ICON.close}</button></div>
  <h3 id="who-h" class="ph">${ICON.person}ผู้โดยสาร</h3><div class="whogrid" role="radiogroup" aria-labelledby="who-h">`+WHO.map(([k])=>{const[icon,n,off]=WHOART[k];
    return`<label class="opt${PREF.who===k?' on':''}"><input type="radio" class="sr" name="who" value="${k}"${PREF.who===k?' checked':''}>${ICON[icon]}<span class="ot">${n}</span>${off?`<small>${off}</small>`:''}<span class="tick" aria-hidden="true">${ICON.check}</span></label>`;}).join('')+`</div>`+
  PAYGROUPS.map(([h,icon,ids])=>`<h3 class="ph">${ICON[icon]}${h}</h3><div class="wallet">`+ids.map(id=>{const c=CARDS.find(x=>x.id===id),ok=supports(id,PREF.who),on=ok&&!!PREF.cards[id];
    return`<label class="pay${on?' on':''}${ok?'':' no'}"><input type="checkbox" class="sr" data-card="${id}"${on?' checked':''}${ok?'':' disabled'}><span class="art art-${id}" aria-hidden="true"${id==='bts_stored'?rabbitStyle():id==='mrt_card'?mangmoomStyle():''}>${ART[id]}</span><span class="pc"><span class="nm">${c.short}</span><span class="use">${PAYUSE[id].map(([l,n])=>`<i data-l="${l}" style="--c:${PAL[l].ring}">${n}</i>`).join('')}</span></span><span class="tick" aria-hidden="true">${ICON.check}</span><button type="button" class="nope" aria-expanded="false">${ICON.info}ใช้ไม่ได้</button><span class="why" role="status"></span></label>`;}).join('')+`</div>`).join('')+
  `  <details class="how"><summary>ราคาคิดอย่างไร${ICON.chev}</summary><ul class="about"><li><b>Rabbit</b> ราคา “เติมเงิน” จากเว็บ BTS ตามประเภทผู้โดยสาร (สีบัตร: ส้ม บุคคลทั่วไป · เขียว นักเรียน · ม่วง ผู้สูงอายุ)</li><li><b>บัตร MRT EMV (แมงมุม EMV)</b> ราคา “บัตรโดยสาร” จากเว็บ BEM ตามประเภทผู้โดยสาร (MRT เลิกใช้บัตร MRT แบบเดิมตั้งแต่ 1 มิ.ย. 2569)</li><li><b>บัตรเครดิต / เดบิต</b> ราคาบุคคลทั่วไป ใช้ได้กับ MRT สายสีชมพู และสายสีเหลือง ส่วนสายสีเขียวและสีทองเริ่มรับ 1 ม.ค. 2570</li><li><b>สายสีแดง / แอร์พอร์ต เรล ลิงก์</b> ราคาจากตารางค่าโดยสาร ซึ่งมีแต่ราคาปกติ จึงใช้กับผู้โดยสารทุกประเภท</li><li><b>BRT</b> 15 บาทตลอดสาย นักเรียน นักศึกษา และผู้สูงอายุที่ใช้บัตร Rabbit จ่าย 11 บาท</li></ul></details>
  <p class="credit">© 2026 <a href="https://github.com/thanakorn-official" target="_blank" rel="noopener">thanakorn-official</a> · สงวนลิขสิทธิ์</p>
  <div class="mfoot"><button class="btn primary" id="pdone">เสร็จ</button></div>`);
  // update in place, so keyboard focus stays on the option just changed
  const sync=()=>{mbox.querySelectorAll('.pay').forEach(l=>{const i=l.querySelector('input'),ok=supports(i.dataset.card,PREF.who);i.disabled=!ok;i.checked=ok&&!!PREF.cards[i.dataset.card];l.classList.toggle('no',!ok);l.classList.remove('asked');l.querySelector('.why').textContent='';l.querySelector('.nope').setAttribute('aria-expanded','false');});
    mbox.querySelectorAll('.opt,.pay').forEach(l=>l.classList.toggle('on',l.querySelector('input').checked));};
  mbox.querySelectorAll('input[name=who]').forEach(i=>i.onchange=()=>{PREF.who=i.value;savePref();sync();render();
    const rb=mbox.querySelector('.art-bts_stored'),rp=payColor(CARDS[0]);rb.style.setProperty('--rb',rp.ring);rb.style.setProperty('--rbo',rp.on);rb.dataset.kind=RKIND[PREF.who]||'ADULT';
    const mm=mbox.querySelector('.art-mrt_card'),mp=payColor(CARDS[2]);mm.style.setProperty('--mm',mp.ring);mm.dataset.kind=PREF.who;});
  // a tap on one that cannot be pressed says why; another tap puts it away
  mbox.querySelectorAll('.pay').forEach(l=>l.addEventListener('click',e=>{
    if(!l.classList.contains('no'))return; e.preventDefault();
    const on=l.classList.toggle('asked'); l.querySelector('.why').textContent=on?WHY[l.querySelector('input').dataset.card]:'';
    l.querySelector('.nope').setAttribute('aria-expanded',String(on));
  }));
  mbox.querySelectorAll('input[data-card]').forEach(i=>i.onchange=()=>{PREF.cards[i.dataset.card]=i.checked;savePref();sync();render();});
  $('#pdone').onclick=closeModal; $('#pclose').onclick=closeModal;
}
// line colours change with the theme, also while the dialog is open
theme.on(()=>mbox.querySelectorAll('.use i').forEach(i=>i.style.setProperty('--c',PAL[i.dataset.l].ring)));
modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});
$('#prefbtn').onclick=openPref;
$('#aboutbtn').innerHTML=ICON.info; $('#aboutbtn').onclick=()=>{setMenu(false);openAbout();};
$('#stbtn').innerHTML=ICON.train; $('#stbtn').onclick=()=>{setMenu(false);openStations();};
updateAnnouncementDot();$('#newsbtn').onclick=openFareAnnouncement;
setTimeout(offerPoster,400);
/* the menu (cards, theme): opens beside its button; a tap elsewhere or Escape closes it */
const menu=$('#menu'), menubtn=$('#menubtn');
// the menu has two pages: the menu (settings, about, news, download) and the settings (cards, theme, language)
let menuPage='menu';
function layoutMenu(){
  let i=0;
  $('#mitems').querySelectorAll(':scope>*').forEach(el=>{
    const here=el.dataset.in==='both'||el.dataset.in===menuPage;
    el.classList.toggle('off',!here);
    if(here&&!el.hidden)el.style.setProperty('--i',i++);
  });
  $('#setbtn').setAttribute('aria-pressed',String(menuPage==='set'));
}
function setMenu(open,fromPop=false){if(!open&&menuPage!=='menu'){menuPage='menu';layoutMenu();}menu.classList.toggle('open',open);menubtn.setAttribute('aria-expanded',String(open));$('#mitems').inert=!open;}
$('#setbtn').innerHTML=ICON.sliders; $('#langbtn').innerHTML=ICON.globe;
$('#setbtn').onclick=()=>{menuPage=menuPage==='set'?'menu':'set';layoutMenu();const m=$('#mitems');m.classList.remove('swap');void m.offsetWidth;m.classList.add('swap');};
function paintLang(){const b=$('#langbtn'),en=LANG.get()==='en';
  b.setAttribute('data-label',en?'Language · English':'ภาษา · ไทย'); b.setAttribute('aria-label',en?'Language: English. Switch to Thai':'ภาษา: ไทย กดเพื่อเปลี่ยนเป็นอังกฤษ'); b.removeAttribute('aria-disabled');}
paintLang();
$('#langbtn').onclick=e=>{e.preventDefault();LANG.set(LANG.get()==='en'?'th':'en');};
// a language switch: the map picture follows (like the theme), then everything the app drew with a station name
LANG.on(()=>{
  paintLang(); setMapSrc(theme.dark()); updateTiles(); other=null; idle(()=>{other=new Image();other.src=`map/${mapName(!theme.dark())}.webp`;decoded(other);},{timeout:3000});
  if(ready){drawPins();renderBar();renderAlts();renderSheet(false);if($('#search').classList.contains('open')){const i=$('#sq');if(i)fill(i.value);}}
});
layoutMenu();
const closeMenu=()=>{if(menu.classList.contains('open')){setMenu(false);return true;}return false;};
menubtn.onclick=()=>setMenu(!menu.classList.contains('open'));
menu.addEventListener('click',e=>{if(e.target===menu&&menu.classList.contains('open')){setMenu(false);menubtn.focus();}});   // a tap on the dimmed screen
addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!modal.contains(e.target))closeMenu();},true);
addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(modal.classList.contains('open'))closeModal();else if(SR.classList.contains('open'))closeSearch();else if(closeMenu())menubtn.focus();else closePop();return;}
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'');
  if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!typing&&!modal.classList.contains('open')&&!SR.classList.contains('open')){e.preventDefault();openSearch(!A?'A':'B');}
});
function handleUiBack(){
  if(modal.classList.contains('open')){closeModal();return true;}
  if(SR.classList.contains('open')){closeSearch();return true;}
  if(menu.classList.contains('open')){setMenu(false);return true;}
  if(expanded){toggleExpand();return true;}
  if(!folded){setFolded(true);return true;}
  if(popEl){closePop();return true;}
  return false;
}
if(IS_TAURI&&window.__TAURI__.app&&typeof window.__TAURI__.app.onBackButtonPress==='function'){
  window.__TAURI__.app.onBackButtonPress(({canGoBack})=>{
    if(handleUiBack())return;
    if(canGoBack)history.back();else window.__TAURI__.app.exit(0);
  }).catch(console.error);
}

/* ---------- install as an app, from the menu: Android (and desktop Chrome / Edge) open the browser's own install prompt;
   iOS has no such prompt, so it shows the Share > Add to Home Screen steps ---------- */
const isStandalone=()=>(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let installEvt=null, installing=false;
const canInstall=()=>!IS_TAURI&&!isStandalone()&&(!!installEvt||isIOS||installing);
// the menu's install button, named under it; after "install" it spins until the phone says the app is installed
// (Android builds the app for a while: up to a minute or two)
function showInstall(){
  const b=$('#install'); b.hidden=!canInstall();
  b.classList.toggle('busy',installing);
  b.querySelector('.pct').textContent=installing?'กำลังติดตั้ง':'ติดตั้ง'; b.dataset.label=installing?'กำลังติดตั้ง…':'ดาวน์โหลด'; layoutMenu();
  const say=installing?'กำลังติดตั้งแอป อาจใช้เวลา 1–2 นาที':'ติดตั้งเป็นแอป';
  b.setAttribute('aria-label',say); b.title=say;
}
async function runInstall(){
  const e=installEvt; if(!e||installing)return; installEvt=null; closeModal(); e.prompt();
  const c=await e.userChoice;   // a prompt can be shown once; the browser offers a new one later
  if(c&&c.outcome==='accepted'){installing=true;setTimeout(()=>{installing=false;showInstall();},180000);}
  showInstall();
}
function doInstall(){
  if(installing)return;
  const step=(n,t)=>`<li><span class="is-n" aria-hidden="true">${n}</span><span>${t}</span></li>`;
  const android=`<section class="inst${isIOS?'':' me'}"><h3>${ICON.install}Android <small>Chrome</small></h3>`+
    (installEvt?`<button class="btn primary" id="doinstall">${ICON.install}ติดตั้งเลย</button>`:'')+
    `<ol class="is">${step(1,'แตะ <b>⋮</b> มุมขวาบนของ Chrome')}${step(2,'เลือก <b>ติดตั้งแอป</b> หรือ <b>เพิ่มลงในหน้าจอหลัก</b>')}${step(3,'แตะ <b>ติดตั้ง</b> ไอคอนจะอยู่บนหน้าจอ ใช้ได้แม้ไม่มีเน็ต')}</ol></section>`;
  const iphone=`<section class="inst${isIOS?' me':''}"><h3>${ICON.install}iPhone / iPad <small>Safari</small></h3>`+
    `<ol class="is">${step(1,'แตะ <b>แชร์</b> (สี่เหลี่ยมมีลูกศรชี้ขึ้น) ที่แถบล่าง')}${step(2,'เลื่อนลง แล้วเลือก <b>เพิ่มไปยังหน้าจอโฮม</b>')}${step(3,'แตะ <b>เพิ่ม</b> ไอคอน Next Station จะอยู่บนหน้าจอโฮม เปิดเต็มจอ')}</ol>`+
    `<p class="is-note">ต้องใช้ Safari เท่านั้น ติดตั้งจาก Chrome บน iPhone ไม่ได้</p></section>`;
  openModal('ติดตั้งแอป',`<div class="mh"><h2>ติดตั้งแอป</h2><button class="x" id="iclose" aria-label="ปิด">${ICON.close}</button></div>
   <p class="msub">เปิดเต็มจอเหมือนแอปทั่วไป ใช้ได้แม้ไม่มีเน็ต</p>${isIOS?iphone+android:android+iphone}
   <button class="btn primary" id="idone">เข้าใจแล้ว</button>`);
  $('#idone').onclick=closeModal; $('#iclose').onclick=closeModal;
  const go=$('#doinstall'); if(go)go.onclick=runInstall;
}
$('#install').innerHTML=ICON.install+'<span class="pct" aria-hidden="true"></span>'; $('#install').onclick=doInstall; showInstall();
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;showInstall();});
addEventListener('appinstalled',()=>{installEvt=null;installing=false;showInstall();});

/* ---------- layout bookkeeping ---------- */
function layout(){
  const h=$('#sheet').offsetHeight, root=document.documentElement.style;
  root.setProperty('--sheet-h',(wide()?0:h)+'px'); root.setProperty('--top-h',$('#top').offsetHeight+'px');
  $('#ctl').classList.toggle('hide',!wide()&&innerHeight-h-$('#top').offsetHeight<80);   // no room between the cards and the sheet
  $('#alts').classList.toggle('hide',$('#ctl').classList.contains('hide'));
  if(!mapmsg.hidden)placeMsg();
}
if('ResizeObserver' in window){const ro=new ResizeObserver(layout);ro.observe($('#sheet'));ro.observe($('#top'));}
$('#grab').innerHTML=ICON.chev; $('#zi').innerHTML=ICON.plus; $('#zo').innerHTML=ICON.minus; $('#sx').innerHTML=ICON.back;

/* ---------- start ---------- */
theme.apply();
const homeView=()=>{s=clampS(Math.min(0.55,innerWidth/W*2.2));centerOn(0.5*W,0.52*W);};
homeView();
let restored=false;
try{ // after a reload: same stations, same view
  const sv=JSON.parse(sessionStorage.getItem('fare-state')||'null');
  if(sv){setStops((sv.S||[sv.A,sv.B]).map(i=>ST[i]||null));expanded=!!sv.x;if(sv.v){s=sv.v[0];tx=sv.v[1];ty=sv.v[2];apply();restored=true;}}
}catch(e){}
{ // a link like ?from=N8&to=BL26 opens that trip
  const q=new URLSearchParams(location.search), qa=ST[(q.get('from')||'').toUpperCase()]||null, qb=ST[(q.get('to')||'').toUpperCase()]||null;
  const qv=(q.get('via')||'').split(',').map(x=>ST[x.trim().toUpperCase()]).filter(Boolean).slice(0,MAXSTOPS-2), want=qa&&qb&&qa!==qb?[qa,...qv,qb]:[qa,qb===qa?null:qb];
  if((qa||qb)&&want.map(x=>x&&x.id).join()!==STOPS.map(x=>x&&x.id).join()){setStops(want);expanded=false;restored=false;}
}
ready=true; const firstRender=render(); firstRender.then(()=>{if(!restored){if(A&&B)fitRoute();else if(A||B){const st=A||B;centerOn(CO[st.id][0]*W,CO[st.id][1]*W,0.8);}else homeView();}if(A&&B&&!folded)pushUiBack('sheet');});
/* the opening animation lifts once the first view is drawn and the map picture has arrived (or after 6 s, whatever happens) */
(function(){const sp=$('#splash'); if(!sp||document.documentElement.classList.contains('nosplash')){if(sp)sp.remove();return;}
  const mapIn=new Promise(r=>{if(base.complete&&base.naturalWidth)r();else{base.addEventListener('load',r,{once:true});base.addEventListener('error',r,{once:true});}});
  const minT=UI.reduceMotion()?300:1900;   // long enough to see the logo come together
  Promise.race([Promise.all([mapIn,firstRender]),new Promise(r=>setTimeout(r,6000))])
    .then(()=>setTimeout(()=>{sp.classList.add('out');setTimeout(()=>sp.remove(),500);},Math.max(0,minT-performance.now())));})();
if(!IS_TAURI && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').then(r=>UI.swReload(r)).catch(()=>{});
window.__app={setPref:(w,c)=>{PREF.who=w;if(c)Object.assign(PREF.cards,c);savePref();return render();},pick:(id,sl)=>pick(ST[id],sl),state:()=>({A,B,VIA,s,tx,ty}),tap,
  clear:()=>{setStops([]);expanded=false;return render();},setTheme:t=>theme.set(t),zoomTo:(x,y,z)=>centerOn(x,y,z),isTauri:IS_TAURI};
