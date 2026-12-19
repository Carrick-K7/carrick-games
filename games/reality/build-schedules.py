"""Build dated SG schedule snapshot. Run after build-sg, sg-links and build-assignments.
Input directory: LTA bus_service files <service>.xml and stops.xml, LTG
bus<service> pages, SBS sbs95, SG Bus Data firstlast.min.json saved as time.
"""
import re,json,gzip,sys,collections,math,statistics
from pathlib import Path
from lxml import etree as E
from bs4 import BeautifulSoup
from shapely.geometry import LineString,Point
from shapely.ops import substring
src=Path(sys.argv[1])
root=Path(__file__).resolve().parent/'dist'
def read(name):return json.load(gzip.open(root/'sg'/(name+'.bin')))
def js(data):return json.dumps(data,ensure_ascii=False,separators=(',',':'))
def save(name,data):(root/'sg'/(name+'.bin')).write_bytes(gzip.compress(js(data).encode(),mtime=0))
stops,lines=read('transit')
links=read('links')
fleet=json.loads((root/'sg-assignments.js').read_text().split('export const assignments=')[1])
basic=json.loads((src/'time').read_text())
def mins(x):
 x=(x or '').replace(':','')
 if not x.isdigit():return None
 return int(x[:-2])*60+int(x[-2:])
def pair(a,b):
 a,b=mins(a),mins(b)
 if a==None or b==None:return None
 return [a,b+1440 if b<a else b]
def windows(stop):
 return [pair(*(stop.findtext('operatinghours/'+day+'/'+k)for k in ('first','last')))for day in ('weekdays','saturdays','sundays')]
def firstLast(no,stop):
 for item in basic.get(stop,[]):
  n,*values=item.split()
  if n!=no or len(values)!=6:continue
  for j in range(2,6):
   if values[j]=='=':values[j]=values[j-2]
  return [pair(*values[i:i+2]) for i in (0,2,4)]
 return [None]*3
def ranges(s):
 r=list(map(int,re.findall(r'\d+',s)))
 if not r:return None
 return r[:2] if len(r)>1 else r*2
import functools
@functools.cache
def ltg(no):
 f=src/('bus'+no)
 if not f.exists():f=src/('ltg'+no)
 if not f.exists():return [],[],None
 doc=BeautifulSoup(f.read_bytes(),'lxml')
 slots=[]
 for q in doc.select('li,p'):
  if not re.search(r'(Morning|Evening) Peak from ',q.text) or len(q.text)>220:continue
  row=[mins(v) for v in re.findall(r'\d\d:\d\d',' '.join(q.stripped_strings))]
  if row:slots.append(row)
 bands=[];duration=None
 if doc.table:
  for r in doc.table.select('tr'):
   cells=[' '.join(y.stripped_strings) for y in r.select('td,th')]
   if len(cells)<2:continue
   if cells[0]=='Travelling Time':duration=ranges(cells[1])
   if len(cells)!=5:continue
   label=cells[0].lower()
   if '8.30' in cells[1] or '8:30' in cells[1]:
    bands.append([None]*4)
   elif bands:
    k=0 if label.startswith(('weekday','mon')) else 1 if label.startswith('sat') else 2 if label.startswith('sun') else 3 if label.startswith('fri') else None
    if k!=None:bands[-1][k]=[ranges(s) for s in cells[1:]]
 if no=='95':
  table=BeautifulSoup((src/'sbs95').read_bytes(),'lxml').select('tr')
  bands=[[[ranges(t.text)for t in table[j].select('td,th')]for j in (4,6,8)]+[None]]
 return slots,bands,duration
up=E.parse(str(src/'stops.xml'))
new={'65901','65909'}
for code in sorted(new):
 n=up.find('.//busstop[@name="'+code+'"]')
 lon,lat=(float(n.findtext('coordinates/'+k)) for k in ('long','lat'))
 stops[code]=[round((lon-103.82)*1112900),round((1.35-lat)*1105750),n.findtext('details'),'Sumang Lane']
