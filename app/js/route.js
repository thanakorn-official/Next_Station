// Route finder over the station graph. Works in the browser (window.createRouter) and node (module.exports).
(function(root){
function rng(p,a,b,pad){const o=[];for(let i=a;i<=b;i++)o.push(p+(pad?String(i).padStart(2,'0'):i));return o;}
// Ordered stations of each line (line id -> [codes]). N6 (Sena Ruam) is not open, so it is skipped;
// so are Rama VI Bridge and Bang Kruai (RW03, RW04) on the SRT Light Red Line.
const SEQ={
 '1':[...rng('N',7,24).reverse(),...['N5','N4','N3','N2','N1','CEN'],...rng('E',1,23)],
 '2':['W1','CEN',...rng('S',1,12)],
 '3':['G1','G2','G3'],
 '4':rng('YL',1,23,true),
 '5':rng('PK',1,30,true),
 '5b':['PK10','MT01','MT02'],
 'PP':rng('PP',1,16,true),
 'BLw':[],
 'BLl':rng('BL',1,32,true),                                      // loop: BL01 .. BL32 (BL32 joins BL01 again)
 'RN':rng('RN',1,10,true),                                       // SRT Dark Red: Krung Thep Aphiwat .. Rangsit
 'RW':['RN01','RW02','RW05','RW06'],                             // SRT Light Red: Krung Thep Aphiwat .. Taling Chan
 'ARL':rng('A',1,8),                                             // Airport Rail Link: Suvarnabhumi .. Phaya Thai
 'BRT':rng('BRT',1,14,true)                                      // BRT: Sathorn .. Ratchaphruek
};
SEQ.BLw=['BL01',...rng('BL',33,38,true)];
root.LINESEQ=SEQ;
const LINE_OF={'1':'1','2':'2','3':'3','4':'4','5':'5','5b':'5','PP':'PP','BLw':'BL','BLl':'BL','RN':'RN','RW':'RW','ARL':'ARL','BRT':'BRT'};
// walking interchanges between separate stations (cost = transfer penalty)
const WALK=[['N17','PK16'],['E15','YL23'],['S7','G1'],['BL10','PP16'],['N8','BL13'],['N9','BL14'],['E4','BL22'],['S2','BL26'],['S12','BL34'],['YL01','BL15'],['PK01','PP11'],
  ['RN01','BL11'],['RW02','PP15'],['RN06','PK14'],['A8','N2'],['A6','BL21'],['A4','YL11'],['BRT01','S3'],['BRT14','S10']];
const WALKCOST=4;
// track: "A|B" -> the map's track between neighbouring stations (map units, 1932 space; data.track from tools/track.py),
// so a drawn route follows the line on the map instead of cutting corners
// ops: station -> operator, so path(a,b,allowed) can keep to the operators a fare was priced over
function createRouter(stationIds,coords,track,ops){
  track=track||{}; ops=ops||{};
  const has=new Set(stationIds), adj={};
  const add=(a,b,line,cost)=>{if(!has.has(a)||!has.has(b))return;(adj[a]=adj[a]||[]).push({to:b,line,cost});(adj[b]=adj[b]||[]).push({to:a,line,cost});};
  for(const k in SEQ){const s=SEQ[k];for(let i=0;i+1<s.length;i++)add(s[i],s[i+1],LINE_OF[k],1);}
  add('BL32','BL01','BL',1);
  for(const[a,b]of WALK)add(a,b,null,WALKCOST);
  // cheapest path from a to b; with allowed (a list of operators), only through those operators' stations
  function path(a,b,allowed){
    if(!has.has(a)||!has.has(b)||a===b)return null;
    const dist={},prev={},done=new Set();for(const id of has)dist[id]=Infinity;dist[a]=0;
    while(true){
      let u=null,best=Infinity;for(const id in dist)if(!done.has(id)&&dist[id]<best){best=dist[id];u=id;}
      if(u===null||u===b)break;done.add(u);
      for(const e of adj[u]||[]){if(allowed&&!allowed.includes(ops[e.to]))continue;
        const nd=dist[u]+e.cost;if(nd<dist[e.to]){dist[e.to]=nd;prev[e.to]={from:u,line:e.line,walk:e.line===null};}}
    }
    if(!prev[b])return null;
    const nodes=[b],edges=[];let c=b;while(c!==a){const p=prev[c];edges.unshift(p);nodes.unshift(p.from);c=p.from;}
    // legs: consecutive ride edges on the same line; walking edges are transfers
    const P=id=>[coords[id][0]*1932,coords[id][1]*1932];
    const seg=(x,y)=>{const k1=x+'|'+y,k2=y+'|'+x;const m=track[k1]?track[k1]:track[k2]?track[k2].slice().reverse():[];return[...m,P(y)];};
    const legs=[];let cur=null;
    edges.forEach((e,i)=>{
      if(e.walk){cur=null;legs.push({walk:true,from:nodes[i],to:nodes[i+1],pts:[P(nodes[i]),P(nodes[i+1])]});return;}
      if(!cur||cur.line!==e.line){cur={line:e.line,from:nodes[i],stops:[nodes[i]],walk:false,pts:[P(nodes[i])]};legs.push(cur);}
      cur.stops.push(nodes[i+1]);cur.to=nodes[i+1];seg(nodes[i],nodes[i+1]).forEach(q=>cur.pts.push(q));
    });
    // drawable polyline (map units) along the track
    const pts=[];
    nodes.forEach((id,i)=>{
      if(i>0){const k1=nodes[i-1]+'|'+id,k2=id+'|'+nodes[i-1];
        if(track[k1])track[k1].forEach(p=>pts.push(p));else if(track[k2])track[k2].slice().reverse().forEach(p=>pts.push(p));}
      const c=coords[id];pts.push([c[0]*1932,c[1]*1932]);
    });
    return{nodes,edges,legs,pts,rides:nodes.length-1-legs.filter(l=>l.walk).length,transfers:legs.filter((l,i)=>l.walk||(i>0&&!legs[i-1].walk)).length};
  }
  // distance (rides + WALKCOST per walk) from a to every station, keeping to the allowed operators' stations
  function dist(a,allowed){
    const d={},done=new Set();for(const id of has)d[id]=Infinity;if(!has.has(a))return d;d[a]=0;
    while(true){
      let u=null,best=Infinity;for(const id in d)if(!done.has(id)&&d[id]<best){best=d[id];u=id;}
      if(u===null)break;done.add(u);
      for(const e of adj[u]||[]){if(allowed&&!allowed.includes(ops[e.to]))continue;const nd=d[u]+e.cost;if(nd<d[e.to])d[e.to]=nd;}
    }
    return d;
  }
  return{path,dist,adj,WALKCOST};
}
root.createRouter=createRouter; if(typeof module!=='undefined')module.exports={createRouter,SEQ};
})(typeof window!=='undefined'?window:globalThis);
