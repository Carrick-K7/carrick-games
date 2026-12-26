"""Trace the historic 2,522 endpoint candidates back to their real OSM nodes.
Inspect incident ways outside the routing extracts and LTA no-through signs.
Never add a vehicle connection just because a path or kerb is close.
"""
import json
import re
import sys
from pathlib import Path
from collections import Counter

import numpy as np
import osmium as osm
from scipy.spatial import cKDTree

from roads_survey import Roads, read, save, rows, points, xy, coords, ROOT, DIST

KEEP = set(('highway noexit barrier motor_vehicle access entrance locked foot bus psv '
            'motorcar oneway service bridge tunnel layer crossing railway '
            'motorcycle construction emergency ferry amenity parking ford level toll hgv '
            'access:conditional motor_vehicle:conditional bus:conditional opening_hours').split())


def tags(obj):
    return {k: v for k, v in obj.tags if k in KEEP}


def topology(net, hist, folder):
    refs = read(DIST / 'validation/junctions.json.gz')['refs']
    extra = read(ROOT / 'qa/roads-open.json.gz')
    refs += extra['priorityRefs'] + extra['refs']
    missing = {i: kind for kind, oids in extra['rejected'].items() for i in oids}
    foot = set(p[0] for p in read(folder / 'roads-supplement.json.gz')['foot'])
    id_of = {oid: i for i, oid in enumerate(net.osm)}
    records = {}
    for j, (road, x, z, _, previous, _) in enumerate(hist['ends']):
        k = np.flatnonzero(np.hypot(*(net.shape(road)-[x, z]).T) < .001)
        assert len(k) == 1
        idx = int(k[0])
        node = sum(refs[road][:idx+1])
        assert node not in records
        records[node] = dict(index=j, road=road, node=node, vertex=idx, xy=[round(x*10), round(z*10)],
                             old=previous, tags={}, incident=[])
    assert len(records) == 2522
    file = str(folder / 'sg-261216.osm.pbf')
    scan = osm.FileProcessor(file, osm.osm.NODE).with_filter(osm.filter.IdFilter(list(records)))
    for obj in scan:
        records[obj.id]['tags'] = tags(obj)
    scan = (osm.FileProcessor(file, osm.osm.NODE | osm.osm.WAY).with_locations()
            .with_filter(osm.filter.KeyFilter('highway', 'barrier', 'railway', 'ferry')))
    for obj in scan:
        if obj.is_node() or len(obj.nodes) < 2:
            continue
        p = obj.nodes[0]
        if not p.location.valid() or not (103.50 < p.lon < 104.20 and 1.15 < p.lat < 1.55):
            continue
        for k, point in enumerate(obj.nodes):
            if point.ref not in records:
                continue
            rec = records[point.ref]
            i = id_of.get(obj.id, -1)
            if i >= 0:
                role = hist['roadIds'][i] if i < 144063 else 'spur'
            elif obj.id in foot:
                role = 'foot'
            else:
                role = missing.get(obj.id, 'outside')
            adjacent = [obj.nodes[q].ref for q in (k-1, k+1) if 0 <= q < len(obj.nodes)]
            rec['incident'].append([obj.id, i, role, adjacent, tags(obj)])
    for item in records.values():
        group = [role for oid, i, role, _, t in item['incident'] if 0 <= i < 143584 and role != 'motor']
        item['group'] = int(bool(group))
        assert any(i == item['road'] for _, i, *_ in item['incident'])
    assert sum(q['group'] for q in records.values()) == 544
    return sorted(records.values(), key=lambda r: (-r['group'], r['index']))


def proximity(data, net):
    # A point close to the end, but lacking a common source node, does
    # not establish a connection. Preserve the nearest competing way and
    # the gap as a separate review lead, even if its projection overlaps.
    pts = np.array([row['xy'] for row in data], dtype=float)*.1
    road, edges, along, _, _, _ = net.candidates(pts, 96)
    t = np.maximum(0, np.minimum(net.length[edges], along))
    q = net.p[edges]+t[..., None]*net.u[edges]
    distance = np.linalg.norm(pts[:, None, :]-q, axis=2)
    for i, row in enumerate(data):
        occupied = {idx for _, idx, *_ in row['incident']}
        for j in np.argsort(distance[i], kind='stable'):
            if distance[i, j] > 8:
                break
            w = int(road[i, j])
            if w in occupied or net.kind[w] == 7:
                continue
            edge = edges[i, j]
            row['near'] = [w, int(net.local[edge]), round(float(distance[i, j])*100),
                           *coords(q[i, j])]
            break