cal={};audited=[];conflicts=[];published=set();mismatches=[]
for no,di,title,ids,shape in lines:
 key=no+'/'+str(di)
 record=cal[key]={}
 slots,bands,dur=ltg(no)
 if (src/(no+'.xml')).is_file():
  route=E.parse(str(src/(no+'.xml'))).findall('direction')[di].findall('busstop')
  codes=[s.get('name') for s in route]
  if no=='382A' and '65571' in ids and '65571' not in codes:
   assert ids[2:5]==['65331','65571','65551'] and codes[2:4]==['65331','65551']
   links['65331-65551']=links['65331-65571']+links['65571-65551']
   ids.remove('65571')
  if codes!=ids and [s for s in codes if s not in new]==ids:
   for i,code in enumerate(codes):
    if code not in new:continue
    a,b=codes[i-1],codes[i+1]
    link=links[a+'-'+b]
    curve=LineString(list(zip(link[::2],link[1::2])))
    anchor=Point(stops[code][:2]);d=curve.project(anchor)
    assert min(d,curve.length-d)>10 and curve.distance(anchor)<250,(no,code,d,curve.distance(anchor))
    for j,s,e in [(a+'-'+code,0,d),(code+'-'+b,d,curve.length)]:
     links[j]=[round(t)for p in substring(curve,s,e).coords for t in p]
   ids[:]=codes
  if ids!=codes:
   mismatches.append(key)
   route=None
  else:
   audited.append(key)
   record['lta']=True
 else:route=None
 win=windows(route[0]) if route else firstLast(no,ids[0])
 if no in ('660','660M'):
  # SBS published headway and endpoint windows supersede the old XML.
  html=(src/(no+'-'+str(di+1)+'.html')).read_text()
  data=re.search(r'from: "(\d\d:\d\d)", to: "(\d\d:\d\d)"',html)
  first,last=pair(*data.groups())
  win=[[first,last],None,None]
 if route and len(slots)==2 and len(slots[di])>0:
  a=slots[di]
  if not win[0] or [min(a),max(a)]!=win[0] or any(win[1:]):
   print('CHECK',no,di,a,win)
  else:
   assert a==sorted(set(a)),(no,a)
   roster=[mins(t) for t,m in fleet[no].get('trips',[]) if (mins(t)<720)==(di==0)]
   if a!=roster:
    conflicts.append((key,a,roster));record['review']=True
   record['times']=a;published.add(no)
 if any(win):record['windows']=win
 if dur and dur[0]>0:record['duration']=dur
 if di<len(bands) and any(bands[di]):record['bands']=bands[di]
 if route and win[0]:
  dates=[windows(n)[0] for n in route]
  first,last=win[0]
  # Use stop-level first/last progression when consistent. Otherwise blend
  # elapsed running time with distance. Never expose these as exact ETAs.
  d=[0]
  for a,b in zip(ids,ids[1:]):
   p=links.get(a+'-'+b,stops[a][:2]+stops[b][:2])
   d.append(d[-1]+max(200,sum(math.hypot(p[j]-p[j-2],p[j+1]-p[j-1])for j in range(2,len(p),2))))
  target=statistics.mean(dur) if dur else d[-1]/3400+len(ids)*.15
  totals=[(end-start)%1440 for end,start in zip(dates[-1] or [],[first,last]) if target*.6<(end-start)%1440<target*1.4]
  target=statistics.mean(totals) if totals else target
  arr=[0]
  for i,st in enumerate(dates[1:],1):
   fraction=.88*d[i]/d[-1]+.12*i/(len(ids)-1)
   mid=target*fraction
   guess=[(v-ref)%1440 for v,ref in zip(st or [],[first,last]) if abs((v-ref)%1440-mid)<max(3,target*.21)]
   v=.75*statistics.mean(guess)+.25*mid if guess else mid
   if i==len(ids)-1:v=target
   arr.append(max(arr[-1]+12,round(v*60)))
  record['offsets']=arr
print('XML',len(audited),'unmatched',mismatches)
print('New stops',[(no,di) for no,di,_,ids,_ in lines if new.intersection(ids)])
print('EXACT',len(published),sum('times'in item for item in cal.values()),sum(len(item.get('times',[])) for item in cal.values()),sorted(published))
print('Conflicts',conflicts)
print('Windows',sum('windows'in item for item in cal.values()),'Bands',sum('bands'in item for item in cal.values()))
assert len(published)>=30
save('transit',[stops,lines]);save('links',links)
f=root/'sg/stats.json';stats=json.loads(f.read_text());stats['stops']=len(stops);f.write_text(json.dumps(stats))
(root/'sg-times.js').write_text('// Singapore service snapshot 2026-12-19. Sources, unit conventions and scope in DATA.md.\nexport const calendar='+js(cal)+'\n')

