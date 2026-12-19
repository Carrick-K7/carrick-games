"""Rebuild the open-air station geometry in dist/sg-stations.js.

Usage: python3 extract-stations.py /path/to/folder/with/map.pbf
Uses pyosmium, Shapely, and the Geofabrik snapshot used by sg-street-data.py.
Build sg/streets.bin first. Regenerate this module if streets.bin changes.
Source: https://download.geofabrik.de/asia/malaysia-singapore-brunei.html
Snapshot used for the initial build: 2026-12-16T21:21:18Z.
Coordinates use metres in sg-net's frame. Station nodes for interchanges are
often on underground lines: use named above-ground stop positions instead.
"""
import gzip, json, math, re, sys
from pathlib import Path
import osmium as osm
from shapely.geometry import LineString, Point, Polygon

def xy(x,y):
    return round((x-103.82)*111290,1),round((1.35-y)*110575,1)

def scan(path):
    data=[]
    stream=osm.FileProcessor(path,osm.osm.NODE|osm.osm.WAY).with_locations().with_filter(
        osm.filter.KeyFilter('railway','building','entrance'))
    for el in stream:
        t=el.tags
        if not (t.get('railway') in ('station','stop','subway_entrance','subway','monorail')
                or t.get('building')=='train_station' or t.get('entrance') in ('main','yes','secondary')):
            continue
        if el.is_node():
            if 103.58<el.lon<104.05 and 1.20<el.lat<1.47:
                data.append(('n',el.id,dict(t),xy(el.lon,el.lat)))
        elif el.is_way() and len(el.nodes) and el.nodes[0].location.valid():
            if 103.58<el.nodes[0].lon<104.05 and 1.20<el.nodes[0].lat<1.47:
                data.append(('w',el.id,dict(t),[xy(n.lon,n.lat)for n in el.nodes if n.location.valid()]))
    return data

# Lines in service only. No JRL construction stops, future cross-island
# interchange codes, or underground MRT platforms in this layer.
active=re.compile(r'NS(?:[1-9]|1[0-6])|EW(?:[1-9]|10|1[89]|2[0-9]|3[0-3])|CG1|[PS][EW][1-8]|BP(?:[1-9]|1[0-3])|[SP]TC')
def generate(data):
    ways=[(t,LineString(p))for k,i,t,p in data if k=='w' and t.get('railway')in ('monorail','subway') and
          (t.get('bridge','no')!='no' or t.get('location')=='overground') and t.get('tunnel','no')=='no']
    footprints=[Polygon(p).buffer(0) for k,i,t,p in data if k=='w' and t.get('building')=='train_station' and len(p)>=4]
    stops=[(t,Point(p))for k,i,t,p in data if k=='n' and t.get('railway')=='stop']
    entrances=[Point(p)for k,i,t,p in data if k=='n' and (t.get('entrance') in ('yes','main','secondary') or t.get('railway')=='subway_entrance')]
    result=[]
    for k,i,t,p in data:
        if t.get("railway")!="station":continue
        codes=[c for c in t.get('ref','').split(';') if active.fullmatch(c)]
        if not codes:continue
        code=codes[0]
        name=t['name']
        light=code[0] in 'PSB'
        pts=[pt for tags,pt in stops if tags.get('name')==name and ('LRT' in tags.get('network','') if light
              else tags.get('network','').startswith(('East West','North South')))]
        if pts:
            q=Point(sum(v.x for v in pts)/len(pts),sum(v.y for v in pts)/len(pts))
        elif code=='STC':
            q=min(footprints,key=lambda x:x.centroid.distance(Polygon(p).centroid)).centroid
        else:
            q=Point(p) if k=='n' else Polygon(p).centroid
        lines=[g for tag,g in ways if tag['railway']==('monorail' if light else 'subway') and g.distance(q)<26]
        lines.sort(key=lambda g:g.distance(q))
        assert len(lines)>=2, (code,'missing elevated tracks')
        angles=[]
        for g in lines[:2]:
            s=g.project(q)
            a,b=g.interpolate(max(0,s-19)),g.interpolate(min(g.length,s+19))
            angles.append(2*math.atan2(b.y-a.y,b.x-a.x))
        ang=.5*math.atan2(sum(map(math.sin,angles)),sum(map(math.cos,angles)))
        c,s=math.cos(ang),math.sin(ang)
        def local(r):return ((r.x-q.x)*c+(r.y-q.y)*s,(r.y-q.y)*c-(r.x-q.x)*s)
        if len(pts)<2: # single tagged stop or missing platform nodes
            pts=[g.interpolate(g.project(q)) for g in lines[:2]]
        offsets=sorted(local(pt)[1] for pt in pts)
        centre=(offsets[0]+offsets[-1])*.5
        q=Point(q.x-s*centre,q.y+c*centre)
        tracks=[round(v-centre,1)for v in offsets]
        assert tracks[0]<-1 and tracks[-1]>1, (code,tracks)
        length={'PTC':73,'STC':67,'BP1':52,'BP6':41,'NS1':181,'EW4':181,'NS12':171,'EW22':167,
                'EW27':168,'EW30':164,'EW31':165,'EW32':165,'EW33':165}.get(code,36 if light else 150)
        bld=[f for f in footprints if f.distance(q)<18 and f.area>200]
        access=[]
        for pt in entrances:
            x,z=local(pt)
            if abs(x)<length*.55 and abs(z)<36 and any(b.boundary.distance(pt)<.5 for b in bld):
                access.append([round(x,1),round(z,1)])
        result.append([code,name,t.get('name:zh',''),round(q.x,1),round(q.y,1),round(ang,5),length,tracks,access])
    assert len({r[0] for r in result})==len(result)
    return sorted(result)
