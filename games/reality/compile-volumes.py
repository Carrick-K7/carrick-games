"""Compile OSM building parts into the existing SG outlines.

The ground footprint never expands. Above each set-back we take the union
of the storeys that still exist and keep interior rings in the mesh.
The original road and block binaries remain the reproducible baseline.
"""
import argparse
from collections import defaultdict, Counter
import csv
import gzip
import json
from pathlib import Path
import pickle
import re

import mapbox_earcut as ear
import numpy as np
import osmium as osm
import shapely as sh

base = Path(__file__).parent / 'dist'


def load(name):
    return json.loads(gzip.decompress((base / name).read_bytes()))


def pack(path, data):
    encoded = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
    path.write_bytes(gzip.compress(encoded, 9, mtime=0))


def number(x):
    if not x or not re.fullmatch(r'\d+(?:\.\d+)?(?: ?m)?', x):
        return 0
    return float(x.rstrip(' m'))


def polygon(block):
    a, t = block[3:5]
    points = list(zip(a[::2], a[1::2]))
    poly = sh.Polygon(points)
    if poly.is_valid:
        return poly
    # The original mesh stores its inner rings consecutively, without
    # separators. Its triangles retain the exact hole boundaries.
    return sh.union_all([sh.Polygon([points[j] for j in t[i:i+3]]) for i in range(0, len(t), 3)])


def polygons(shape):
    if shape.geom_type == 'Polygon':
        if not shape.is_empty and shape.area >= 250:
            yield shape
    elif hasattr(shape, 'geoms'):
        for part in shape.geoms:
            yield from polygons(part)


def mesh(shape):
    for poly in polygons(sh.set_precision(shape.simplify(1.2), 1)):
        coords, ends = [], []
        for ring in [poly.exterior, *poly.interiors]:
            coords.extend(list(ring.coords)[:-1])
            ends.append(len(coords))
        tri = ear.triangulate_float64(np.array(coords), np.array(ends, np.uint32)).tolist()
        if tri:
            yield [[int(x) for pt in coords for x in pt], ends, tri]


def sources(source, output):
    timestamp = osm.io.Reader(str(source)).header().get('osmosis_replication_timestamp')
    assert timestamp == '2026-12-16T21:21:18Z'
    result = []
    keep = {'building:part', 'building:levels', 'height', 'building:min_level',
            'min_height', 'roof:shape', 'roof:height', 'building:colour', 'building:material'}
    fp = osm.FileProcessor(str(source), osm.osm.NODE | osm.osm.WAY).with_locations()
    for w in fp.with_filter(osm.filter.KeyFilter('building:part')):
        if w.is_node() or len(w.nodes) < 4 or not w.is_closed():
            continue
        p = w.nodes[0]
        if not p.location.valid() or not (103.54 < p.lon < 104.14 and 1.10 < p.lat < 1.47):
            continue
        pts = [[round((n.lon-103.82)*111290*10), round((1.35-n.lat)*110575*10)]
               for n in w.nodes if n.location.valid()]
        if len(pts) == len(w.nodes):
            result.append([w.id, {k: v for k, v in w.tags if k in keep}, pts])
    pack(output, result)


def address_corrections(work, origin):
    # Only allow an unambiguous match on both block number AND street.
    # These two spelling variations are attested by the two input files.
    def address(number, street):
        words = {'BUKIT': 'BT', 'GARDEN': 'GDN', 'STREET': 'ST', 'AVENUE': 'AVE'}
        return re.sub(r'^BLK\s+', '', number.upper()), ' '.join(
            words.get(w, w) for w in street.upper().split())

    available = defaultdict(list)
    for r in csv.DictReader((work/'hdb.csv').open()):
        available[address(r['blk_no'], r['street'])].append(int(r['max_floor_lvl']))
    missing = {i: j for j, i in enumerate(origin['blocks']) if origin['heights'][j] == '0'}

    def consider(tags, ref):
        if ref not in missing:
            return
        key = address(tags.get('addr:housenumber', ''), tags.get('addr:street', ''))
        floors = available.get(key)
        if floors and len(floors) == 1 and floors[0] > 0:
            yield missing[ref], floors[0], key

    with (work/'whole'/'features.dat').open('rb') as f:
        while True:
            try:
                kind, ref, t, _ = pickle.load(f)
            except EOFError:
                break
            if kind == 'b':
                yield from consider(t, ref)
    with (work/'whole'/'extra.dat').open('rb') as f:
        for ref, t, _ in pickle.load(f)[0]:
            yield from consider(t, -ref)


