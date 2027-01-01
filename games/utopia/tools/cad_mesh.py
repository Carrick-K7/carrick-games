"""Write Kit's CAD vertex data. All inputs are right handed, in mm.

Axes map coordinates into Kit's +Y-up space. Mesh data is either in tenths
of a millimetre or divided by an explicit non-uniform instance size.
"""
from collections import Counter
from pathlib import Path
import json
import math
import sys

ROOT = Path(__file__).resolve().parents[1]
# Identifier, position transform, tessellation deflection and angular tolerance.
PARTS = {
    "eyeHub": ((1, 2, 3), (2992, 2992, 610), .096, .123),
    "eyeHubFar": ((1, 2, 3), (2992, 2992, 610), 1.71, .487),
    "mooring": ((1, 2, 3), (336, 336, 137), .018, .129),
    "mooringFar": ((1, 2, 3), (336, 336, 137), .366, .412),
    "inletHub": ((1, 2, 3), (676, 676, 106), .018, .118),
    "inletHubFar": ((1, 2, 3), (676, 676, 106), .35, .352),
    "sheave": ((1, 2, 3), (464, 464, 168), .016, .117),
    "sheaveFar": ((1, 2, 3), (464, 464, 168), .42, .396),
    "axleBox": ((1, 2, 3), (340, 340, 66), .014, .123),
    "axleBoxFar": ((1, 2, 3), (340, 340, 66), .275, .418),
    "forged": ((1, 2, 3), (428, 428, 36), .017, .143),
    "forgedFar": ((1, 2, 3), (428, 428, 36), .28, .46),
    "windmill": ((1, 2, 3), (428, 428, 36), .017, .143),
    "windmillFar": ((1, 2, 3), (428, 428, 36), .28, .46),
    'treeGrate': ((1, 3, -2), (1860, 62, 1860), .024, .132),
    'treeGrateFar': ((1, 3, -2), (1860, 62, 1860), .5, .501),
    'liftVent': ((1, 2, 3), (1096, 476, 48), .085, .214),
    'liftVentFar': ((1, 2, 3), (1096, 476, 48), .64, .57),
    'cleat': ((1, 3, -2), (798, 244, 244), .029, .149),
    'cleatFar': ((1, 3, -2), (798, 244, 244), .61, .51),
    'clockCase': ((1, 2, 3), (2784, 2784, 152), .021, .113),
    'clockCaseFar': ((1, 2, 3), (2784, 2784, 152), .43, .35),
    'webPlate': ((1, 2, 3), (680, 920, 104), .035, .16),
    'webPlateFar': ((1, 2, 3), (680, 920, 104), .86, .54),
    'coneStand': ((1, 3, -2), (1440, 36, 480), .036, .155),
    'coneStandFar': ((1, 3, -2), (1440, 36, 480), .9, .548),
    'espressoShell': ((1, 3, -2), (1554, 352, 976), .024, .145),
    'shopBezel': ((-3, 2, 1), None, .024, .145),
    'keyPlate': ((1, 2, 3), (146, 146, 24), .018, .132),
    'keyPlateFar': ((1, 2, 3), (146, 146, 24), .8, .571),
    'shopBezelFar': ((-3, 2, 1), None, 2., .56),
}


def mapped(point, axes):
    xyz = tuple(point)
    return tuple(xyz[abs(a) - 1] * (1 if a > 0 else -1) for a in axes)


def inspect(name, data):
    import numpy as np
    size = PARTS[name][1]
    points = np.array(data['position'], dtype=float).reshape(-1, 3)
    normals = np.array(data['normal'], dtype=float).reshape(-1, 3) / 32767
    indices = np.array(data['index']).reshape(-1, 3)
    assert len(normals) == len(points) and 0 <= indices.min() <= indices.max() < len(points)
    assert np.isfinite(points).all() and np.isfinite(normals).all()
    assert np.max(np.abs(np.linalg.norm(normals, axis=1) - 1)) < .0001
    points *= size or .1
    if size:
        normals /= size
        normals /= np.linalg.norm(normals, axis=1)[:, None]
    a, b, c = points[indices].transpose(1, 0, 2)
    cross = np.cross(b - a, c - a)
    signed = (cross * normals[indices].sum(axis=1)).sum(axis=1)
    assert signed.min() > 0, 'Flipped or collapsed triangle'
    # Weld by position here so that hard edges retain their normal splits.
    weld = np.unique(points, axis=0, return_inverse=True)[1].reshape(-1)
    edges = Counter((i, j) for tri in weld[indices] for i, j in zip(tri, (tri[1], tri[2], tri[0])))
    assert all(i != j and count == edges[j, i] == 1 for (i, j), count in edges.items()), 'Open or non-manifold surface'
    volume = (a * cross).sum() / 6
    assert volume > 0
    return dict(part=name, vertices=len(points), triangles=len(indices),
                mm=np.ptp(points, axis=0).round(4).tolist(),
                errorFreeEdges=len(edges) // 2, volumeMm3=round(float(volume), 2))


def write_part(name, body):
    axes, size, linear, angular = PARTS[name]
    assert body.is_valid and len(body.solids()) == 1
    pts, faces, normals, _ = body.tessellate_with_uvs(linear, angular, atlas_packing=False)
    unique, indices = {}, []
    for face in faces:
        tri = []
        for i in face:
            p, n = mapped(pts[i], axes), mapped(normals[i], axes)
            if size:
                xyz = tuple(round(x / w, 6) for x, w in zip(p, size))
                # Precondition for the vertex shader's inverse transpose.
                weighted = tuple(x * w for x, w in zip(n, size))
                length = math.sqrt(sum(x * x for x in weighted))
                q = tuple(round(x * 32767 / length) for x in weighted)
            else:
                xyz = tuple(round(v * 10) for v in p)
                q = tuple(round(x * 32767) for x in n)
            tri.append(unique.setdefault(xyz + q, len(unique)))
        if len(set(tri)) == 3:
            indices.extend(tri)
    data = dict(position=[v for p in unique for v in p[:3]],
                normal=[v for p in unique for v in p[3:]], index=indices)
    stats = inspect(name, data)
    stats['volumeError'] = abs(stats['volumeMm3'] / body.volume - 1)
    assert stats['volumeError'] < (.02 if name.endswith('Far') else .001), f'Check tessellation tolerance {name} {stats}'
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'src'
    (output / (name + '.json')).write_text(json.dumps(data, separators=(',', ':')) + '\n', encoding='utf-8')
    print(json.dumps(stats))


if __name__ == '__main__':
    for key in PARTS:
        print(json.dumps(inspect(key, json.loads((ROOT / 'src' / (key + '.json')).read_text()))))
