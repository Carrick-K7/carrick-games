"""Update service-day timetables. Input is the checked schedule extract plus LTA XML files."""
import json,sys,math,gzip,xml.etree.ElementTree as ET
from pathlib import Path
src=Path(sys.argv[1]) if len(sys.argv)>1 else None
root=Path(__file__).parent;dist=root/'dist'
if src:
 data=json.loads((src/'evidence.json').read_text())
 eve=json.loads((src/'eve.json').read_text())
else:
 extracted=json.loads((root/'sg-calendar-data.json').read_text())
 data,eve=extracted['evidence'],extracted['eve']
def load(k):return json.load(gzip.open(dist/'sg'/f'{k}.bin'))
s,lines=load('transit');links=load('links')
file=dist/'sg-times.js'
head,body=file.read_text().split('export const calendar=')
c=json.loads(body)
def clock(x):return int(x[:2])*60+int(x[-2:]) if x and x!='-' else -1
selected='925A 502A 142A 302A 241A 138M 851e 960e 188e 457 169A 169B 646 97e 10e'.split()
for no,d,_,ids,_ in lines:
 k=no+'/'+str(d)
 if k not in c:continue
 row=c[k]
 if k in eve['services']:
  special=dict(eve['services'][k])
  assert special.pop('stop')==ids[0]
  row['eve']=special
 if no not in selected:continue
 srcD=data[no]['directions'][d]
 if src:
  xml=ET.parse(src/('lta'+no+'.xml')).findall('direction')[d].findall('busstop')
  stops=[[t.get('name'),t.findtext('operatinghours/weekdays/first')]for t in xml]
 else:stops=extracted['stations'][no][d]
 assert [code for code,_ in stops]==ids
 pairs=[];ranges=[]
 for day in ('wk','sat','sun'):
  block=srcD['days'].get(day)
  if block:
   assert block['agreesWithXml']
   pairs.append(block['trips']);ranges.append(block['xml'])
  else:pairs.append([]);ranges.append(None)
 assert row['windows']==ranges,(no,d,row['windows'],ranges)
 row['times']=[m for m,_ in pairs[0]]
 row['departures']=pairs
 row['lta']=True
 row.pop('review',None)
 if no=='10e':row.update({k:data[no][k]for k in ('photoSource','photoModels')})
 if no=='502A':row['boarding']=1
 if no=='302A':row['rosterSource']=True
 if no=='142A':row['shortStarts']=data[no]['shortStarts']
 if 'offsets' in row:continue
 delta=[0]
 for i,(a,b) in enumerate(zip(ids,ids[1:])):
  p=links.get(k+'/'+str(i),links.get(a+'-'+b))
  assert p,(k,i)
  delta.append(delta[-1]+sum(math.dist(p[j-2:j],p[j:j+2])for j in range(2,len(p),2))/10+37)
 stamps=[clock(first) for _,first in stops]
 target=stamps[-1]-stamps[0]
 if stamps[-1]<0 or target<=0 or not .4<target*60/delta[-1]*6<2:target=delta[-1]/335
 offsets=[0]
 for i,t in enumerate(stamps[1:],1):
  expected=delta[i]/delta[-1]*target
  actual=t-stamps[0]
  offsets.append(max(offsets[-1]+15,round(60*(actual if t>0 and abs(expected-actual)<max(3,target*.21) else expected))))
 if no=='502A':offsets[1]=180
 row['offsets']=offsets
assert sum('eve'in row for row in c.values())==59
file.write_text(head+'export const calendar='+json.dumps(c,ensure_ascii=False,separators=(',',':'))+'\n')
print('services',len(set(k.split('/')[0]for k,r in c.items()if r.get('times'))))
print('weekday',sum(len(v.get('times',[]))for v in c.values()),'weekend',*[sum(len(v['departures'][i])for v in c.values()if v.get('departures'))for i in (1,2)])

