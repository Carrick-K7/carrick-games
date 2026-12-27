"""Collect only dated public timetable facts from local revisions, never HTML.

Usage: python qa/sg-service-sources.py cache_dir path/to/output.json.gz.
cache_dir/lta/648.xml, etc.: LTA bus_route_xml/{service}.xml
cache_dir/wiki/{slug}.html: SgWiki deployment pages linked from sg-assignments.js.
Alongside each original, {stem}.meta contains the retrieval time ('access', ISO UTC)
and the original resource's SHA-256 ('sha'). Retain raw data outside this tree.
Do not match a vehicle from an approximate time, a photo or an entire duty pool.
"""
import sys, gzip, json, re, hashlib, datetime
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree
from lxml import html

base = Path(sys.argv[1])
game = Path(__file__).resolve().parents[1]
fleet = json.loads((game / 'dist/sg-assignments.js').read_text().split('export const assignments=')[1])
def stamp(path):
    m = json.loads(path.with_suffix('.meta').read_text())
    assert hashlib.sha256(path.read_bytes()).hexdigest() == m['sha']
    return dict(date=datetime.datetime.fromisoformat(m['access']).astimezone(
        datetime.timezone(datetime.timedelta(hours=8))).date().isoformat(), sha=m['sha'])
def text(el):
    return ' '.join(el.text_content().split())
def stamp_minute(tm):
    return int(tm[:2]) * 60 + int(tm[-2:])
def window(times):
    a, b = times.findtext('first'), times.findtext('last')
    if not a or not b or '-' in (a,b):
        return None
    left, right = stamp_minute(a), stamp_minute(b)
    return [left, right + 1440 if right < left else right]
def read_lta(path):
    route = ElementTree.parse(path).getroot()
    assert route.get('buscode').lower() == path.stem.lower(), path
    directions = []
    for direction in route.findall('direction'):
        stops = direction.findall('busstop')
        if not stops: continue
        def windows(s):
            return [window(s.find('operatinghours/'+day)) for day in ('weekdays','saturdays','sundays')]
        first = next((i for i,b in enumerate(stops) if any(windows(b))), 0)
        entry = dict(ids=[s.get('name') for s in stops], first=first, hours=windows(stops[first]))
        # A cross-border loop has two distinct playable Singapore segments.
        # Use the local boarding window at Woodlands on the way back.
        if path.stem in ('160','170','170X','950') and '46109' in entry['ids']:
            entry['returnHours']=windows(stops[entry['ids'].index('46109')])
        if path.stem in ('983M','179A','179B'):
            entry['firstTimes']=[stamp_minute(s.findtext('operatinghours/weekdays/first')) for s in stops]
        directions.append(entry)
    return dict(**stamp(path), directions=directions)
roster = defaultdict(set)
pages, hours = {}, {}
types = {
    'A22':r'NL323F','A95':r'ND323F','Citaro':r'[O0]530 Citaro','B9TL':r'B9TL',
    'BC12A04':r'BC12A04','LCK6126EVG':r'LCK6126EVG\b','K230UB':r'K230UB',
    'ZK6128':'ZK6128','BC12A05':r'BC12A05','E500':r'Enviro500','OC500LE':r'OC500LE',
    'A24':r'NG363F','B5LH':r'B5LH','LCK6126EVGS':r'LCK6126EVGS',
}
plate = r'\b(?:SG|SMB|SBS)\d{1,4}[A-Z]\b'
for path in sorted((base/'wiki').glob('*.html')):
    page = html.parse(str(path))
    old = page.xpath('//a[contains(@href,"oldid=")]/@href')
    revision = next((re.search(r'oldid=(\d+)',s)[1] for s in old if 'title='+path.stem+'&' in s),None)
    edited = page.xpath('string(//*[@id="footer-info-lastmod"])')
    date = re.search(r'\d+ [A-Za-z]+ 20\d\d',edited)
    if not revision or not date: continue
    pages[path.stem] = dict(**stamp(path), revision=int(revision),
        edited=datetime.datetime.strptime(date[0],'%d %B %Y').date().isoformat())
    if path.stem == 'Trunk_Services_140_-_148':
        # 142A prints only times in the timetable. A separate, ordered
        # interlining note identifies the two vehicles, including short starts.
        note=next((text(li) for li in page.xpath('//li') if 'SBS8911U & SBS8912S perform' in text(li)), '')
        assert re.findall(plate,note) == ['SBS8911U','SBS8912S']
        assert re.findall(r'\d\d:\d\d',note) == ['06:28','06:44','07:22','07:49']
        assert '60201' in note and note.count('respectively') == 2 and '142A' in note
    for table in page.xpath('//table[.//th[normalize-space()="Fleet"]]'):
        for block in table.xpath('.//td//p|.//td[not(./p)]'):
            words = text(block)
            matches=[k for k,v in types.items() if re.search(v,words,re.I)]
            if len(matches)!=1 or 'Gemilang' in words: continue
            for tag in re.findall(plate,words):
                value = matches[0]
                if value=='A95' and re.fullmatch(r'SG(?:5999Z|(?:628[3-9]|629\d|63[0-2]\d|633[0-2])[A-Z])',tag):
                    value='A95-3'
                roster[tag].add((value,path.stem))
    for table in page.xpath('//table[./caption]'):
        m=re.search(r'(\d+[A-Za-z]*) departure times',text(table[0]),re.I)
        if not m or m[1] not in fleet: continue
        service=m[1]
        if path.stem!=fleet[service]['source'].split('/')[-1].split('#')[0]:continue
        origin=None
        for tr in table.xpath('.//tr'):
            titles,cells=tr.xpath('./th'),tr.xpath('./td')
            if not titles:continue
            label=text(titles[0])
            if not cells:
                origin=label[15:].strip() if label.lower().startswith('departing from ') else None
                continue
            if not origin or label not in ('Weekdays','Saturdays','Sundays & Public Holidays','Weekends & Public Holidays','Weekdays(except School Holidays)'):continue
            raw=text(cells[0])
            if re.search(r'(?i)onwards| to |before|–| - |every',raw):continue
            trips=[]
            for tm,tag in re.findall(r'(?<!\d)([0-2]\d:[0-5]\d)(?:\s*\(([^)]+)\))?',raw):
                if not re.fullmatch(plate,tag) and tag not in ('SD','DD'): tag=''
                trips.append([stamp_minute(tm),tag])
            if trips:hours.setdefault(service,[]).append([origin,label,trips])
