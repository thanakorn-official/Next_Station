# MRT fares (Blue + Purple, every card and token type) from https://metro.bemplc.co.th/Fare-Calculation
# usage: python -X utf8 scraper/bem_fares.py   -> data/mrt_stations.json, appends data/mrt_fares.jsonl (resumable)
import urllib.request, re, json, os, time, sys
H={'User-Agent':'Mozilla/5.0'}; B='https://metro.bemplc.co.th/'
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data'); os.makedirs(D,exist_ok=True)
def get(u):
    for k in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=30).read().decode('utf8','ignore')
        except Exception as e: time.sleep(2)
    raise
html=get(B+'Fare-Calculation')
sts=[]; seen=set()
for m in re.finditer(r"station1'\)\.value = '([^']+) \(([A-Z]+\d+)\)'; document\.getElementById\('station1_id'\)\.value = '([^']+)'",html):
    if m.group(3) in seen: continue
    seen.add(m.group(3)); sts.append({'name':m.group(1),'code':m.group(2),'id':m.group(3)})
json.dump(sts,open(os.path.join(D,'mrt_stations.json'),'w',encoding='utf8'),ensure_ascii=False,indent=1)
print(len(sts),'stations')
F=os.path.join(D,'mrt_fares.jsonl')
done=set()
if os.path.exists(F):
    for l in open(F,encoding='utf8'):
        j=json.loads(l); done.add((j['from'],j['to']))
def text(h):
    h=re.sub(r'<script.*?</script>|<style.*?</style>','',h,flags=re.S); h=re.sub(r'<[^>]+>','|',h); return re.sub(r'[\s|]+',' ',h)
def val(s): return None if s.strip()=='-' else int(s)
def fare(a,z):
    q='Fare-Calculation-Submit.aspx?s1=%s&s2=%s&t=1&d=09-12-2026&h=12&m=00&b=1'%(a['id'].replace('|','%7C'),z['id'].replace('|','%7C'))
    u=re.search(r"URL=([^']+)",get(B+q)).group(1)
    t=text(get(B+u))
    m=re.search(r'บัตรโดยสาร \(บาท\) ([\d-]+) บาท ([\d-]+) บาท ([\d-]+) บาท ([\d-]+) บาท เหรียญโดยสาร \(บาท\) ([\d-]+) บาท ([\d-]+) บาท ([\d-]+) บาท ([\d-]+) บาท',t)
    if not m: raise ValueError('parse')
    v=[val(x) for x in m.groups()]
    r=re.search(r'เส้นทางที่ 1 เปลี่ยนขบวน ([\d-]+) ครั้ง / เวลาโดยประมาณ (\d+) นาที / จำนวนสถานี (\d+)',t)
    return {'from':a['code'],'to':z['code'],
      'card':{'adult':v[0],'student':v[1],'senior':v[2],'child':v[3]},
      'token':{'adult':v[4],'student':v[5],'senior':v[6],'child':v[7]},
      'transfers':None if not r or r.group(1)=='-' else int(r.group(1)) ,'mins':int(r.group(2)) if r else None,'stops':int(r.group(3)) if r else None}
n=0
with open(F,'a',encoding='utf8') as out:
    for i in range(len(sts)):
        for j in range(i+1,len(sts)):
            a,z=sts[i],sts[j]
            if (a['code'],z['code']) in done: continue
            try: out.write(json.dumps(fare(a,z),ensure_ascii=False)+'\n'); out.flush(); n+=1
            except Exception as e: print('FAIL',a['code'],z['code'],e)
            time.sleep(0.4)
            if n%100==0: print(n,flush=True)
print('done',n)
# remember the day the MRT prices were collected (tools/build_data.py puts it in the app)
if n:
    S=os.path.join(D,'scraped.json'); meta=json.load(open(S,encoding='utf8')) if os.path.exists(S) else {}
    meta['mrt']=time.strftime('%Y-%m-%d'); open(S,'w',encoding='utf8').write(json.dumps(meta)+'\n')
