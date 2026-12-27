"""Prepare the game's motorway junctions and dated LTA observations.
Use the street-node positions only to identify original node IDs. Matching
the actual connecting arms happens later via their OSM way node sequences.
"""
from pathlib import Path
import sys
import osmium as osm
from roads_survey import DIST, ROOT, points, coords, read, save

keep = set(('highway name ref unsigned_ref noref destination junction destination:ref '
            'destination:street destination:lanes destination:ref:lanes placement '
            'turn:lanes junction:ref tunnel bridge toll lanes oneway access').split())


def names(t):
    return {k: v for k, v in t.items() if k in keep}


def process(folder):
    rows = read(DIST / 'sg/streets.bin')[2]
    junctions = {tuple(row[:2]): (row + [''])[3] for row in rows if row[2] == 'motorway_junction'}
    assert len(junctions) == 256
    marks = []
    for oid, x, z, tags in read(folder / 'roads-supplement.json.gz')['junctions']:
        if (x, z) not in junctions:
            continue
        assert junctions.pop((x, z)) == tags.get('ref', '')
        marks.append([oid, x, z, names(tags)])
    assert not junctions
    refs = read(DIST / 'validation/junctions.json.gz')['refs']
    ids = read(DIST / 'validation/lineage.json.gz')['roads']
    extra = read(ROOT / 'qa/roads-open.json.gz')
    refs += extra['priorityRefs'] + extra['refs']
    ids += read(ROOT / 'qa/roads-relations.json.gz')['supplement'] + extra['ids']
    assert len(ids) == len(refs)
    by_node = {m[0]: [] for m in marks}
    for i, ns in enumerate(refs):
        node = 0
        for j, delta in enumerate(ns):
            node += delta
            if node in by_node:
                by_node[node].append([i, j*2])
    roads = {ids[i]: i for v in by_node.values() for i, _ in v}
    ways = {}
    path = folder / 'sg-261216.osm.pbf'
    scan = osm.FileProcessor(path, osm.osm.WAY).with_filter(osm.filter.IdFilter(list(roads)))
    for way in scan:
        ways[roads[way.id]] = [way.id, names(dict(way.tags))]
    assert len(ways) == len(roads)
    for row in marks:
        row.append(by_node[row[0]])
    save(folder / 'roads-motorway-nodes.json.gz', dict(nodes=marks, ways=ways))
    print(len(marks), 'motorway junctions', len(ways), 'incident ways')
    locations, props = points(folder, 'Signs')
    signs = []
    codes = {}
    for pt, record in zip(locations, props):
        k = record['TYP_NAM']
        if not k or not k.isdigit():
            continue
        code = int(k)
        codes[code] = record['TYP_CD']
        heading = record.get('BEARG_NUM')
        signs.append([record['OBJECTID_1'], code, *coords(pt),
                      round(heading*10) if heading is not None else None])
    save(folder / 'sign-observations.json.gz', dict(signs=signs, codes=codes))
    print(len(signs), 'LTA sign records', len(codes), 'types')


if __name__ == '__main__':
    process(Path(sys.argv[1]))