assert hours['142A'][0][2] in ([[388,''],[404,'']],[[388,'SBS8911U'],[404,'SBS8912S']])
hours['142A'][0][2]=[[388,'SBS8911U'],[404,'SBS8912S']]
hours['142A'].append(['60201','Weekdays',[[442,'SBS8911U'],[469,'SBS8912S']]])
evidence={}
for service,records in hours.items():
    slug=fleet[service]['source'].split('/')[-1].split('#')[0]
    for origin,days,trips in records:
        for tm,tag in trips:
            if not tag or tag in ('SD','DD'): continue
            entries=roster[tag]
            if len({m for m,_ in entries})!=1: continue
            model,source=min(entries,key=lambda p:(p[1]!=slug,p[1]))
            evidence[tag]=[model,source]
# Independent full-route frequency tables, preserving Friday distinctions.
guides={}
for no in ('179','179A','179B','95','123','983M','660','660M','177','454','455','456','460','861B','358','51A','14','14e','142A','58B','178A'):
    path=base/'ltg'/('bus'+no.lower()+'.html')
    if not path.exists(): continue
    page=html.parse(str(path))
    rows=[]
    for tr in page.xpath('//tr'):
        cells=[text(el) for el in tr.xpath('./td|./th')]
        if not cells or len(cells)!=5 or cells[0] not in ('Weekdays','Mondays – Thursdays','Fridays','Saturdays','Sundays / Public Holidays'):continue
        if not all('mins' in c or 'min' in c for c in cells[1:]):continue
        pairs=[]
        for v in cells[1:]:
            nums=list(map(int,re.findall(r'\d+',v)))
            assert 1<=len(nums)<=2
            pairs.append([nums[0],nums[-1]])
        rows.append([cells[0],pairs])
    weekdays=[]
    if no in ('179A','179B','983M'):
        for p in page.xpath('//li'):
            line=text(p)
            if line.startswith('From ') and re.search(r'\d\d:\d\d',line) and len(line)<600:
                weekdays.append([stamp_minute(t) for t in re.findall(r'\d\d:\d\d',line)])
    # Short workings have distinct origins, so keep them out of main tables.
    starts={}
    target={'179':{'Pioneer Rd North':'27329','Jurong West St 63':'22521','Lien Ying Chow Dr':'27281'},
        '95':{'Holland Rd':'11261','Nth Buona Vista Rd':'11369'},
        '123':{'Kg Bahru Rd':'14011'},'14e':{'Morning Peak':'84211','Evening Peak':'09048'}}
    for li in page.xpath('//div[contains(@class,"entry-content")]//li'):
        line=text(li)
        for prefix,stop in target.get(no,{}).items():
            if line.startswith(prefix) and re.search(r'\d\d:\d\d',line):
                starts[stop]=[stamp_minute(t) for t in re.findall(r'\d\d:\d\d',line)]
    dates=page.xpath('//time/@datetime')
    guides[no]=dict(**stamp(path),updated=dates[min(1,len(dates)-1)][:10],bands=rows,weekdays=weekdays,starts=starts)
operators={}
for no in ['95','123','660','660M']:
    for i in range(1 if no=='95' else 2):
        path=base/'operator'/(no+'-'+str(i+1)+'.html')
        page=html.parse(str(path))
        clocks=[t.strip().lower() for t in page.xpath('//text()') if re.fullmatch(r'[0-9]{1,2}[.:][0-9][0-9][ap]m',t.strip(),re.I)]
        minutes=[60*(int(t[:-5])%12)+int(t[-4:-2])+(720 if t.endswith('pm') else 0) for t in clocks]
        assert len(minutes)==(2 if no.startswith('660') else 6)
        operating=[minutes[j:j+2] or None for j in [0,2,4]]
        bands=[]
        for tr in page.xpath('//tr'):
            cells=[text(td) for td in tr.xpath('./td|./th')]
            if len(cells)==4 and all('mins' in s for s in cells):
                pairs=[list(map(int,re.findall(r'\d+',s))) for s in cells]
                bands.append([[r[0],r[-1]] for r in pairs])
        if not no.startswith('660'): assert len(bands)==3
        operators[no+'/'+str(i)]=dict(**stamp(path),hours=operating,bands=bands,
            ref=json.loads(path.with_suffix('.meta').read_text())['url'])
