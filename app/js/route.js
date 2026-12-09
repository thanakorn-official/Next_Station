// Route finder over the station graph. Works in the browser (window.createRouter) and node (module.exports).
(function(root){
function rng(p,a,b,pad){const o=[];for(let i=a;i<=b;i++)o.push(p+(pad?String(i).padStart(2,'0'):i));return o;}
// Ordered stations of each line (line id -> [codes]). N6 (Sena Ruam) is not open, so it is skipped.
const SEQ={
 '1':[...rng('N',7,24).reverse(),...['N5','N4','N3','N2','N1','CEN'],...rng('E',1,23)],
 '2':['W1','CEN',...rng('S',1,12)],
 '3':['G1','G2','G3'],
 '4':rng('YL',1,23,true),
 '5':rng('PK',1,30,true),
 '5b':['PK10','MT01','MT02'],
 'PP':rng('PP',1,16,true),
 'BLw':[],
 'BLl':rng('BL',1,32,true)                                       // loop: BL01 .. BL32 (BL32 joins BL01 again)
};
SEQ.BLw=['BL01',...rng('BL',33,38,true)];
const LINE_OF={'1':'1','2':'2','3':'3','4':'4','5':'5','5b':'5','PP':'PP','BLw':'BL','BLl':'BL'};
// walking interchanges between separate stations (cost = transfer penalty)
const WALK=[['N17','PK16'],['E15','YL23'],['S7','G1'],['BL10','PP16'],['N8','BL13'],['N9','BL14'],['E4','BL22'],['S2','BL26'],['S12','BL34'],['YL01','BL15'],['PK01','PP11']];
// bend points (map units, 1932 space) so the drawn line follows curves instead of cutting corners
const BEND={'N23|N22':[[1160,97]],'E10|E11':[[1432,1290]],'S6|S7':[[905,1420]],'BL06|BL07':[[520,930]],'BL09|BL10':[[649,800]],'BL12|BL13':[[933,800]],'BL13|BL14':[[933,697]],
 'BL15|BL16':[[1062,697]],'BL18|BL19':[[1194,819]],'BL23|BL24':[[1194,1217]],'BL30|BL31':[[668,1217]],'BL31|BL32':[[606,1284]],
 'PK24|PK25':[[1565,309]],'PK10|MT01':[[597,285]],'PK06|PK07':[[420,309]],'YL20|YL21':[[1597,1497]],'YL09|YL10':[[1597,860]],'YL05|YL06':[[1395,680]]};
const WALKCOST=4;
function createRouter(stationIds,coords){
  const has=new Set(stationIds), adj={};
  const add=(a,b,line,cost)=>{if(!has.has(a)||!has.has(b))return;(adj[a]=adj[a]||[]).push({to:b,line,cost});(adj[b]=adj[b]||[]).push({to:a,line,cost});};
  for(const k in SEQ){const s=SEQ[k];for(let i=0;i+1<s.length;i++)add(s[i],s[i+1],LINE_OF[k],1);}
  add('BL32','BL01','BL',1);
  for(const[a,b]of WALK)add(a,b,null,WALKCOST);
  function path(a,b){
    if(!has.has(a)||!has.has(b)||a===b)return null;
    const dist={},prev={},done=new Set();for(const id of has)dist[id]=Infinity;dist[a]=0;
    while(true){
      let u=null,best=Infinity;for(const id in dist)if(!done.has(id)&&dist[id]<best){best=dist[id];u=id;}
      if(u===null||u===b)break;done.add(u);
      for(const e of adj[u]||[]){const nd=dist[u]+e.cost;if(nd<dist[e.to]){dist[e.to]=nd;prev[e.to]={from:u,line:e.line,walk:e.line===null};}}
    }
    if(!prev[b])return null;
    const nodes=[b],edges=[];let c=b;while(c!==a){const p=prev[c];edges.unshift(p);nodes.unshift(p.from);c=p.from;}
    // legs: consecutive ride edges on the same line; walking edges are transfers
    const P=id=>[coords[id][0]*1932,coords[id][1]*1932];
    const seg=(x,y)=>{const k1=x+'|'+y,k2=y+'|'+x;const m=BEND[k1]?BEND[k1]:BEND[k2]?BEND[k2].slice().reverse():[];return[...m,P(y)];};
    const legs=[];let cur=null;
    edges.forEach((e,i)=>{
      if(e.walk){cur=null;legs.push({walk:true,from:nodes[i],to:nodes[i+1],pts:[P(nodes[i]),P(nodes[i+1])]});return;}
      if(!cur||cur.line!==e.line){cur={line:e.line,from:nodes[i],stops:[nodes[i]],walk:false,pts:[P(nodes[i])]};legs.push(cur);}
      cur.stops.push(nodes[i+1]);cur.to=nodes[i+1];seg(nodes[i],nodes[i+1]).forEach(q=>cur.pts.push(q));
    });
    // drawable polyline (map units) incl. bend points
    const pts=[];
    nodes.forEach((id,i)=>{
      if(i>0){const k1=nodes[i-1]+'|'+id,k2=id+'|'+nodes[i-1];
        if(BEND[k1])BEND[k1].forEach(p=>pts.push(p));else if(BEND[k2])BEND[k2].slice().reverse().forEach(p=>pts.push(p));}
      const c=coords[id];pts.push([c[0]*1932,c[1]*1932]);
    });
    return{nodes,edges,legs,pts,rides:nodes.length-1-legs.filter(l=>l.walk).length,transfers:legs.filter((l,i)=>l.walk||(i>0&&!legs[i-1].walk)).length};
  }
  return{path,adj};
}
root.createRouter=createRouter; if(typeof module!=='undefined')module.exports={createRouter,SEQ};
})(typeof window!=='undefined'?window:globalThis);
