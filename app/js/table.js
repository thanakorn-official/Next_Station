// The fare table: choose an origin, see the fare to every other station. Prices come from core.js, like the map.
// Loaded after data.js, coords.js, route.js, core.js and ui.js.
const {$,ICON,linePalette,theme,codeBadge,esc,norm,sourceNote}=UI, sn=LANG.nm;
const D=window.DATA, LN=D.lines, CO=window.COORDS, ST={};
D.stations.forEach(s=>ST[s.id]=s);
const CORE=createCore(D,CO);
let PAL={}, origin=null, ready=false;
const code=id=>codeBadge(id,ST[id],PAL);
const match=(s,q)=>!q||norm(s.th).includes(q)||norm(s.en).includes(q)||norm(s.id).includes(q);

/* ---------- which price: the passenger types of a stored-value card, or a single-journey ticket ---------- */
const TYPES=[['adult','ทั่วไป','บุคคลทั่วไป'],['student','นักศึกษา','นักเรียน / นักศึกษา'],['senior','ผู้สูงอายุ','ผู้สูงอายุ'],['child','เด็ก','เด็ก'],['single','เที่ยวเดียว','ตั๋วเที่ยวเดียว / เหรียญ']];
let type='adult';
try{const p=JSON.parse(localStorage.getItem('fare-pref')||'null');if(p&&TYPES.some(t=>t[0]===p.who))type=p.who;}catch(e){}   // start with the map's passenger
const seg=$('#wseg');
function paintSeg(){seg.innerHTML=TYPES.map(([k,n,full])=>`<button role="radio" data-w="${k}" aria-checked="${k===type}" aria-label="${full}" class="${k===type?'on':''}">${n}</button>`).join('');}
seg.onclick=e=>{const b=e.target.closest('[data-w]');if(!b)return;type=b.dataset.w;
  seg.querySelectorAll('[data-w]').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on));});renderTable();};

/* ---------- origin picker: an accessible combobox ---------- */
const oq=$('#oq'), ol=$('#olist'); let act=-1;
const label=s=>`${sn(s)} (${s.id})`;
function listFill(q){
  q=norm(q); const by={};
  D.stations.forEach(s=>{if(match(s,q))(by[s.lines[0]]=by[s.lines[0]]||[]).push(s);});
  act=-1; oq.removeAttribute('aria-activedescendant');
  ol.innerHTML=Object.keys(LN).filter(k=>by[k]).map(k=>`<div role="group" aria-label="${LN[k][0]}"><div class="grp" aria-hidden="true"><i style="background:${PAL[k].ring}"></i>${LN[k][0]}</div>`+
    by[k].map(s=>`<div role="option" class="os" id="o-${s.id}" data-id="${s.id}" aria-selected="false">${code(s.id)}<span><span class="th">${sn(s)}</span>${LANG.alt(s)!==sn(s)?` <span class="${LANG.get()==='en'?'th':'en'}" lang="${LANG.get()==='en'?'th':'en'}">${LANG.alt(s)}</span>`:''}</span></div>`).join('')+'</div>').join('')
    ||`<p class="empty">ไม่พบสถานีที่ชื่อ “${esc(oq.value)}” ลองพิมพ์ชื่อสั้นลง หรือพิมพ์รหัส เช่น N8</p>`;
}
const openList=()=>{ol.hidden=false;oq.setAttribute('aria-expanded','true');};
const closeList=()=>{ol.hidden=true;oq.setAttribute('aria-expanded','false');oq.removeAttribute('aria-activedescendant');act=-1;};
function setAct(i){
  const els=ol.querySelectorAll('[role=option]'); if(!els.length)return;
  act=(i+els.length)%els.length;
  els.forEach((e,j)=>e.setAttribute('aria-selected',String(j===act)));
  oq.setAttribute('aria-activedescendant',els[act].id); els[act].scrollIntoView({block:'nearest'});
}
function chooseOrigin(id,byPointer){
  origin=ST[id]; oq.value=label(origin); closeList(); syncUrl(); renderTable();
  if(byPointer)oq.blur();   // put the phone keyboard away; keyboard users keep their place
}
oq.addEventListener('focus',()=>{oq.select();listFill('');openList();});
oq.addEventListener('input',()=>{listFill(oq.value);openList();});
oq.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(ol.hidden){listFill('');openList();}
    const d=e.key==='ArrowDown'?1:-1; setAct(act<0?(d>0?0:-1):act+d);}
  else if(e.key==='Enter'){e.preventDefault();const els=ol.querySelectorAll('[role=option]'),el=els[act>=0?act:0];if(el&&!ol.hidden)chooseOrigin(el.dataset.id);}
  else if(e.key==='Escape'){if(!ol.hidden){e.preventDefault();closeList();if(origin)oq.value=label(origin);}}
});
oq.addEventListener('blur',()=>setTimeout(()=>{closeList();oq.value=origin?label(origin):'';},150));
ol.addEventListener('mousedown',e=>e.preventDefault());   // keep focus in the input while choosing
ol.addEventListener('click',e=>{const o=e.target.closest('[role=option]');if(o)chooseOrigin(o.dataset.id,true);});

