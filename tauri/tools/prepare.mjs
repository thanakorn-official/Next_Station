// 1) copy the web app (../app) into www/ for Tauri  2) write fare-core/data/app_data.json for the Rust core
import fs from 'fs'; import path from 'path'; import {fileURLToPath} from 'url';
const here=path.dirname(fileURLToPath(import.meta.url)), root=path.join(here,'..'), app=path.join(root,'..','app');
const www=path.join(root,'www'); fs.rmSync(www,{recursive:true,force:true}); fs.mkdirSync(www);
for (const f of ['index.html','table.html','data.js','coords.js','route.js','core.js','map.jpg','manifest.webmanifest','icon-192.png','icon-512.png']) fs.copyFileSync(path.join(app,f),path.join(www,f));
const strip=(f,name)=>JSON.parse(fs.readFileSync(path.join(app,f),'utf8').trim().replace(new RegExp('^window\\.'+name+'='),'').replace(/;$/,''));
const D=strip('data.js','DATA'); D.coords=strip('coords.js','COORDS');
fs.writeFileSync(path.join(root,'fare-core','data','app_data.json'),JSON.stringify(D));
console.log(`www ready · app_data.json: ${D.stations.length} stations, ${Object.keys(D.bts).length} BTS + ${Object.keys(D.mrt).length} MRT pairs`);
