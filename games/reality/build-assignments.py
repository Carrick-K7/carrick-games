"""Build Singapore bus service evidence from SgWiki by-service pages.
Pass a directory of *.html named after SgWiki's Bus Deployments by Service
index page slugs. Remaining arguments are directories of Land Transport
Guru bus{number} route articles saved as 'bus96', 'bus653', etc. Dependencies: Python 3 and lxml. This extraction only
retains vehicle families, operators and public departure data. A route's
fleet does not identify the exact bus on a particular trip.
"""
from pathlib import Path
from lxml import html
from collections import Counter,defaultdict
import re,sys,json,gzip
ROOT=Path(__file__).resolve().parent
SG=ROOT/'dist'/'sg'
raw=Path(sys.argv[1])
services={x[0].lower():x[0] for x in json.loads(gzip.decompress((SG/'transit.bin').read_bytes()))[1]}
def txt(x):return ' '.join(x.text_content().split())
models={
 'A22':'NL323F','A95':'ND323F','B9TL':'B9TL','Citaro':'[O0]530 Citaro','OC500LE':'OC500LE',
 'K230UB':'K230UB','K310UD':'K310UD','E500':'Enviro500','A24':'NG363F','BC12A04':'BC12A04',
 'BC12A05':'BC12A05','K9':'BYD K9','B5LH':'B5LH','C6':'BYD C6','ZK6125':'ZK6125','ZK6128':'ZK6128',
 'LCK6126EVG':r'LCK6126EVG\b','LCK6126EVGS':'LCK6126EVGS','LM312':'LM312','eS12':'eS12','K9RC':'K9RC'
}
DD={'B9TL','A95','A95-3','E500','K310UD','ZK6125','B9TL-G','BC12A05','LCK6126EVGS'}
def bydeck(m):return 'DD' if m in DD else 'SD'
def variant(model,plate):
 # SgWiki Bus_Deployments lists SG6283Z–SG6332R and the SG5999Z
 # demonstrator as three-door MAN ND323F. Other A95s retain their ID.
 if model=='A95' and re.fullmatch(r'SG(?:5999Z|(?:628[3-9]|629\d|63[0-2]\d|633[0-2])[A-Z])',plate):
  return 'A95-3'
 return model
def titles(path):
 h=html.parse(str(path))
 for hd in h.xpath('//h2[@id]|//h3[@id]|//h4[@id]'):
  key=hd.attrib['id']
  numbers=[k.split('_')[-1].lower() for k in key.split('_/_')]
  tables=[]
  for el in hd.getparent().itersiblings():
   if el.tag=='div' and 'mw-heading' in el.get('class',''):break
   if el.tag=='table':tables.append(el)
  for no in numbers:
   if no in services:yield services[no],key,tables
