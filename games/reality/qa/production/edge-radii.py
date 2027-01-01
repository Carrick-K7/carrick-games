"""Reference profiles for a raking-light test. Dimensions in mm.
Make the front edge round and leave a straight bevel on the back edge.
These are authored art dimensions, independent of manufacturing standards.
"""
from hashlib import sha256
from math import pi
from pathlib import Path
import gzip
import json
import sys
import build123d as cad


def fit(row):
    radius, bevel, gauge = (row[k] for k in ('radius', 'chamfer', 'gauge'))
    assert 0 < row['min'] <= radius <= row['max'] < gauge/2
    assert 0 < bevel < gauge/2
    w, h = 96, 72
    stock = cad.Pos(w/2, h/2, gauge/2) * cad.Box(w, h, gauge)
    edge = stock.edges().filter_by(cad.Axis.X)
    front = edge.sort_by_distance(cad.Vector(w/2, 0, gauge))[0]
    rounded = cad.fillet(front, radius)
    opposite = rounded.edges().filter_by(cad.Axis.X).sort_by_distance(cad.Vector(w/2, h, gauge))[0]
    block = cad.chamfer(opposite, bevel)
    area = h*gauge-(1-pi/4)*radius**2-bevel**2/2
    assert block.is_valid and len(block.solids()) == 1
    assert abs(block.volume - w*area) < 1e-4
    points, faces = block.tessellate(.006, angular_tolerance=.13)
    indices, remap = {}, []
    for p in points:
        coords = tuple(round(1000*q) for q in p)
        remap.append(indices.setdefault(coords, len(indices)))
    triangles = [[remap[i] for i in tri] for tri in faces]
    print(row['stock'], len(indices), len(faces), round(block.volume, 3))
    return dict(material=row['material'], bounds=[w,h,gauge],
                volume=round(block.volume, 6), um=list(indices), triangles=triangles)


src = Path(__file__)
table = src.with_suffix('.json').read_bytes()
result = dict(tool=cad.__version__, source=sha256(src.read_bytes()).hexdigest(),
              profile=sha256(table).hexdigest(),
              samples=[fit(row) for row in json.loads(table)['samples']])
with Path(sys.argv[1]).open('xb') as out:
    out.write(gzip.compress(json.dumps(result, separators=(',', ':')).encode(), mtime=0))