out={'operators':operators,'guides':guides,'lta':{p.stem:read_lta(p) for p in sorted((base/'lta').glob('*.xml')) if p.stem in fleet},
     'pages':pages,'departures':hours,'types':evidence}
print('official',len(out['lta']),'pages',len(pages),'service tables',len(hours),'vehicles',len(evidence))
Path(sys.argv[2]).write_bytes(gzip.compress(json.dumps(out,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))

# Optional deterministic game overlay, preserving the December 19 dataset so
# differences with the authority and the previous release remain auditable.
if len(sys.argv)>3:
    calendar=json.loads((game/'dist/sg-times.js').read_text().split('export const calendar=')[1].strip().rstrip(';'))
    changes={}
    for no,record in out['lta'].items():
        for i,d in enumerate(record['directions']):
            key=no+'/'+str(i)
            # These two operator timetables supersede the LTA route XML
            # operating window. Keep both source values in the ledger.
            if no in ('660','660M'):continue
            active=d['returnHours'] if i and no in ('170','170X') else d['hours']
            if calendar[key]['windows']!=active:
                changes[key]=dict(windows=active,lta=True)
            if 'returnHours' in d and no in ('160','950'):
                changes[no+'/1']=dict(windows=d['returnHours'],lta=True)
    def supplement(key,**values):
        changes.setdefault(key,{}).update(values)
    for no in ('179','95','123'):
        boards=guides[no]['bands']
        for ix in range(len(out['lta'][no]['directions'])):
            n=4 if no=='123' else 3
            key=f'{no}/{ix}'
            group=dict(boards[ix*n:ix*n+n])
            active=[group.get('Weekdays') or group['Mondays – Thursdays'],group['Saturdays'],
                    group['Sundays / Public Holidays'],group.get('Fridays')]
            if key in operators:
                assert operators[key]['hours']==out['lta'][no]['directions'][ix]['hours']
                # The operator publishes one Mon–Fri row. The secondary
                # source's Friday variant is retained for comparison only.
                active=operators[key]['bands']+[None]
            if calendar[key].get('bands')!=active:supplement(key,bands=active)
    for no in ('983M','179A','179B'):
        source=out['lta'][no]['directions'][0]
        ts=source['firstTimes']
        departures=guides[no]['weekdays'][0]
        assert source['hours']==[[departures[0],departures[-1]],None,None]
        extra={}
        if no=='983M':
            model=hours[no][0][2]
            assert [m for m,p in model]==departures and all(evidence[p][0]=='BC12A04' for m,p in model)
            extra['departures']=[[[m,evidence[p][0]] for m,p in model],[],[]]
        supplement(no+'/0',lta=True,term='MOE' if no=='983M' else 'NTU',times=departures,
                   offsets=[(m-ts[0])*60 for m in ts],**extra)
    # Days are weekday, Saturday, Sunday/PH, and NTU-vacation weekday.
    # Store physical IDs (not indices) for future stop insertions.
    def partial(no,dir,origin,data):
        ids=out['lta'][no]['directions'][dir]['ids']
        assert ids.count(origin)==1 and origin!=ids[0]
        assert all(sorted(set(b))==b for b in data)
        row=changes.setdefault(no+'/'+str(dir),{})
        row.setdefault('partial',[]).append(dict(origin=origin,index=ids.index(origin),schedules=data))
    for key in ('22521','27281'):
        partial('179',0,key,[guides['179']['starts'][key],[],[],[]])
    t=guides['179']['starts']['27329']
    partial('179',0,'27329',[t[:7],t[13:18],t[18:],t[7:13]])
    partial('179B',0,'27231',[guides['179B']['weekdays'][1],[],[],[]])
    t=guides['95']['starts']['11261']
    partial('95',0,'11261',[t[:5],t[5:9],t[9:]])
    t=guides['95']['starts']['11369']
    partial('95',0,'11369',[[m] for m in t])
    t=guides['123']['starts']['14011']
    partial('123',1,'14011',[[t[0]],[t[0]],[t[1]]])
    partial('142A',0,'60201',[[442,469],[],[]])
    compact=lambda value:json.dumps(value,separators=(',',':'))
    content=['// Public times and operating periods. See qa/sg-service-sources.py and DATA.md.',
             'export const corrections={']
    for key in sorted(changes):
        content.append(' '+compact(key)+':'+compact(changes[key])+',')
    Path(sys.argv[3]).write_text('\n'.join(content)+'\n}\n')
    print('Current or additional authority rows:',len(changes))
