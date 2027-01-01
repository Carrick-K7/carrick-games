"""Stamped fittings on a 324 x 162 mm simulated mailbox.

X to the right and Y upwards while looking at the door. A positive Z
stands proud of the door. Build a single set, instanced in the game.
"""
from base64 import b64encode
from math import sqrt
from pathlib import Path
from sys import argv
import struct

import build123d as cad


def turn(profile):
    wire = cad.Wire.make_polygon([(x,0,z) for x,z in profile])
    return cad.Solid.revolve(cad.Face(wire),360,cad.Axis.Z)


def pocket(w,h,base,depth,radius):
    block = cad.Pos(0,0,base+depth/2) * cad.Box(w,h,depth)
    return cad.fillet(block.edges().filter_by(cad.Axis.Z),radius)


# The 53 mm root is seated on the steel. A forward lip overlaps the
# 51.89 mm opening by 1.89 mm in elevation. This avoids a subpixel
# slit between the rolled front edge and the darker mail chute.
hood_profile = [(53,0),(64,0),(64,3),(62,8),(58,17),(56,19),(51,19),
                (50,18),(50,16.5),(54,16),(59,7),(60,4),(60,3),(53,3)]
lip = cad.Face(cad.Wire.make_polygon([(-131,y,z) for y,z in hood_profile]))
hood = cad.Solid.extrude(lip,(262,0,0))
front = hood.faces().sort_by(cad.Axis.Z)[-1]
hood = cad.chamfer(front.edges().filter_by(cad.Axis.Y),1.4)

# Gasket, lip, recessed pale insert. The tag is blank by design.
recess = pocket(92,23,-1,8,2)
frame = pocket(102,33,0,5,4) - recess
frame = cad.chamfer(frame.faces().sort_by(cad.Axis.Z)[-1].edges(),1.2)
card = pocket(90,21,0,2,1.4)
pocket_origin = cad.Pos(-82,-32,0)
boss = cad.Pos(110,-34,0)
gasket = turn([(0,0),(15.5,0),(15.5,1.4),(14.5,2.4),(0,2.4)])
ring = turn([(8.7,2.4),(14.25,2.4),(14.25,4.5),(12.5,6.5),(10.2,6.5),(8.7,5)])
barrel = turn([(0,2.4),(8.3,2.4),(8.3,6.8),(7.1,8),(0,8)])
slot = [(-1.7,-5.5),(1.7,-5.5),(1.7,-1.4),(2.65,-1.4),(2.65,1.5),
        (1.7,1.5),(1.7,5.5),(-1.7,5.5),(-1.7,1),(-.75,1),(-.75,-1.4),(-1.7,-1.4)]
blade = cad.Face(cad.Wire.make_polygon([(x,y,3.8) for x,y in slot]))
barrel -= cad.Solid.extrude(blade,(0,0,6))
parts = dict(hood=hood,frame=pocket_origin*frame,paper=pocket_origin*card,
             seal=boss*gasket,collar=boss*ring,plug=boss*barrel)
placed=[]
for name,part in parts.items():
    assert part.is_valid and part.volume>0 and len(part.solids())==1, name
    for other in placed:
        assert (part & other).volume<.0001, name
    placed.append(part)
    bb=part.bounding_box()
    assert bb.min.X>=-160 and bb.max.X<=160 and bb.min.Y>=-79 and bb.max.Y<=79
    assert bb.min.Z>=-.0001 and bb.max.Z<=19.001
    if name=='hood':
        assert bb.min.Y>=49.99
    else:
        assert bb.max.Y<=-15
    print(name,bb.size,round(part.volume,2))


def encode(part):
    points,faces=part.tessellate(.04,angular_tolerance=.42)
    ids,remap={},[]
    for point in points:
        key=tuple(round(100*v) for v in point)
        ids.setdefault(key,len(ids))
        remap.append(ids[key])
    assert len(ids)<65536
    vertices=list(ids)
    buf=bytearray(struct.pack('<H',len(ids)))
    for p in vertices:
        buf.extend(struct.pack('<hhh',*p))
    paired={}
    for face in faces:
        indices=tuple(remap[i] for i in face)
        a,b,c=(vertices[i] for i in indices)
        p,q=([v-u for u,v in zip(a,t)] for t in (b,c))
        normal=[p[(i+1)%3]*q[(i+2)%3]-p[(i+2)%3]*q[(i+1)%3] for i in range(3)]
        assert sqrt(sum(v*v for v in normal))>0
        for i,j in zip(indices,indices[1:]+indices[:1]):
            assert (i,j) not in paired
            paired[i,j]=True
        buf.extend(struct.pack('<HHH',*indices))
    assert all((j,i) in paired for i,j in paired)
    print(len(vertices),'vertices',len(faces),'triangles')
    return b64encode(buf).decode('ascii')


source='// Generated from qa/visual/cassette.py. Front view X right, Y up, +Z out, 0.01 mm.\n'
source+='export const mailFittings={\n'
for name,part in parts.items():
    data=encode(part)
    lines='+\n'.join("  '"+data[i:i+120]+"'" for i in range(0,len(data),120))
    source+=' '+name+':\n'+lines+',\n'
Path(argv[1]).write_bytes((source+'}\n').encode('ascii'))
