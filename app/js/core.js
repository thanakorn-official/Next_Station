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
  // changing at interchanges: two systems, or three with one in between (e.g. BRT -> BTS -> MRT). The way that is
  // cheapest for the passenger (who: adult, student, senior, child or single; their total when it is known, else the
  // adult total, after every known one) wins; on a tie, fewer systems, then the order of D.interchanges.
  function fare(aId,bId,who){
    const a=ST[aId],b=ST[bId]; who=who||'adult';
    let best=null;
    const rank=t=>t[who]!=null?[0,t[who]]:[1,t.adult];
    const less=(k,j)=>k[0]<j[0]||(k[0]===j[0]&&k[1]<j[1]);
    const consider=(legs,via,viaIds)=>{let t=legs[0].f;for(let i=1;i<legs.length;i++)t=sum(t,legs[i].f);
      const k=rank(t);if(!best||less(k,best.k))best={k,r:{kind:'cross',total:t,legs,via,viaIds}};};
    const same=a.op===b.op;
    if(same){   // within one operator: its own fare, as the operator gives it
      const f=opFare(a.op,aId,bId), direct=f?{kind:'direct',total:f,legs:[{op:a.op,from:aId,to:bId,f}]}:null;
      if(direct&&!f.est)return direct;
      // a fare the app had to work out (the site's own left a part out): the operator's planner may send the trip out
      // through another system and back, e.g. Mo Chit -> Lat Phrao (Yellow) by BTS to Ha Yaek Lat Phrao, MRT Phahon
      // Yothin -> Lat Phrao, then the Yellow Line; the cheaper of the two counts, the operator's own on a tie
      for(const[x1,y1,l1]of XI){
        const m=ST[y1].op; if(ST[x1].op!==a.op||m===a.op)continue;
        const f1=opFare(a.op,aId,x1); if(!f1)continue;
        for(const[x2,y2,l2]of XI){
          if(ST[x2].op!==m||ST[y2].op!==b.op)continue;
          const f2=opFare(m,y1,x2), f3=opFare(b.op,y2,bId); if(!f2||!f3)continue;
          consider([{op:a.op,from:aId,to:x1,f:f1},{op:m,from:y1,to:x2,f:f2},{op:b.op,from:y2,to:bId,f:f3}],[l1,l2],[x1,y1,x2,y2]);
        }
      }
      if(direct&&(!best||!less(best.k,rank(direct.total))))return direct;
      return best?best.r:{kind:'missing'};
    }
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
    return best?best.r:{kind:'missing'};
  }
  // the operators a fare's route may pass through: BTS and BEM price their trips over the BTS + MRT network (BTS's
  // Sukhumvit <-> Yellow trips count the MRT stop Phahon Yothin - Lat Phrao); SRT, ARL and BRT over their own lines
  const NET={BTS:['BTS','MRT'],MRT:['BTS','MRT'],SRT:['SRT'],ARL:['ARL'],BRT:['BRT']};
  // drawn route: each operator's part over its own network, through the interchanges the fare was priced on
  function composeRoute(a,b,r){
    const A_=ST[a],B_=ST[b];
    if(A_.op===B_.op)return ROUTER.path(a,b,NET[A_.op]);
    r=r||fare(a,b); if(r.kind!=='cross')return ROUTER.path(a,b);
    const P=id=>[CO[id][0]*W,CO[id][1]*W], legs=[];
    for(let i=0;i<r.legs.length;i++){
      const l=r.legs[i];
      if(i>0){const p=r.legs[i-1];legs.push({walk:true,from:p.to,to:l.from,pts:[P(p.to),P(l.from)]});}
      if(l.from!==l.to){const q=ROUTER.path(l.from,l.to,NET[l.op]);if(!q)return ROUTER.path(a,b);legs.push(...q.legs);}
    }
    return{legs};
  }
  // ways to pay one operator's part, as [card id, price]. SRT and ARL: only the normal fare is known, so everyone
  // pays that. BRT: cash, or a Rabbit card (students and seniors pay less with it).
  function optionsFor(op,f,pref){
    const o=[],w=pref.who,c=pref.cards;
    if(op==='BTS'){if(c.bts_stored&&f[w]!=null)o.push(['bts_stored',f[w]]);if(c.bts_single&&f.single!=null)o.push(['bts_single',f.single]);}
    else if(op==='MRT'){if(c.mrt_card&&f[w]!=null)o.push(['mrt_card',f[w]]);if(c.mrt_token&&f.tokenBy&&f.tokenBy[w]!=null)o.push(['mrt_token',f.tokenBy[w]]);}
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
      let o=optionsFor(l.op,l.f,pref); const fallback=!o.length;
      if(fallback)o=optionsFor(l.op,l.f,{who:pref.who,cards:ANY});
      if(fallback&&!o.length)o=optionsFor(l.op,l.f,{who:'adult',cards:ANY});   // no token for them (students on MRT): the adult one
      if(!o.length){missing.push(l.op);return;}
      const b=o.reduce((x,y)=>y[1]<x[1]?y:x); parts.push({op:l.op,from:l.from,to:l.to,card:b[0],price:b[1],fallback});
    });
    return{parts,missing,total:missing.length?null:parts.reduce((s,p)=>s+p.price,0)};
  }
  function plan(a,b,pref){
    if(!ST[a]||!ST[b]||a===b)return null;
    const r=fare(a,b,pref&&pref.who);
    return{fare:r,route:composeRoute(a,b,r)||null,price:r.kind==='missing'?null:priceFor(r,pref)};
  }
  return{ST,fare,composeRoute,priceFor,plan};
}
root.createCore=createCore; if(typeof module!=='undefined')module.exports={createCore};
})(typeof window!=='undefined'?window:globalThis);
