# Check the MRT fares the app uses against https://metro.bemplc.co.th/Fare-Calculation, live, for today's date.
# usage: python -X utf8 tools/verify_mrt.py            every pair in data/mrt_fares.jsonl
#        python -X utf8 tools/verify_mrt.py BL12>BL15  the pairs named
# -> tools/out/verify_mrt.json, and prints each pair whose card or token fares differ from data/mrt_fares.jsonl
import urllib.request, re, json, os, time, sys
H={'User-Agent':'Mozilla/5.0'}; B='https://metro.bemplc.co.th/'
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); D=os.path.join(R,'data'); O=os.path.join(R,'tools','out'); os.makedirs(O,exist_ok=True)
def get(u):
    for k in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=30).read().decode('utf8','ignore')
        except Exception: time.sleep(2)
    raise IOError('no answer: '+u)
def text(h):
    h=re.sub(r'<script.*?</script>|<style.*?</style>','',h,flags=re.S); h=re.sub(r'<[^>]+>','|',h); return re.sub(r'[\s|]+',' ',h)
def val(s): return None if s.strip()=='-' else int(s)
ids={s['code']:s for s in json.load(open(os.path.join(D,'mrt_stations.json'),encoding='utf8'))}
today=time.strftime('%d-%m-%Y')
def fare(a,z):   # as scraper/bem_fares.py
    q='Fare-Calculation-Submit.aspx?s1=%s&s2=%s&t=1&d=%s&h=12&m=00&b=1'%(a['id'].replace('|','%7C'),z['id'].replace('|','%7C'),today)
    u=re.search(r"URL=([^']+)",get(B+q)).group(1)
    t=text(get(B+u))
    m=re.search(r'บัตรโดยสาร \(บาท\) ([\d-]+) บาท ([\d-]+) บาท ([\d-]+) บาท ([\d-]+) บาท เหรียญโดยสาร \(บาท\) ([\d-]+) บาท ([\d-]+) บาท ([\d-]+) บาท ([\d-]+) บาท',t)
    if not m: raise ValueError('parse')
    v=[val(x) for x in m.groups()]
    return {'card':{'adult':v[0],'student':v[1],'senior':v[2],'child':v[3]},'token':{'adult':v[4],'student':v[5],'senior':v[6],'child':v[7]}}
saved={}
for l in open(os.path.join(D,'mrt_fares.jsonl'),encoding='utf8'):
    if l.strip(): j=json.loads(l); saved[(j['from'],j['to'])]=j
pairs=[tuple(x.split('>')) for x in sys.argv[1:]] or list(saved)
diffs=[]; failed=[]; ok=0; t0=time.time()
for n,(a,z) in enumerate(pairs,1):
    try: r=fare(ids[a],ids[z])
    except Exception as e: failed.append(a+'>'+z); continue
    s=saved.get((a,z)) or saved.get((z,a))
    if not s or s['card']!=r['card'] or s['token']!=r['token']:
        diffs.append({'pair':a+'>'+z,'site':r,'data':{'card':s['card'],'token':s['token']} if s else None}); print('DIFF',a+'>'+z,'site',r,'data',s and {'card':s['card'],'token':s['token']},flush=True)
    else: ok+=1
    if n%100==0: print(n,'/',len(pairs),'checked,',len(diffs),'differ,',int(time.time()-t0),'s',flush=True)
    time.sleep(0.4)
json.dump({'checked':time.strftime('%Y-%m-%d %H:%M'),'date_asked':today,'same':ok,'diffs':diffs,'failed':failed},open(os.path.join(O,'verify_mrt.json'),'w',encoding='utf8'),ensure_ascii=False,indent=1)
print('checked',ok+len(diffs),'of',len(pairs),':',len(diffs),'differ from the data,',len(failed),'could not be read',' '.join(failed))
