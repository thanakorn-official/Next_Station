# Build the app's data from the scraped files in data/.
# usage: python -X utf8 tools/build_data.py  -> app/js/data.js, then stamps app/sw.js (rerun after scraping or any app change)
import json, os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); D=os.path.join(R,'data')
def rows(f):
    p=os.path.join(D,f); return [json.loads(l) for l in open(p,encoding='utf8') if l.strip()] if os.path.exists(p) else []
# line id -> (Thai name, English name, colour, operator); the colours of the new lines are the map's own
LINES={ '1':('สายสุขุมวิท','Sukhumvit Line','#7AB420','BTS'),'2':('สายสีลม','Silom Line','#00796B','BTS'),
 '3':('สายสีทอง','Gold Line','#A88C3D','BTS'),'4':('สายสีเหลือง','Yellow Line','#E6B800','BTS'),'5':('สายสีชมพู','Pink Line','#E26A9B','BTS'),
 'BL':('MRT สายสีน้ำเงิน','MRT Blue Line','#1E4B9C','MRT'),'PP':('MRT สายสีม่วง','MRT Purple Line','#8B3A9C','MRT'),
 'RN':('SRT สายสีแดงเข้ม','SRT Dark Red Line','#B51412','SRT'),'RW':('SRT สายสีแดงอ่อน','SRT Light Red Line','#B51412','SRT'),
 'ARL':('แอร์พอร์ต เรล ลิงก์','Airport Rail Link','#741632','ARL'),'BRT':('BRT สาทร–ราชพฤกษ์','BRT Sathorn–Ratchaphruek','#DEDC00','BRT')}
stations={}  # id -> dict
for l in json.load(open(os.path.join(D,'bts_stations.json'),encoding='utf8')):
    for s in l['stations']:
        th,_,en=s['name'].partition('|')
        st=stations.setdefault(s['key'],{'id':s['key'],'th':th.strip(),'en':en.strip(),'lines':[],'op':'BTS'})
        if l['id'] not in st['lines']: st['lines'].append(l['id'])
for s in json.load(open(os.path.join(D,'mrt_stations.json'),encoding='utf8')):
    stations[s['code']]={'id':s['code'],'th':s['name'],'en':'','lines':[s['code'][:2]],'op':'MRT'}
bts={}; unpriced=0
for r in rows('bts_fares.jsonl'):
    d={x['en']:x['baht'] for x in r['fares']}
    # the site answers 0 baht for trips its planner sends through the MRT (e.g. N9 -> YL05 goes Ha Yaek Lat Phrao ->
    # MRT Phahon Yothin -> Lat Phrao -> Yellow Line): it does not price the MRT part. That is "no BTS fare", not free.
    if r['from']!=r['to'] and all(x['baht']==0 for x in r['fares']): unpriced+=1; continue
    bts[r['from']+'|'+r['to']]=[d['Single Journey Card'],d['Stored-Value Pass For Student'],d['Stored-Value Pass For Adult'],d['Stored-Value Pass For Senior'],r['mins'],r['stops'],r['transfers']]
