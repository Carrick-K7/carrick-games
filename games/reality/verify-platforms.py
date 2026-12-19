"""Regression test for station footprints. Python 3 and Shapely >= 2."""
import json
import math
import subprocess
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree

js = '''
import {createCanvas} from '@napi-rs/canvas'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {roads,buildings}=await import('./dist/geodata.js')
await import('./dist/city.js')
const {platforms,prepareNetwork}=await import('./dist/network.js')
prepareNetwork()
console.log(JSON.stringify({
 roads:roads.filter(a=>!a.deck).map(a=>[a.p,a.w,a.id]),
 buildings:buildings.filter(a=>a.h).flatMap(a=>(a.basePolys||[a.p]).map(p=>[p,a.id])),
 platforms
}))
'''
data = json.loads(subprocess.check_output(['node','--input-type=module','-e',js]))
features = [(i,LineString(p).buffer(w)) for p,w,i in data['roads']]
features += [(i,Polygon(p)) for p,i in data['buildings']]
index = STRtree([p for _,p in features])
errors = []
pads = []

for st in data['platforms']:
    x,z,h = st['x'],st['z'],st['h']
    s,c = math.sin(h),math.cos(h)
    # Exclude the road-facing 15 cm edge strip at the tangent of the pad.
    pad = Polygon([(x+i*c-j*s,z+i*s+j*c) for i,j in
                   [(.15,-8.825),(3.1,-8.825),(3.1,8.825),(.15,8.825)]])
    for j in index.query(pad):
        fid, shape = features[j]
        overlap = pad.intersection(shape).area
        if overlap > .09:
            errors.append((st['name'],fid,overlap))
    for name,shape in pads:
        overlap = pad.intersection(shape).area
        if overlap > .09:
            errors.append((st['name'],name,overlap))
    pads.append((st['name'],pad))
print(len(pads),'platforms,',len(errors),'conflicts above 0.09 m²',errors[:12])
assert len(pads)==105 and not errors
