// Fare + route + card-price logic, shared by the web page and node (reference for the Rust port in tauri/fare-core).
// Needs route.js (createRouter). Same input/output shapes as the Rust `plan` command.
(function(root){
const W=1932;
function createCore(D,CO,createRouter){
  createRouter=createRouter||root.createRouter;
  const ST={}; D.stations.forEach(s=>ST[s.id]=s);
  const ROUTER=createRouter(D.stations.map(x=>x.id),CO);
  const add=(x,y)=>(x==null||y==null)?null:x+y;
  function btsFare(a,b){if(a===b)return{adult:0,student:0,senior:0,child:null,single:0,mins:0,stops:0};const r=D.bts[a+'|'+b]||D.bts[b+'|'+a];if(!r)return null;return{single:r[0],student:r[1],adult:r[2],senior:r[3],child:null,mins:r[4],stops:r[5],transfers:r[6]};}
  function mrtFare(a,b){if(a===b)return{adult:0,student:0,senior:0,child:0,single:0,mins:0,stops:0};const r=D.mrt[a+'|'+b]||D.mrt[b+'|'+a];if(!r)return null;return{adult:r[0],student:r[1],senior:r[2],child:r[3],single:r[4],tokenBy:{adult:r[4],student:r[5],senior:r[6],child:r[7]},mins:r[8],stops:r[9]};}
  function sum(f1,f2){const o={};for(const k of['adult','student','senior','child','single'])o[k]=add(f1[k],f2[k]);o.mins=add(f1.mins,f2.mins);return o;}
  function fare(aId,bId){
    const a=ST[aId],b=ST[bId];
    if(a.op===b.op){const f=(a.op==='BTS'?btsFare:mrtFare)(aId,bId);return f?{kind:'direct',total:f,legs:[{op:a.op,from:aId,to:bId,f}]}:{kind:'missing'};}
    let best=null;
    for(const[bt,mr,label]of D.interchanges){
      const bs=a.op==='BTS'?aId:bId, ms=a.op==='MRT'?aId:bId;
      const f1=btsFare(bs,bt), f2=mrtFare(mr,ms); if(!f1||!f2)continue;
      const t=sum(f1,f2);
      const legs=a.op==='BTS'?[{op:'BTS',from:aId,to:bt,f:f1},{op:'MRT',from:mr,to:bId,f:f2}]:[{op:'MRT',from:aId,to:mr,f:f2},{op:'BTS',from:bt,to:bId,f:f1}];
      if(!best||t.adult<best.total.adult)best={kind:'cross',total:t,legs,via:label,viaIds:[bt,mr]};
    }
    return best||{kind:'missing'};
  }
  // drawn route; for BTS<->MRT trips it goes through the same interchange the fare was priced on
  function composeRoute(a,b,r){
    const A_=ST[a],B_=ST[b];
    if(A_.op===B_.op)return ROUTER.path(a,b);
    r=r||fare(a,b); if(r.kind!=='cross'||!r.viaIds)return ROUTER.path(a,b);
    const [bt,mr]=r.viaIds; const [x,y]=A_.op==='BTS'?[bt,mr]:[mr,bt];
    const p1=a===x?{legs:[]}:ROUTER.path(a,x), p2=y===b?{legs:[]}:ROUTER.path(y,b); if(!p1||!p2)return ROUTER.path(a,b);
    const P=id=>[CO[id][0]*W,CO[id][1]*W];
    return{legs:[...p1.legs,{walk:true,from:x,to:y,pts:[P(x),P(y)]},...p2.legs]};
  }
  function optionsFor(op,f,pref){
    const o=[],w=pref.who,c=pref.cards;
    if(op==='BTS'){if(c.bts_stored&&f[w]!=null)o.push(['bts_stored',f[w]]);if(c.bts_single&&f.single!=null)o.push(['bts_single',f.single]);}
    else{if(c.mrt_card&&f[w]!=null)o.push(['mrt_card',f[w]]);if(c.mrt_token&&f.tokenBy&&f.tokenBy[w]!=null)o.push(['mrt_token',f.tokenBy[w]]);}
    return o;
  }
  // price for the user's own cards: each operator leg uses the cheapest ticket the user holds
  function priceFor(r,pref){
    const parts=[],missing=[];
    (r.legs||[]).filter(l=>l.from!==l.to).forEach(l=>{
      const o=optionsFor(l.op,l.f,pref); if(!o.length){missing.push(l.op);return;}
      const b=o.reduce((x,y)=>y[1]<x[1]?y:x); parts.push({op:l.op,from:l.from,to:l.to,card:b[0],price:b[1]});
    });
    return{parts,missing,total:missing.length?null:parts.reduce((s,p)=>s+p.price,0)};
  }
  function plan(a,b,pref){
    if(!ST[a]||!ST[b]||a===b)return null;
    const r=fare(a,b);
    return{fare:r,route:composeRoute(a,b,r)||null,price:r.kind==='missing'?null:priceFor(r,pref)};
  }
  return{ST,fare,composeRoute,priceFor,plan};
}
root.createCore=createCore; if(typeof module!=='undefined')module.exports={createCore};
})(typeof window!=='undefined'?window:globalThis);