# BTS trips between its separately priced lines (Sukhumvit + Silom, Gold, Yellow, Pink) cost the sum of each line's fare,
# changing at the lines' interchanges: the site's own fares for routes through Samrong and Krung Thon Buri are exactly
# these sums. Where the site's fare is missing, or below the cheapest such sum, the app uses that sum instead and marks the
# row as computed (index 7 = 1). The site's planner sends some trips through the MRT (Ha Yaek Lat Phrao N9 <-> Phahon Yothin
# BL14 ... Lat Phrao BL15 <-> Lat Phrao YL01) and then leaves the MRT and often the Yellow Line part out of its fare
# (e.g. YL12 -> N8 17 baht, PK14 -> YL01 0 baht). N9 and YL01 are about 1.5 km apart, not an interchange, so only the
# BTS's own links count here; trips through the MRT are priced by the app (app/js/core.js), the MRT part at MRT fares.
# Its stop counts and minutes are kept for corrected rows; filled rows add up the legs.
def fix_bts():
    G={'1':'main','2':'main','3':'gold','4':'yellow','5':'pink'}; grp={}
    for l in json.load(open(os.path.join(D,'bts_stations.json'),encoding='utf8')):
        for s in l['stations']: grp.setdefault(s['key'],G[l['id']])
    def fa(a,b): return [0]*7 if a==b else (bts.get(a+'|'+b) or bts.get(b+'|'+a))
    links={}
    for g1,g2,p,q in [('main','yellow','E15','YL23'),('main','pink','N17','PK16'),('main','gold','S7','G1')]:
        links.setdefault((g1,g2),[]).append((p,q)); links.setdefault((g2,g1),[]).append((q,p))
    def chains(a,b):
        A,B=grp[a],grp[b]
        if (A,B) in links: return [[(a,p),(q,b)] for p,q in links[(A,B)]]
        return [[(a,p),(q,r),(s,b)] for p,q in links.get((A,'main'),[]) for r,s in links.get(('main',B),[])]
    def best(a,b):   # legs within one line only: the site's fares there are sound
        out=None
        for ch in chains(a,b):
            legs=[fa(x,y) for x,y in ch]
            if any(l is None or l[2] is None for l in legs): continue
            if out is None or sum(l[2] for l in legs)<sum(l[2] for l in out): out=legs
        return out
    fixed=filled=0; ids=list(grp)
    for i,a in enumerate(ids):
        for b in ids[i+1:]:
            if grp[a]==grp[b]: continue
            legs=best(a,b)
            if not legs: continue
            price=[sum(l[k] for l in legs) for k in range(4)]
            for key in (a+'|'+b,b+'|'+a):
                r=bts.get(key)
                if r and r[2]<price[2]: bts[key]=price+r[4:7]+[1]; fixed+=1
            if not (bts.get(a+'|'+b) or bts.get(b+'|'+a)):
                rides=[l for l in legs if l[5]]
                bts[a+'|'+b]=price+[sum(l[4] for l in legs),sum(l[5] for l in legs),sum(l[6] for l in rides)+max(0,len(rides)-1),1]; filled+=1
    print('bts: dropped',unpriced,'site rows of 0 baht (routed through the MRT), corrected',fixed,'rows priced below their lines\' sum, filled',filled,'missing pairs')
fix_bts()
mrt={}
for r in rows('mrt_fares.jsonl'):
    c,t=r['card'],r['token']
    mrt[r['from']+'|'+r['to']]=[c['adult'],c['student'],c['senior'],c['child'],t['adult'],t['student'],t['senior'],t['child'],r['mins'],r['stops']]
# SRT Red, Airport Rail Link and BRT: small fare tables typed in by hand (data/*_fares.json; each file names its source).
# Each becomes "A|B" -> [adult, student, senior, child, single, stops], one entry per pair; a line's stations are
# listed in their order along it, so stops = how far apart they are in that list.
def table(f,op,row):
    t=json.load(open(os.path.join(D,f),encoding='utf8')); ids=[s[0] for s in t['stations']]
    for sid,th,en,ls in t['stations']: stations[sid]={'id':sid,'th':th,'en':en,'lines':ls,'op':op}
    if 'fares' in t:
        F=t['fares']; assert len(F)==len(ids) and all(len(r)==len(ids) for r in F), f
        assert all(F[i][j]==F[j][i] for i in range(len(ids)) for j in range(len(ids))), f+' is not symmetric'
    return {ids[i]+'|'+ids[j]:row(t,i,j)+[j-i] for i in range(len(ids)) for j in range(i+1,len(ids))}