def kerbs(folder):
    source = folder / 'Kerb.geojson'
    rx = re.compile(r'<td>([^<>]*)</td>')
    parts, labels, ids = [], [], []
    for row in rows(source):
        level, uid, _, _ = rx.findall(row['properties']['Description'])
        geo = row['geometry']
        assert geo['type'] in ('LineString', 'MultiLineString')
        for seq in ([geo['coordinates']] if geo['type'] == 'LineString' else geo['coordinates']):
            parts.append(xy(seq))
            ids.append(int(uid))
            labels.append(level)
    levels, idx = np.unique(labels, return_inverse=True)
    ends = np.cumsum([len(part) for part in parts])
    v = np.concatenate(parts)
    file = folder / 'kerbs.npz'
    np.savez_compressed(file, levels=levels, index=idx, ids=ids, ends=ends, p=v)
    print('Kerbs', len(ids), Counter(labels), len(v), flush=True)


def near_kerbs(data, net, folder):
    # Retain the first transverse kerb after each mapped endpoint. A
    # driveway has to be verified separately; a kerb alone is no barrier.
    source = np.load(folder / 'kerbs.npz')
    ids = source['ids']
    grades = source['levels'][source['index']]
    v = source['p']
    ends = source['ends']
    ok = np.ones(len(v), dtype=bool)
    ok[ends-1] = False
    starts = np.flatnonzero(ok)
    seg = np.searchsorted(ends, starts, 'right')
    p, d = v[starts], v[starts+1]-v[starts]
    lens = np.hypot(*d.T)
    unit = d/np.maximum(.0001, lens[:, None])
    parts = np.maximum(1, np.ceil(lens/3).astype(int))
    sub = np.repeat(np.arange(len(parts)), parts)
    f = ((np.arange(len(sub))+.5)-(np.cumsum(parts)-parts)[sub])/parts[sub]
    tree = cKDTree(p[sub]+d[sub]*f[:, None])
    for rec in data:
        road, k = rec['road'], rec['vertex']
        a = net.shape(road)
        x = a[k]
        up = a[k]-a[k-1 if k else k+1]
        up /= max(.001, np.hypot(*up))
        nearby = np.unique(sub[tree.query_ball_point(x, 36)])
        if not len(nearby):
            continue
        q = p[nearby]-x
        e = unit[nearby]
        det = up[0]*e[:, 1]-up[1]*e[:, 0]
        close = np.abs(det) > .35
        den = np.where(close, det, 1)
        along = (q[:, 0]*e[:, 1]-q[:, 1]*e[:, 0])/den
        t = (q[:, 0]*up[1]-q[:, 1]*up[0])/den
        valid = close & (along > -4) & (along < 32) & (t >= 0) & (t <= lens[nearby])
        if np.any(valid):
            i = np.argmin(np.where(valid, np.abs(along), np.inf))
            j = seg[nearby[i]]
            rec['kerb'] = [int(ids[j]), str(grades[j]), round(10*along[i]), *coords(x + up*along[i])]


def signs(data, net, folder):
    p, source = points(folder, 'Signs')
    codes = np.flatnonzero(np.isin([s['TYP_NAM'] for s in source], ('3002', '3003', '3004', '1003', '3124')))
    tree = cKDTree(p[codes])
    for row in data:
        road = row['road']
        a = net.shape(road)
        q = a[row['vertex']]
        best = {}
        # Start at the candidate end and trace its entire source way,
        # recording signs at the other end as well as at this end.
        path = a[::-1] if row['vertex'] else a
        for x, y in zip(path, path[1:]):
            d = y-x
            length = np.hypot(*d)
            if length < .01:
                continue
            unit = d/length
            for i in codes[tree.query_ball_point(x+d*.5, length*.5+16)]:
                delta = p[i]-x
                t = min(length, max(0, delta @ unit))
                side = np.hypot(*(delta-unit*t))
                if side > net.width[road]*.5+5.5:
                    continue
                s = source[i]
                angle = np.radians(s['BEARG_NUM'] or 0.)
                dot = -unit @ np.array([np.sin(angle), -np.cos(angle)])
                if i not in best or side < best[i][2]:
                    best[i] = [s['OBJECTID_1'], s['TYP_NAM'], side, round(float(dot)*100), *coords(p[i])]
        hits = []
        for oid, code, side, dot, x, z in best.values():
            hits.append([oid, code, round(side*10), dot, x, z])
        if hits:
            row['signs'] = sorted(hits)


def main(folder):
    net = Roads()
    hist = read(DIST / 'validation/roads.json.gz')
    data = topology(net, hist, folder)
    print('Cross-checks', len(data), Counter(q['group'] for q in data), flush=True)
    proximity(data, net)
    save(folder / 'endpoints.gz', data)
    kerbs(folder)
    near_kerbs(data, net, folder)
    signs(data, net, folder)
    print('Kerb and sign references', sum('kerb' in q for q in data), sum('signs' in q for q in data))
    save(folder / 'roads-ends.json.gz', dict(date='2026-12-26', source='OSM contributors ODbL 1.0, '
         'LTA Singapore Open Data Licence', ends=data))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
