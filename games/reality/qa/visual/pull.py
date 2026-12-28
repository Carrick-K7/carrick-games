"""Turned bronze door pull, local X to right, Y up and Z normal to glass.
Model only one side. In the room the glass is the plane Z=0.
"""
from base64 import b64encode
from pathlib import Path
import struct
from sys import argv

import build123d as cad


def turn(profile):
    wire = cad.Wire.make_polygon([(r,0,z) for r,z in profile])
    return cad.Solid.revolve(cad.Face(wire),360,cad.Axis.Z)


def vertical(profile):
    return cad.Pos(0,0,65) * cad.Rot(-90,0,0) * turn(profile)


# The two mounting points use the same stepped rosette. Cut a saddle in
# each neck to seat it against the grip without a hidden overlapping cap.
washer = turn([(0,0),(24,0),(24,2),(0,2)])
rose = turn([(0,2),(23.5,2),(23.5,5),(22.5,6),(19,6),(18,8),(16,9),(0,9)])
stem = turn([(0,9),(13,9),(13,14),(11,16),(10,21),(10,65),(0,65)])
seat = vertical([(0,-20),(15,-20),(15,20),(0,20)])
neck = stem - seat
grip = vertical([(0,-258),(14,-258),(15,-257),(15,257),(14,258),(0,258)])
ferrule = vertical([(0,258),(15,258),(16,259),(16,266),(15,267),
                    (15,275),(12,278),(0,278)])

items = [('rubber',washer),('rosette',rose),('neck',neck),
         ('grip',grip),('ferrule',ferrule)]
solids = []
for name,part in items:
    if name=='grip':
        solids.append(part)
    elif name=='ferrule':
        solids.extend([part,cad.mirror(part,about=cad.Plane.XZ)])
    else:
        solids.extend([cad.Pos(0,y,0) * part for y in (-229,229)])
for i,part in enumerate(solids):
    assert part.is_valid and part.volume>0
    for other in solids[:i]:
        assert (part & other).volume<.0001
bb=cad.Compound(children=solids).bounding_box()
assert all(abs(w-size)<1.e-4 for w,size in zip(bb.size,(48,556,81))), bb.size

# Store points in 0.1 mm units. Repeated mounting feet and the second
# ferrule are instantiated in the game's local room frame.
def packed(part):
    points,faces=part.tessellate(.16,angular_tolerance=.48)
    ids,remap={},[]
    for v in points:
        xyz=tuple(round(10*t) for t in v)
        ids.setdefault(xyz,len(ids))
        remap.append(ids[xyz])
    data=bytearray(struct.pack('<H',len(ids)))
    for point in ids:
        data.extend(struct.pack('<hhh',*point))
    for tri in faces:
        indices=[remap[i] for i in tri]
        assert len(set(indices))==3
        data.extend(struct.pack('<HHH',*indices))
    print(len(ids),len(faces),len(data))
    return b64encode(data).decode('ascii')


source='// Turned door pull. Generated from qa/visual/pull.py, local 0.1 mm.\n'
source+='export const fittings={\n'
for name,part in items:
    data=packed(part)
    encoded='+\n'.join("  '"+data[i:i+120]+"'" for i in range(0,len(data),120))
    source+=' '+name+':\n'+encoded+',\n'
Path(argv[1]).write_bytes((source+'}\n').encode('ascii'))
print(cad.__version__,'checked',len(solids),'solids',bb.size)
