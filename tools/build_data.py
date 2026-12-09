# Build the app's data from the scraped files in data/.
# usage: python -X utf8 tools/build_data.py  -> app/js/data.js, then stamps app/sw.js (rerun after scraping or any app change)
import json, os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); D=os.path.join(R,'data')
def rows(f):
    p=os.path.join(D,f); return [json.loads(l) for l in open(p,encoding='utf8') if l.strip()] if os.path.exists(p) else []
LINES={ '1':('สายสุขุมวิท','Sukhumvit Line','#7AB420','BTS'),'2':('สายสีลม','Silom Line','#00796B','BTS'),
 '3':('สายสีทอง','Gold Line','#A88C3D','BTS'),'4':('สายสีเหลือง','Yellow Line','#E6B800','BTS'),'5':('สายสีชมพู','Pink Line','#E26A9B','BTS'),
 'BL':('MRT สายสีน้ำเงิน','MRT Blue Line','#1E4B9C','MRT'),'PP':('MRT สายสีม่วง','MRT Purple Line','#8B3A9C','MRT')}
stations={}  # id -> dict
for l in json.load(open(os.path.join(D,'bts_stations.json'),encoding='utf8')):
    for s in l['stations']:
        th,_,en=s['name'].partition('|')
        st=stations.setdefault(s['key'],{'id':s['key'],'th':th.strip(),'en':en.strip(),'lines':[],'op':'BTS'})
        if l['id'] not in st['lines']: st['lines'].append(l['id'])
for s in json.load(open(os.path.join(D,'mrt_stations.json'),encoding='utf8')):
    stations[s['code']]={'id':s['code'],'th':s['name'],'en':'','lines':[s['code'][:2]],'op':'MRT'}
bts={}
for r in rows('bts_fares.jsonl'):
    d={x['en']:x['baht'] for x in r['fares']}
    bts[r['from']+'|'+r['to']]=[d['Single Journey Card'],d['Stored-Value Pass For Student'],d['Stored-Value Pass For Adult'],d['Stored-Value Pass For Senior'],r['mins'],r['stops'],r['transfers']]
mrt={}
for r in rows('mrt_fares.jsonl'):
    c,t=r['card'],r['token']
    mrt[r['from']+'|'+r['to']]=[c['adult'],c['student'],c['senior'],c['child'],t['adult'],t['student'],t['senior'],t['child'],r['mins'],r['stops']]
# the day each operator's prices were collected; the scrapers write data/scraped.json when they finish
updated=json.load(open(os.path.join(D,'scraped.json'),encoding='utf8')) if os.path.exists(os.path.join(D,'scraped.json')) else {}
data={'lines':LINES,'stations':list(stations.values()),'bts':bts,'mrt':mrt,'updated':updated,
 # BTS<->MRT walking interchanges (assembled from general knowledge, NOT scraped - verify)
 'interchanges':[['N8','BL13','หมอชิต ↔ สวนจตุจักร'],['N9','BL14','ห้าแยกลาดพร้าว ↔ พหลโยธิน'],['E4','BL22','อโศก ↔ สุขุมวิท'],['S2','BL26','ศาลาแดง ↔ สีลม'],['S12','BL34','บางหว้า ↔ บางหว้า'],['YL01','BL15','ลาดพร้าว (เหลือง) ↔ ลาดพร้าว (น้ำเงิน)'],['PK01','PP11','ศูนย์ราชการนนทบุรี (ชมพู) ↔ ศูนย์ราชการนนทบุรี (ม่วง)']]}
open(os.path.join(R,'app','js','data.js'),'w',encoding='utf8').write('window.DATA='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';')
print(len(stations),'stations',len(bts),'bts pairs',len(mrt),'mrt pairs')

# bump the service-worker cache version (a hash of every app file) so installed web apps pick up the change
def stamp_sw():
    import hashlib, re
    app=os.path.join(R,'app'); h=hashlib.sha1()
    for d,_,fs in sorted(os.walk(app)):
        for f in sorted(fs):
            p=os.path.join(d,f)
            if os.path.relpath(p,app)=='sw.js': continue
            h.update(os.path.relpath(p,app).replace(os.sep,'/').encode()); h.update(open(p,'rb').read())
    sw=os.path.join(app,'sw.js'); t=open(sw,encoding='utf8').read()
    t=re.sub(r"const V='fare-[^']*';","const V='fare-%s';"%h.hexdigest()[:10],t)
    open(sw,'w',encoding='utf8').write(t)
    print('sw cache version', h.hexdigest()[:10])
stamp_sw()
