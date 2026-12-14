// Fare + route + card-price logic, shared by the web page and node (reference for the Rust port in tauri/fare-core).
// Needs route.js (createRouter). Same input/output shapes as the Rust `plan` command.
(function(root){
const W=1932;
function createCore(D,CO,createRouter){
  createRouter=createRouter||root.createRouter;
  const ST={}; D.stations.forEach(s=>ST[s.id]=s);
  const ROUTER=createRouter(D.stations.map(x=>x.id),CO,D.track,Object.fromEntries(D.stations.map(x=>[x.id,x.op])));
  const add=(x,y)=>(x==null||y==null)?null:x+y;
  function btsFare(a,b){if(a===b)return{adult:0,student:0,senior:0,child:null,single:0,mins:0,stops:0};const r=D.bts[a+'|'+b]||D.bts[b+'|'+a];if(!r)return null;const f={single:r[0],student:r[1],adult:r[2],senior:r[3],child:null,mins:r[4],stops:r[5],transfers:r[6]};if(r[7])f.est=true;return f;}   // est: the app summed the lines' fares (build_data.py fix_bts)
  function mrtFare(a,b){if(a===b)return{adult:0,student:0,senior:0,child:0,single:0,mins:0,stops:0};const r=D.mrt[a+'|'+b]||D.mrt[b+'|'+a];if(!r)return null;return{adult:r[0],student:r[1],senior:r[2],child:r[3],single:r[4],tokenBy:{adult:r[4],student:r[5],senior:r[6],child:r[7]},mins:r[8],stops:r[9]};}
  // SRT, ARL and BRT tables: [adult, student, senior, child, single, stops] (no travel times)
  function tableFare(t,a,b){if(a===b)return{adult:0,student:0,senior:0,child:0,single:0,mins:0,stops:0};const r=(t||{})[a+'|'+b]||(t||{})[b+'|'+a];if(!r)return null;return{adult:r[0],student:r[1],senior:r[2],child:r[3],single:r[4],mins:null,stops:r[5]};}
  function opFare(op,a,b){
    switch(op){case'BTS':return btsFare(a,b);case'MRT':return mrtFare(a,b);case'SRT':return tableFare(D.srt,a,b);case'ARL':return tableFare(D.arl,a,b);case'BRT':return tableFare(D.brt,a,b);}
    return null;
  }
  function sum(f1,f2){const o={};for(const k of['adult','student','senior','child','single'])o[k]=add(f1[k],f2[k]);o.mins=add(f1.mins,f2.mins);if(f1.est||f2.est)o.est=true;return o;}
  // each interchange can be used both ways: [from station, to station, label]
  const XI=[];for(const[x,y,label]of D.interchanges)XI.push([x,y,label],[y,x,label]);
  // a trip within one operator is that operator's fare; a trip between operators is the sum of each operator's fare,
  // changing at interchanges: two systems, or three with one in between (e.g. BRT -> BTS -> MRT). The way taken is
  // the shortest (stops ridden on each operator's own lines + WALKCOST per walk between systems; a trip within one
  // operator may go out through another system and back when that is shorter), or one at most WALKCOST longer that
  // is cheaper for the passenger (who: adult, student, senior, child or single; their total when it is known, else
  // the adult total, after every known one); then the shorter, then fewer systems, then the order of D.interchanges.
  // how long a part is: stops ridden on the operator's own lines, WALKCOST for each walk between systems
  const DC={};
  const len=(op,x,y)=>{if(x===y)return 0;const k=op+'|'+x;return(DC[k]||(DC[k]=ROUTER.dist(x,[op])))[y];};
  function candidates(aId,bId,who){
    const a=ST[aId],b=ST[bId];
    const cands=[];
    const rank=t=>t[who]!=null?[0,t[who]]:[1,t.adult];
    const consider=(legs,via,viaIds)=>{
      let t=legs[0].f,L=len(legs[0].op,legs[0].from,legs[0].to);
      for(let i=1;i<legs.length;i++){t=sum(t,legs[i].f);L+=ROUTER.WALKCOST+len(legs[i].op,legs[i].from,legs[i].to);}
      // the operator's own fare for a trip on its own lines counts a walk shorter: it is left for a way that is clearly shorter
      if(legs.length===1&&!t.est)L-=ROUTER.WALKCOST;
      if(isFinite(L))cands.push({L,p:rank(t),r:legs.length===1?{kind:'direct',total:t,legs}:{kind:'cross',total:t,legs,via,viaIds}});
    };
    if(a.op===b.op){const f=opFare(a.op,aId,bId);if(f)consider([{op:a.op,from:aId,to:bId,f}]);}
    for(const[x,y,l]of XI){
      if(ST[x].op!==a.op||ST[y].op!==b.op)continue;
      const f1=opFare(a.op,aId,x), f2=opFare(b.op,y,bId); if(!f1||!f2)continue;
      consider([{op:a.op,from:aId,to:x,f:f1},{op:b.op,from:y,to:bId,f:f2}],[l],[x,y]);
    }
    for(const[x1,y1,l1]of XI){
      const m=ST[y1].op; if(ST[x1].op!==a.op||m===b.op)continue;
      const f1=opFare(a.op,aId,x1); if(!f1)continue;
      for(const[x2,y2,l2]of XI){
        if(ST[x2].op!==m||ST[y2].op!==b.op)continue;
        const f2=opFare(m,y1,x2), f3=opFare(b.op,y2,bId); if(!f2||!f3)continue;
        consider([{op:a.op,from:aId,to:x1,f:f1},{op:m,from:y1,to:x2,f:f2},{op:b.op,from:y2,to:bId,f:f3}],[l1,l2],[x1,y1,x2,y2]);
      }
    }
    return cands;
  }
  function fare(aId,bId,who){
    const cands=candidates(aId,bId,who||'adult');
    if(!cands.length)return{kind:'missing'};
    // the shortest way, or one at most a walk longer that costs the passenger less (it takes about as long)
    const min=Math.min(...cands.map(c=>c.L));
    let best=null;
    for(const c of cands){if(c.L>min+ROUTER.WALKCOST)continue;
      if(!best||c.p[0]<best.p[0]||(c.p[0]===best.p[0]&&(c.p[1]<best.p[1]||(c.p[1]===best.p[1]&&c.L<best.L))))best=c;}
    return best.r;
  }
  // drawn route: each operator's part over its own lines (as its length was measured), walking between systems
  function composeRoute(a,b,r){
    r=r||fare(a,b); if(r.kind==='missing')return ROUTER.path(a,b);
    const P=id=>[CO[id][0]*W,CO[id][1]*W], legs=[];
    for(let i=0;i<r.legs.length;i++){
      const l=r.legs[i];
      if(i>0){const p=r.legs[i-1];legs.push({walk:true,from:p.to,to:l.from,pts:[P(p.to),P(l.from)]});}
      if(l.from!==l.to){const q=ROUTER.path(l.from,l.to,[l.op]);if(!q)return ROUTER.path(a,b);legs.push(...q.legs);}
    }
    return{legs};
  }
  // ways to pay one operator's part, as [card id, price]. SRT and ARL: only the normal fare is known, so everyone
  // pays that. BRT: cash, or a Rabbit card (students and seniors pay less with it).
  // A bank card (EMV contactless) pays the adult fare, on MRT and, of the BTS lines, only on Pink and Yellow (a part
  // on one of those must keep to that one line); from 1 Jan 2027 on every BTS line. pref.today: 'YYYY-MM-DD'.
  const EMV_ALL='2027-01-01', CAP_FROM='2027-01-01', CAP_TO='2027-12-31', CAP=45, DAY=40, DAY_STUDENT=30;
  const onLine=(id,l)=>ST[id]&&ST[id].lines.includes(l);
  const emvOk=(op,a,b,today)=>op==='MRT'||(op==='BTS'&&((today||'')>=EMV_ALL||['4','5'].some(l=>onLine(a,l)&&onLine(b,l))));
  function optionsFor(op,f,pref,a,b){
    const o=[],w=pref.who,c=pref.cards;
    if(op==='BTS'){if(c.bts_stored&&f[w]!=null)o.push(['bts_stored',f[w]]);if(c.bts_single&&f.single!=null)o.push(['bts_single',f.single]);}
    else if(op==='MRT'){if(c.mrt_card&&f[w]!=null)o.push(['mrt_card',f[w]]);if(c.mrt_token&&f.tokenBy&&f.tokenBy[w]!=null)o.push(['mrt_token',f.tokenBy[w]]);}
    if(c.emv&&f.adult!=null&&emvOk(op,a,b,pref.today))o.push(['emv',f.adult]);
    else if(op==='BRT'){if(c.bts_stored&&f[w]!=null)o.push(['bts_stored',f[w]]);if(f.single!=null)o.push(['brt_cash',f.single]);}
    else if(op==='SRT'||op==='ARL'){if(f[w]!=null)o.push([op==='SRT'?'srt_fare':'arl_fare',f[w]]);}
    return o;
  }
  // price for the user's own cards: each operator leg uses the cheapest ticket the user holds. If none of their
  // cards works on BTS or MRT, they buy a single ticket (BTS) or a token (MRT) at the station, which anyone can.
  const ANY={bts_stored:false,bts_single:true,mrt_card:false,mrt_token:true};
  function priceFor(r,pref){
    const parts=[],missing=[];
    (r.legs||[]).filter(l=>l.from!==l.to).forEach(l=>{
      let o=optionsFor(l.op,l.f,pref,l.from,l.to); const fallback=!o.length;
      if(fallback)o=optionsFor(l.op,l.f,{who:pref.who,cards:ANY},l.from,l.to);
      if(fallback&&!o.length)o=optionsFor(l.op,l.f,{who:'adult',cards:ANY},l.from,l.to);   // no token for them (students on MRT): the adult one
      if(!o.length){missing.push(l.op);return;}
      const b=o.reduce((x,y)=>y[1]<x[1]?y:x); parts.push({op:l.op,from:l.from,to:l.to,card:b[0],price:b[1],fallback});
    });
    const total=missing.length?null:parts.reduce((s,p)=>s+p.price,0);
    const cap=capFor(r,pref,parts,total), day=dayFor(r,pref,total), pick=pref.cap==='trip'?cap:pref.cap==='day'?day:null;
    const pub=o=>o?{save:o.save,gate:o.gate,net:o.net,refund:o.refund,used:pick===o}:null;
    return pick?{parts:pick.parts,missing:[],total:pick.total,cap:pub(cap),day:pub(day)}:{parts,missing,total,cap:pub(cap),day:pub(day)};
  }
  // The common fare (1 Jan - 31 Dec 2027, Thai nationals with an EMV card registered in Pao Tang, one plan per
  // person): plan 1 caps a trip on every line but BRT at 45 baht, plan 2 caps a whole day on the Red and Purple
  // lines at 40. The gate charges the operators' own fares on the registered card (a Mangmoom EMV card pays MRT by
  // passenger type, any EMV card the adult fare on BTS; SRT and ARL their one fare) and the rest is refunded.
  // What the gate charges on that card, leg by leg; BRT keeps the user's own ticket. null if a fare is missing.
  function emvLegs(r,pref,normal){
    const w=pref.who, parts=[]; let gate=0, other=0;
    for(const l of (r.legs||[]).filter(l=>l.from!==l.to)){
      if(l.op==='BRT'){const p=normal.find(x=>x.op==='BRT'&&x.from===l.from&&x.to===l.to);if(!p)return null;other+=p.price;parts.push(p);continue;}
      let card='emv', v;
      if(l.op==='MRT'){if(pref.cards.mrt_card&&l.f[w]!=null){card='mrt_card';v=l.f[w];}else v=l.f.adult;}
      else if(l.op==='BTS')v=l.f.adult;
      else v=l.f[w];
      if(v==null)return null;
      gate+=v; parts.push({op:l.op,from:l.from,to:l.to,card,price:v,fallback:false});
    }
    return{parts,gate,other};
  }
  const inPeriod=pref=>{const td=pref.today||'';return td>=CAP_FROM&&td<=CAP_TO;};
  // plan 1, offered only when it caps the trip (more than 45 at the gate) and costs less than the user's own cards
  function capFor(r,pref,normal,normalTotal){
    if(!inPeriod(pref)||normalTotal==null)return null;
    const e=emvLegs(r,pref,normal); if(!e||e.gate<=CAP)return null;
    const total=CAP+e.other, save=normalTotal-total;
    return save>0?{save,gate:e.gate,net:CAP,refund:e.gate-CAP,parts:e.parts,total}:null;
  }
  // plan 2, for a trip only on the Red lines (SRT) and the Purple line: this trip costs at most 40, and so does the
  // whole day. Offered when a same-day return costs less than the user's own cards (save is for the return trip).
  function dayFor(r,pref,normalTotal){
    if(!inPeriod(pref)||normalTotal==null)return null;
    const legs=(r.legs||[]).filter(l=>l.from!==l.to);
    if(!legs.length||!legs.every(l=>l.op==='SRT'||(l.op==='MRT'&&onLine(l.from,'PP')&&onLine(l.to,'PP'))))return null;
    const e=emvLegs(r,pref,[]); if(!e)return null;
    const max=pref.who==='student'?DAY_STUDENT:DAY, net=Math.min(e.gate,max), save=2*normalTotal-max;
    return save>0?{save,gate:e.gate,net,refund:e.gate-net,parts:e.parts,total:net}:null;
  }
  function plan(a,b,pref){
    if(!ST[a]||!ST[b]||a===b)return null;
    const r=fare(a,b,pref&&pref.who);
    return{fare:r,route:composeRoute(a,b,r)||null,price:r.kind==='missing'?null:priceFor(r,pref)};
  }
  // the ways to offer between two stations: the shortest first, then the cheapest if that is another one, then one
  // more. Ways much longer than the shortest, or that pass a station twice, are left out.
  function options(a,b,pref){
    if(!ST[a]||!ST[b]||a===b)return[];
    const who=(pref&&pref.who)||'adult', cands=candidates(a,b,who);
    if(!cands.length)return[];
    const min=Math.min(...cands.map(c=>c.L)), seen=new Set(), list=[];
    const cost=o=>o.price.total==null?Infinity:o.price.total;
    for(const c of cands.filter(c=>c.L<=min+3*ROUTER.WALKCOST).sort((x,y)=>x.L-y.L||x.p[0]-y.p[0]||x.p[1]-y.p[1])){
      const route=composeRoute(a,b,c.r); if(!route)continue;
      const stops=[]; route.legs.forEach(l=>(l.walk?[l.from,l.to]:l.stops).forEach(id=>{if(stops[stops.length-1]!==id)stops.push(id);}));
      const key=stops.join(); if(seen.has(key)||new Set(stops).size!==stops.length)continue; seen.add(key);
      list.push({fare:c.r,route,price:priceFor(c.r,pref),L:c.L});
    }
    if(!list.length)return[];
    const first=list[0], cheap=list.reduce((x,y)=>cost(y)<cost(x)?y:x), out=[first];
    if(cheap!==first)out.push(cheap);
    const more=list.find(o=>!out.includes(o)&&(o.L<=min+ROUTER.WALKCOST||cost(o)<=cost(first)));
    if(more)out.push(more);
    const low=Math.min(...out.map(cost));
    out.forEach((o,i)=>{o.short=i===0;o.cheap=cost(o)===low&&(i===0||cost(first)>low);});
    return out;
  }
  return{ST,fare,composeRoute,priceFor,plan,options};
}
root.createCore=createCore; if(typeof module!=='undefined')module.exports={createCore};
})(typeof window!=='undefined'?window:globalThis);