plates=defaultdict(set);results={};rawtables={};unknown=Counter()
for path in sorted(raw.glob('*.html')):
 for no,key,tables in titles(path):
  operator=None;types=Counter();decks=set();departures=[]
  for t in tables:
   ths=t.xpath('.//th')
   if not ths:continue
   head=txt(ths[0])
   if head=='Route':
    operator=t.xpath('.//tr')[0].get('class')
   if head.startswith('Fleet'):
    for p in t.xpath('.//td//p|.//td[not(./p)]'):
     v=txt(p)
     if not v:continue
     if re.search(r'(?i)Single-decker|\bSDs?\b',v):decks.add('SD')
     if re.search(r'(?i)Double-decker|\bDDs?\b',v):decks.add('DD')
     line=[m for m,pat in models.items() if re.search(pat,v,re.I)]
     if 'B9TL' in line and re.search(r'Gemilang',v,re.I):
      if 'WEG2' not in v:line.remove('B9TL')
      line.append('B9TL-G')
     if not line and not re.search('Any |TBC|missing|decker|assigned|^[-–]$',v,re.I):unknown[v[:84]]+=1
     regs=re.findall(r'\b(?:SG|SBS|SMB)\d+[A-Z]\b',v)
     for m in line:
      decks.add(bydeck(m))
      if len(line)==1 and regs:
       for x in regs:
        actual=variant(m,x)
        plates[x].add(actual)
        types[actual]+=1
      else:
       types[m]+=max(1,len(regs)//len(line))
   if not t.xpath('./caption') or 'departure times' not in txt(t[0]).lower():continue
   origin=None
   for tr in t.xpath('.//tr'):
    names=tr.xpath('./th');cells=tr.xpath('./td')
    if not names:continue
    label=txt(names[0])
    if not cells:origin=label;continue
    v=txt(cells[0])
    if not origin or not origin.lower().startswith('departing from'):continue
    if re.search('onwards| to |before|–| - |every',v,re.I):continue
    times=re.findall(r'(?<!\d)([0-2]\d:[0-5]\d)(?:\s*\(([^)]+)\))?',v)
    # 12e repeats the same 10:30 entry twice in its Pasir Ris table.
    if times:departures.append((origin[15:].strip(),label,list(dict.fromkeys(times))))
  if not operator:continue
  assert operator in ['SBST','TTS','GAS','SMRT'],(no,operator)
  if no in results:raise ValueError(no)
  d={'operator':operator,'models':[m for m,c in types.most_common()],'source':'https://sgwiki.com/wiki/'+path.stem+'#'+key,'decks':sorted(decks)}
  if not types:d['note']='deck-only' if decks else 'operator-only'
  results[no]=d;rawtables[no]=departures
# Direct references omitted from the individual service fleet paragraphs.
# The SgWiki Bus_Deployments register lists the ranges SMB1382B–SMB1390C,
# SBS3470H–SBS3473A and SBS8675B–SBS8683C for these vehicle families.
for registration,model in [('SMB1389H','A22'),('SBS3472C','B9TL'),('SBS8676Z','K230UB')]:
 plates[registration].add(model)
# Explicitly registered interlining vehicles named in the feeder notes.
for no,regs in [('911T',['SMB1392Y','SMB285E']),('913T',['SG5170Y','SMB318U'])]:
 if no not in services.values() or no in results or no[:-1] not in results:continue
 base=results[no[:-1]]
 family=list(dict.fromkeys(next(iter(plates[r])) for r in regs if len(plates[r])==1))
 if not family:continue
 results[no]={'operator':base['operator'],'models':family,'source':base['source'],'decks':sorted({bydeck(m) for m in family}|({'DD'} if no=='911T' else set())),'note':'interlining'}
# The unsuffixed feed identifier groups the two colour-coded Punggol loops.
if '382' in services.values() and '382' not in results and '382G' in results and '382W' in results:
 results['382']={**results['382G'],'note':'combined-loops'}
missing=Counter()
for no,dep in rawtables.items():
 d=results[no]
 for origin,days,times in dep:
  departures=[]
  for tm,ref in times:
   m=''
   if not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d',tm):raise ValueError(tm)
   if ref:
    if len(plates[ref])==1:m=next(iter(plates[ref]))
    elif ref.endswith(('DD','SD')):m=ref[-2:]
    else:missing[ref]+=1
   if m:
    deck=m if m in ('SD','DD')else bydeck(m)
    if deck not in d['decks']:d['decks'].append(deck)
    if m not in ('SD','DD') and m not in d['models']:
     d['models'].append(m)
     d.pop('note',None)
   departures.append([tm,m])
  if days=='Weekdays':d.setdefault('trips',[]).extend(departures)
  d.setdefault('tables',[]).append({'origin':origin,'days':days,'departures':departures})
 if not d['models'] and d['decks']:d['note']='deck-only'
 for rec in d.get('tables',[]):
  if not rec['origin']:print('empty origin',no)
# A photo documents a past assignment, not necessarily today's fleet. Require
# an exact route token, matching operator, bus registration and vehicle model.
if len(sys.argv)>2:
 operators={'SMRT':r'\bSMRT\b','GAS':r'\bGo[- ]Ahead\b','SBST':r'\b(?:SBS Transit|SBST)\b','TTS':r'\bTower Transit\b'}
 families={'B9TL':r'B9TL Wright','Citaro':r'Citaro','E500':r'Enviro500','A22':r'\b(?:A22|NL323F)\b','A95':r'\b(?:A95|ND323F)\b','A24':r'\bA24\b','K230UB':r'K230UB','B5LH':r'B5LH','LCK6126EVGS':r'Zhongtong N12D\b','LCK6126EVG':r'Zhongtong N12\b','OC500LE':r'OC500LE','BC12A04':r'BC12A04','ZK6128':r'Yutong E12\b','ZK6125':r'Yutong E12DD\b','LM312':r'Linkker LM312'}
 for f in (f for directory in sys.argv[2:] for f in sorted(Path(directory).glob('bus*'))):
  no=services.get(f.name[3:].lower())
  if no not in results or not f.is_file():continue
  d=results[no];seen=set();photos=Counter()
  h=html.parse(str(f))
  if not d['decks']:
   rows=[txt(tr) for tr in h.xpath('//tr')]
   if any(r.startswith('Current Operator') and re.search(operators[d['operator']],r,re.I) for r in rows):
    fleet=[r for r in rows if r.startswith('Current Fleet')]
    if fleet==['Current Fleet Single-deck buses'] or fleet==['Current Fleet Double-deck buses']:
     d['decks']=['SD' if 'Single-deck' in fleet[0] else 'DD']
     d['note']='deck-only'
     d['deckSource']='https://landtransportguru.net/bus'+f.name[3:]+'/'
  for el in h.xpath('//img[@alt]|//a[@data-caption]'):
   text=el.get('data-caption') or el.get('alt') or ''
   r=re.search(r'\b(?:SG|SBS|SMB)\d+[A-Z]\b',text)
   if not r or r[0] in seen:continue
   if not re.search(r'\b(?:service|bus|direct|express|feeder)\s+'+re.escape(no)+r'\b',text,re.I):continue
   if not re.search(operators[d['operator']],text,re.I):continue
   matching=[m for m,pat in families.items() if re.search(pat,text,re.I)]
   if len(matching)!=1:continue
   m=variant(matching[0],r[0])
   if d['decks'] and bydeck(m) not in d['decks']:continue
   photos[m]+=1;seen.add(r[0])
  if photos:
   d['photoModels']=[m for m,n in photos.most_common()]
   d['photoSource']='https://landtransportguru.net/bus'+f.name[3:]+'/'
print('photo evidence',sum('photoModels'in d for d in results.values()),'newly documented',sum('photoModels'in d and not d['models'] for d in results.values()))
print('unknown text',unknown.most_common(6))
print('unresolved types',missing.most_common(8))
print('Audit: unlisted:',[v for v in services.values() if v not in results])
print('Counts:',len(results),Counter(r.get('note','typed')for r in results.values()),'with timetables',sum('tables'in r for r in results.values()),'departure records',sum(len(t['departures'])for r in results.values() for t in r.get('tables',[])))
print('model counts',Counter(m for r in results.values() for m in r['models']))
for no in ['179','95','96','199','36','123','660','653','95B']:
 print(no,results.get(no))
header="""// Factual deployment snapshot. SgWiki, https://sgwiki.com/wiki/Bus_Deployments_by_Service
// Each entry links its source. Model assignments can change independently of trip times.
// trips contains ordinary weekday departures. tables retains each origin and service day.
// A specific model on a departure is included only for an identifiable registration.
// photoModels are also documented for this route and operator by Land Transport Guru.
// These are historical sightings and are not used to assign a specific trip.
// A95-3 identifies three-door MAN ND323F by the Bus_Deployments registration list.
// SD / DD = single / double deck only. An empty trip model is unknown.
export const assignments={
"""
content=',\n'.join(' '+json.dumps(no)+':'+json.dumps(d,ensure_ascii=False,separators=(',',':')) for no,d in sorted(results.items(),key=lambda p: (int(re.search(r'\d+',p[0])[0]),p[0])))
(ROOT/'dist'/'sg-assignments.js').write_text(header+content+'\n}\n')