def missing_tracks(data,rows):
    # sg-street-data.py filters features by the road cell at the first
    # vertex. A long viaduct can begin well outside any street cell.
    # Restore complete OSM ways serving the stations, with exact deduplication.
    folder=Path(__file__).resolve().parent/'dist'/'sg'
    with gzip.open(folder/'streets.bin','rt') as f:
        existing={tuple(a) for a in json.load(f)[-1]}
    centres=[Point(row[3:5])for row in rows]
    lines=[]
    for k,i,t,p in data:
        if k!='w' or t.get('railway') not in ('monorail','subway') or len(p)<2:continue
        if t.get('tunnel','no')!='no' or (t.get('bridge','no')=='no' and t.get('location')!='overground'):continue
        seq=tuple(round(x*10) for point in p for x in point)
        if seq in existing:continue
        line=LineString(p)
        if not any(line.distance(q)<220 for q in centres):continue
        lines.append(seq)
        existing.add(seq)
    return lines

def write(rows,lines):
    target=Path(__file__).resolve().parent/'dist'/'sg-stations.js'
    target.write_text('// OpenStreetMap contributors, ODbL. Generated by extract-stations.py.\n'
        '// [code, name, Chinese, x, z, yaw, model length, track offsets, mapped entrance offsets]\n'
        'export const stations=[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in rows)+'\n]\n'
        '// Additional elevated ways missing from sg/streets.bin. Flat decimetre pairs.\n'
        'export const additionalTracks=[\n'+',\n'.join(json.dumps(line,separators=(',',':'))for line in lines)+'\n]\n')
    distance=sum(math.hypot(line[j]-line[j-2],line[j+1]-line[j-1])*.1
                 for line in lines for j in range(2,len(line),2))
    print(len(rows),'elevated station structures,',sum(len(r[7])for r in rows),'platform track axes,',
          sum(len(r[-1])for r in rows),'entrance nodes,',len(lines),'restored ways,',
          round(distance/1000,3),'km of additional track (not route length)')
if __name__=='__main__':
    data=scan(Path(sys.argv[1])/'map.pbf')
    rows=generate(data)
    write(rows,missing_tracks(data,rows))