/* ---------- destination filters ---------- */
const lf=$('#lf'); Object.entries(LN).forEach(([k,v])=>lf.insertAdjacentHTML('beforeend',`<option value="${k}">${v[0]}</option>`));
$('#tf').addEventListener('input',()=>renderTable()); lf.addEventListener('change',()=>renderTable());

/* ---------- the table ---------- */
function renderTable(){
  const out=$('#tres'), cnt=$('#tcount');
  if(!origin){cnt.textContent='';out.innerHTML=`<div class="start">${ICON.table}<p>เลือกสถานีต้นทางด้านบน แล้วตารางจะแสดงราคาไปทุกสถานี</p></div>`;return;}
  const q=norm($('#tf').value), L=lf.value, rows=[];
  D.stations.forEach(s=>{if(s.id!==origin.id&&(!L||s.lines.includes(L))&&match(s,q))rows.push([s,CORE.fare(origin.id,s.id,type)]);});   // between systems: the way cheapest for this passenger
  const val=r=>r.total&&r.total[type]!=null?r.total[type]:null, mins=r=>r.total&&r.total.mins!=null?r.total.mins:1e9;
  rows.sort((x,y)=>(val(x[1])??1e9)-(val(y[1])??1e9)||mins(x[1])-mins(y[1]));
  const T=TYPES.find(t=>t[0]===type);
  cnt.textContent=rows.length?`ราคา${T[2]}จาก${sn(origin)} ไป ${rows.length} สถานี เรียงจากถูกไปแพง`:'';
  if(!rows.length){out.innerHTML=`<p class="empty">ไม่พบปลายทางที่ตรงกับ “${esc($('#tf').value)}”</p>`;return;}
  out.innerHTML=`<table><caption class="sr">ค่าโดยสาร${T[2]}จาก${sn(origin)}</caption><thead><tr><th scope="col">ปลายทาง</th><th scope="col">บาท</th><th scope="col">นาที</th></tr></thead><tbody>`+
    rows.map(([s,r])=>{
      const v=val(r), walk=(r.kind==='cross'&&r.legs.every(l=>l.from===l.to))   // joined by a walkway, e.g. Mo Chit <-> Chatuchak Park
        ||(r.kind==='direct'&&r.total.adult===0&&r.total.stops===0);           // or a walk the BTS fare calls free
      const n=r.kind==='cross'?new Set(r.legs.filter(l=>l.from!==l.to).map(l=>l.op)).size:1;   // systems actually ridden
      const tag=n>1?`<span class="tag">รวม ${n} ระบบ</span>`:r.total&&r.total.est&&!walk?'<span class="tag">ราคาคำนวณ</span>':'';
      const dest=`<th scope="row"><span class="dest">${code(s.id)}<a href="index.html?from=${origin.id}&amp;to=${s.id}">${sn(s)}</a>${tag}</span></th>`;
      if(r.kind==='missing')return`<tr>${dest}<td class="na" colspan="2">ยังไม่มีข้อมูล</td></tr>`;
      if(walk)return`<tr>${dest}<td class="na" colspan="2">เดินถึงกัน</td></tr>`;
      return`<tr>${dest}${v==null?'<td class="na">ไม่มี</td>':`<td>${v}</td>`}<td class="min">${r.total.mins??'—'}</td></tr>`;
    }).join('')+'</tbody></table>';
}
function syncUrl(){try{history.replaceState(null,'',origin?`?from=${origin.id}`:location.pathname);}catch(e){}}

/* ---------- start ---------- */
theme.on(d=>{PAL=linePalette(LN,d);if(ready){renderTable();if(!ol.hidden)listFill(oq.value);}});
theme.button($('#themebtn'));
theme.apply();
$('#back').innerHTML=`${ICON.back}<span>แผนที่</span>`;
$('#src').textContent=`${sourceNote(D)} ทั้งสองเว็บไม่ได้แยกราคา Rabbit หรือ EMV ราคา “เติมเงิน” ของ BTS และ “บัตรโดยสาร” ของ MRT คือราคาบัตร BTS ไม่มีราคาเด็กบนหน้าเว็บ ${UI.otherNote} ราคาที่ติดป้าย “รวม 2 ระบบ” หรือ “รวม 3 ระบบ” คือค่าโดยสารของแต่ละระบบบวกกัน เปลี่ยนระบบที่สถานีเชื่อมต่อที่ถูกที่สุดสำหรับผู้โดยสารประเภทที่เลือก ไม่ใช่ราคาที่ผู้ให้บริการประกาศ ราคาที่ติดป้าย “ราคาคำนวณ” คือราคา BTS ที่แอปบวกจากราคาของแต่ละสายเอง เพราะเว็บ BTS ไม่มีราคาคู่นั้น หรือให้ราคาที่ไม่ได้รวมค่าสายสีเหลือง`;
paintSeg();
{const q=(new URLSearchParams(location.search).get('from')||'').toUpperCase(); if(ST[q]){origin=ST[q];oq.value=label(origin);}}
renderTable(); ready=true;
if('serviceWorker' in navigator && location.protocol.startsWith('http') && !(window.__TAURI__&&window.__TAURI__.core)) navigator.serviceWorker.register('sw.js').then(r=>UI.swReload(r)).catch(()=>{});
