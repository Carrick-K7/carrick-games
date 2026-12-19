"""Extract Singapore from a Geofabrik PBF. Run next to raw data (see DATA.md)."""
import osmium as o, os, pickle, sys,time
start=time.time()
file=sys.argv[1] if len(sys.argv)>1 else "full.osm.pbf"
print(file,o.io.Reader(file).header().get('osmosis_replication_timestamp'),flush=True)
f=open('features.dat','wb')
num=0
keys=('building','highway','natural','waterway','water','leisure','landuse','aeroway','amenity','tourism','shop','public_transport','railway','place')
fp=o.FileProcessor(file,o.osm.WAY|o.osm.NODE).with_locations().with_filter(o.filter.KeyFilter(*keys))
for w in fp:
 if w.is_node():
  if not (103.56<w.lon<104.11 and 1.15<w.lat<1.49):continue
  t=w.tags
  if t.get('highway')=='traffic_signals':pickle.dump(('signal',0,None,[(w.lon,w.lat)]),f)
  elif t.get('name') and (t.get('shop') or t.get('amenity') or t.get('tourism') or t.get('railway')=='station' or t.get('place')):pickle.dump(('poi',w.id,dict(t),[(w.lon,w.lat)]),f)
  continue
 if len(w.nodes)<2:continue
 try: x,y=w.nodes[0].lon,w.nodes[0].lat
 except Exception:continue
 if not (103.51<x<104.15 and 1.1<y<1.53):continue
 t=w.tags
 kind='coast' if t.get('natural')=='coastline' else 'b' if 'building' in t else 'r' if 'highway' in t and t.get('area')!='yes' else 'park'
 if kind=='r' and t['highway'] in ('steps','corridor','construction','proposed','elevator','path','bridleway','platform','raceway'):continue
 if kind=='park' and not (t.get('leisure') or t.get('natural') or t.get('landuse') or t.get('water') or t.get('aeroway') or t.get('waterway')):continue
 a=[(n.lon,n.lat) for n in w.nodes if n.location.valid()]
 if len(a)<2:continue
 pickle.dump((kind,w.id,dict(t),a),f)
 num+=1
f.close();print('features',num,time.time()-start,flush=True)
# Multipolygon relation inners and outer members that are not standalone OSM ways.
extra=[]
for r in o.FileProcessor(file,o.osm.RELATION).with_filter(o.filter.TagFilter(('type','multipolygon'),('admin_level','2'))):
 t=r.tags
 if 'building' in t or t.get('natural') in ('wood','water','wetland') or t.get('water') or t.get('leisure')=='park' or r.id==536780:
  extra.append((r.id,dict(t),[(m.ref,m.role)for m in r.members if m.type=='w']))
refs={i for _,_,a in extra for i,k in a}
out={}
for w in o.FileProcessor(file,o.osm.NODE|o.osm.WAY).with_locations().with_filter(o.filter.EntityFilter(o.osm.WAY)).with_filter(o.filter.IdFilter(refs)):
 if not len(w.nodes) or not w.nodes[0].location.valid():continue
 if not (103.45<w.nodes[0].lon<104.28 and 1.03<w.nodes[0].lat<1.61):continue
 out[w.id]=[(n.lon,n.lat) for n in w.nodes if n.location.valid()]
pickle.dump((extra,out),open('extra.dat','wb'))
print('relations',len(extra),len(out),time.time()-start)

