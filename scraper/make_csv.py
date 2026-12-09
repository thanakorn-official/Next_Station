# usage: python -I scraper/make_csv.py  -> data/csv/mrt_fares.csv, data/csv/bts_fares.csv (UTF-8 BOM, opens in Excel)
import json, csv, os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data'); O=os.path.join(R,'csv'); os.makedirs(O,exist_ok=True)
def rows(f):
    p=os.path.join(R,f)
    return [json.loads(l) for l in open(p,encoding='utf8') if l.strip()] if os.path.exists(p) else []
# MRT
ms={s['code']:s['name'] for s in json.load(open(os.path.join(R,'mrt_stations.json'),encoding='utf8'))}
with open(os.path.join(O,'mrt_fares.csv'),'w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f)
    w.writerow(['ต้นทาง_รหัส','ต้นทาง','ปลายทาง_รหัส','ปลายทาง','บัตร_บุคคลทั่วไป','บัตร_นักเรียน(ลด10%)','บัตร_ผู้สูงอายุ(ลด50%)','บัตร_เด็ก(ลด50%)','เหรียญ_บุคคลทั่วไป','เหรียญ_นักเรียน','เหรียญ_ผู้สูงอายุ','เหรียญ_เด็ก','จำนวนสถานี','เวลา_นาที'])
    for r in {(r['from'],r['to']):r for r in rows('mrt_fares.jsonl')}.values():
        c,t=r['card'],r['token']
        w.writerow([r['from'],ms.get(r['from']),r['to'],ms.get(r['to']),c['adult'],c['student'],c['senior'],c['child'],t['adult'],t['student'],t['senior'],t['child'],r['stops'],r['mins']])
# BTS: one CSV per line (+ cross-line pairs)
lines=json.load(open(os.path.join(R,'bts_stations.json'),encoding='utf8'))
names={}; 
for l in lines:
    for s_ in l['stations']: names.setdefault(s_['key'],s_['name'])
fn={'1':'sukhumvit','2':'silom','3':'gold','4':'yellow','5':'pink'}
members={l['id']:{x['key'] for x in l['stations']} for l in lines}
order={l['id']:{x['key']:i for i,x in enumerate(l['stations'])} for l in lines}
allr=list({(r['from'],r['to']):r for r in rows('bts_fares.jsonl')}.values())
H=['ต้นทาง_รหัส','ต้นทาง','ปลายทาง_รหัส','ปลายทาง','เที่ยวเดียว','เติมเงิน_นักเรียน','เติมเงิน_บุคคลทั่วไป','เติมเงิน_ผู้สูงอายุ','จำนวนสถานี','เปลี่ยนสาย_ครั้ง','เวลา_นาที']
def line(r):
    d={x['en']:x['baht'] for x in r['fares']}
    return [r['from'],names.get(r['from'],'').split('|')[0].strip(),r['to'],names.get(r['to'],'').split('|')[0].strip(),d.get('Single Journey Card'),d.get('Stored-Value Pass For Student'),d.get('Stored-Value Pass For Adult'),d.get('Stored-Value Pass For Senior'),r['stops'],r['transfers'],r['mins']]
used=set(); 
for l in lines:
    m=members[l['id']]; o=order[l['id']]
    rs=sorted([r for r in allr if r['from'] in m and r['to'] in m],key=lambda r:(o[r['from']],o[r['to']]))
    with open(os.path.join(O,'bts_%s_%s.csv'%(l['id'],fn[l['id']])),'w',newline='',encoding='utf-8-sig') as f:
        w=csv.writer(f); w.writerow(H); [w.writerow(line(r)) for r in rs]
    used|={id(r) for r in rs}
    tot=len(m)*(len(m)-1)//2
    print('BTS',fn[l['id']],len(rs),'/',tot)
rest=[r for r in allr if id(r) not in used]
with open(os.path.join(O,'bts_cross_line.csv'),'w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f); w.writerow(H); [w.writerow(line(r)) for r in rest]
print('cross',len(rest))