# SRT and ARL tables give the normal fare only: the app charges it to every passenger type and for a single journey
# (the app says so wherever these prices show)
srt=table('srt_fares.json','SRT',lambda t,i,j:[t['fares'][i][j]]*5)
arl=table('arl_fares.json','ARL',lambda t,i,j:[t['fares'][i][j]]*5)
# BRT: one fare for the whole line; students and seniors pay less with a Rabbit card, cash is the flat fare
brt=table('brt_fares.json','BRT',lambda t,i,j:[t['fare']['adult'],t['fare']['rabbit']['student'],t['fare']['rabbit']['senior'],t['fare']['child'],t['fare']['cash']])
# the day each operator's prices were collected; the scrapers write data/scraped.json when they finish
updated=json.load(open(os.path.join(D,'scraped.json'),encoding='utf8')) if os.path.exists(os.path.join(D,'scraped.json')) else {}
# the map's track between neighbouring stations, traced from the PDF by tools/track.py
track=json.load(open(os.path.join(D,'track.json'),encoding='utf8')) if os.path.exists(os.path.join(D,'track.json')) else {}
# walking interchanges between two systems [station, station, label]: a trip from one system to another is priced as
# the sum of each system's fare, changing at one of these (BTS<->MRT assembled from general knowledge, NOT scraped - verify;
# SRT, ARL and BRT from the interchanges drawn on the map)
interchanges=[['N8','BL13','หมอชิต ↔ สวนจตุจักร'],['N9','BL14','ห้าแยกลาดพร้าว ↔ พหลโยธิน'],['E4','BL22','อโศก ↔ สุขุมวิท'],['S2','BL26','ศาลาแดง ↔ สีลม'],['S12','BL34','บางหว้า ↔ บางหว้า'],['YL01','BL15','ลาดพร้าว (เหลือง) ↔ ลาดพร้าว (น้ำเงิน)'],['PK01','PP11','ศูนย์ราชการนนทบุรี (ชมพู) ↔ ศูนย์ราชการนนทบุรี (ม่วง)'],
 ['RN01','BL11','กรุงเทพอภิวัฒน์ ↔ บางซื่อ'],['RW02','PP15','บางซ่อน (แดง) ↔ บางซ่อน (ม่วง)'],['RN06','PK14','หลักสี่ (แดง) ↔ หลักสี่ (ชมพู)'],
 ['A8','N2','พญาไท (แอร์พอร์ต เรล ลิงก์) ↔ พญาไท (BTS)'],['A6','BL21','มักกะสัน ↔ เพชรบุรี'],['A4','YL11','หัวหมาก (แอร์พอร์ต เรล ลิงก์) ↔ หัวหมาก (เหลือง)'],
 ['BRT01','S3','สาทร (BRT) ↔ ช่องนนทรี'],['BRT14','S10','ราชพฤกษ์ ↔ ตลาดพลู']]
for a,b,_ in interchanges: assert a in stations and b in stations and stations[a]['op']!=stations[b]['op'], (a,b)
data={'lines':LINES,'stations':list(stations.values()),'bts':bts,'mrt':mrt,'srt':srt,'arl':arl,'brt':brt,'updated':updated,'track':track,
 'interchanges':interchanges}
open(os.path.join(R,'app','js','data.js'),'w',encoding='utf8').write('window.DATA='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';')
print(len(stations),'stations',len(bts),'bts pairs',len(mrt),'mrt pairs',len(srt),'srt',len(arl),'arl',len(brt),'brt pairs')

# bump the service-worker cache version (a hash of every app file) so installed web apps pick up the change
# and list every app file with a hash of its own, so the worker stores them all (the app then works offline, map
# included) and, on an update, fetches only the files that changed
def stamp_sw():
    import hashlib, re
    app=os.path.join(R,'app'); h=hashlib.sha1(); files={}
    for d,_,fs in sorted(os.walk(app)):
        for f in sorted(fs):
            p=os.path.join(d,f); rel=os.path.relpath(p,app).replace(os.sep,'/')
            if rel=='sw.js': continue
            b=open(p,'rb').read(); h.update(rel.encode()); h.update(b)
            files[rel]=[hashlib.sha1(b).hexdigest()[:10],len(b)]
    sw=os.path.join(app,'sw.js'); t=open(sw,encoding='utf8').read()
    t=re.sub(r"const V='fare-[^']*';","const V='fare-%s';"%h.hexdigest()[:10],t)
    t=re.sub(r"const FILES=.*?;\n","const FILES="+json.dumps(files,separators=(',',':')).replace('\\','\\\\')+";\n",t,count=1,flags=re.S)
    open(sw,'w',encoding='utf8').write(t)
    print('sw cache version', h.hexdigest()[:10])
stamp_sw()