def height(i, block, tags):
    # Storey-to-height conversions are model parameters, in decimetres.
    # Elevated residential towers at Jurong Point rise from the retail base.
    metres, floors = number(tags.get('height')), number(tags.get('building:levels'))
    if 2.5 <= metres <= 320:
        return round(10*metres), 'height'
    if not 1 <= floors <= 85:
        return 0, None
    if i == 123909:
        high = min(3, floors)*5.4 + max(0, floors-3)*3.15 + .8
    elif i in (208, 16543, 25524, 31640, 271):
        # Use the mall podium depth below the more tightly spaced towers.
        high = min(5, floors)*4.85 + max(0, floors-5)*3.75 + .8
    else:
        storey = [3.3, 3.05, 3.75, 4.5, 3.65][block[0]]
        high = storey*floors + .9
    return round(high*10), 'levels'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('work', type=Path)
    parser.add_argument('--pbf', type=Path, help='Create intermediate part file from this edition')
    args = parser.parse_args()
    w = args.work
    source = w / 'osm-building-parts.json.gz'
    if args.pbf:
        sources(args.pbf, source)
    parts = json.loads(gzip.decompress(source.read_bytes()))
    blocks = load('sg/blocks.bin')
    origin = load('validation/lineage.json.gz')
    existing = set(origin['blocks'])
    outlines = [polygon(b) for b in blocks]
    tree = sh.STRtree(outlines)
    groups = defaultdict(list)
    skipped = Counter()
    for ref, tags, coords in parts:
        if ref in existing or tags.get('building:part') in ('no', 'column'):
            skipped['notNew'] += 1
            continue
        shape = sh.Polygon(coords).buffer(0)
        if shape.area < 250:
            skipped['tiny'] += 1
            continue
        options = []
        for p in tree.query(shape, predicate='intersects'):
            area = outlines[p]
            coverage = shape.intersection(area).area / shape.area
            if coverage >= .80:
                options.append((round(coverage, 3), -area.area, int(p)))
        if not options:
            skipped['outside'] += 1
            continue
        i = max(options)[2]
        h, method = height(i, blocks[i], tags)
        floor = number(tags.get('min_height'))
        if not floor:
            floor = number(tags.get('building:min_level'))*3.05
        if h <= 10*floor or not method:
            skipped['missingHeight'] += 1
            continue
        colour = tags.get('building:colour', '')
        colour = int(colour[1:], 16) if re.fullmatch(r'#[0-9a-fA-F]{6}', colour) else 0
        material = {'glass': 1, 'concrete': 2, 'stone': 3, 'metal': 4}.get(tags.get('building:material'), 0)
        groups[i].append((ref, shape.intersection(outlines[i]), h, method, colour, material))
    print('Source', len(parts), 'parents', len(groups), skipped, flush=True)
    records, proof = {}, {}
    for i, floors, key in address_corrections(w, origin):
        records[i] = [i, round(30.5*floors+9), 1, floors, []]
        proof[i] = ['hdb', *key, floors]
    print('Additional HDB', len(records))
    for i, parts in sorted(groups.items()):
        b = blocks[i]
        if i in records or i == 95076:
            continue
        shape = outlines[i]
        coverage = sh.union_all([p[1] for p in parts]).area / shape.area
        known = origin['heights'][i] != '0'
        # Never replace an explicit height by the height of a single shop.
        # A partial floor plan can add a tower above the old mass only.
        full = coverage >= .90
        if known and max(p[2] for p in parts) < b[1]*.86:
            full = False
        levels = defaultdict(list)
        finishes = []
        for ref, g, h, method, colour, material in parts:
            if known and method == 'levels':
                h = min(h, b[1])
            levels[h].append(g)
            if colour or material:
                finishes.append((h, g, colour, material))
        base_height = b[1]
        if full:
            # Ignore small incidental roofs when choosing the shared podium.
            candidates = [h for h, polys in levels.items()
                          if sh.union_all(polys).area >= shape.area*.065]
            if candidates:
                base_height = min(candidates)
        # Documented above-ground floors inform the podium even if OSM
        # covers only part of it. Keep all the higher individual components.
        podium = {271: 154, 31640: 202, 208: 250, 16543: 202, 25524: 202, 123909: 116}
        if i in podium:
            base_height = podium[i]
        base_height = max(b[2]+8, base_height)
        bands = []
        above = sh.Polygon()
        heights = [base_height]+sorted(h for h in levels if h > base_height+4)
        for j in reversed(range(1, len(heights))):
            high = heights[j]
            above = sh.union_all([above, *levels[high]])
            for a, ends, triangles in mesh(above):
                poly = sh.Polygon(list(zip(a[::2], a[1::2]))[:ends[0]])
                match = max(((poly.intersection(g).area, col, mat)
                             for h, g, col, mat in finishes if h >= high), default=(0, 0, 0))
                colour, material = match[1:] if match[0] > 0 else (0, 0)
                bands.append([heights[j-1], high, a, ends, triangles, colour, material])
        if not bands and base_height == b[1] and not (full and not known):
            continue
        records[i] = [i, base_height, 2 if full else 3, 0, bands]
        proof[i] = ['parts', round(coverage, 5),
                    [[ref, h, method] for ref, g, h, method, colour, material in parts]]
    # The OSM station shell carries underground=yes. It is not the surface
    # bus station or a ground-floor shopping block.
    assert origin['blocks'][95076] == 823789587
    records[95076] = [95076, 0, 4, 0, []]
    proof[95076] = ['underground', 823789587]
    rows = [records[k] for k in sorted(records)]
    pack(w / 'volumes.bin', rows)
    pack(w / 'volume-sources.json.gz', proof)
    print('Corrections', Counter(r[2] for r in rows), 'bands', sum(len(r[4]) for r in rows))
    print('Original estimates', Counter(r[2] for r in rows if origin['heights'][r[0]] == '0'))
    for i in (271, 208, 25524, 123909, 31640, 16543):
        r = records[i]
        print(i, 'base', r[1], 'upper', sorted({s[1] for s in r[4]}))


if __name__ == '__main__':
    main()
