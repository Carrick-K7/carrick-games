"""Extract supplemental OSM road topology without putting source files in dist.

Run extract-movements.py against the fixed 16 Dec Geofabrik edition first.
For bus exceptions use exact ordered geometry, never the nearest road.
The foot graph keeps shared IDs, including crossings and floors; the renderer
can subsequently choose a level surface without granting a new connection.
"""
import argparse
import collections
import gzip
import json
from pathlib import Path

import osmium as osm


ROOT = Path(__file__).resolve().parents[1]
VERSION = '2026-12-16T21:21:18Z'
ROAD_TAGS = set('highway access motor_vehicle vehicle motorcar bus psv taxi bicycle foot route '
                'barrier locked oneway maxheight maxweight maxlength maxwidth width toll '
                'service junction lanes turn sidewalk shoulder surface opening_hours indoor '
                'layer level tunnel bridge location footway construction name covered entrance '
                'restriction except amenity parking parking_aisle kerb ramp steps ref '
                'destination destination:ref description placement note'.split())
FOOT = {'footway', 'path', 'steps', 'pedestrian', 'cycleway', 'crossing', 'track'}
ADDED = {'residential', 'unclassified', 'tertiary', 'service', 'busway', 'primary', 'secondary'}


def coordinates(n):
    return round((n.lon - 103.82) * 1112900), round((1.35 - n.lat) * 1105750)


def selected(t):
    return {k: v for k, v in t if k.split(':')[0] in ROAD_TAGS}


def read_gz(path):
    with gzip.open(path) as f:
        return json.load(f)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    folder = args.folder
    path = str(folder / 'sg-261216.osm.pbf')
    assert osm.io.Reader(path).header().get('osmosis_replication_timestamp') == VERSION
    base = read_gz(ROOT / 'dist/validation/lineage.json.gz')['roads']
    by_id = set(base)
    priority = json.loads((ROOT / 'dist/sg-priority.js').read_text().split('=>', 1)[1])
    priority_id = {tuple(w[5]): i for i, w in enumerate(priority)}
    assert len(priority_id) == len(priority)
    added = [None] * len(priority)
    # ~10 MB of simple rings, no external geocoder or paid map layers.
    from shapely.geometry import shape
    import shapely as sh
    zones = json.loads((folder / 'zones.geojson').read_bytes())['features']
    national = sh.union_all([shape(z['geometry']).buffer(0) for z in zones]).buffer(.0008)
    sh.prepare(national)
    highway = collections.Counter()
    nodes = set()
    foot, adjacent, junctions = [], [], []
    stream = (osm.FileProcessor(path, osm.osm.NODE | osm.osm.WAY).with_locations()
              .with_filter(osm.filter.KeyFilter('highway')))
    for obj in stream:
        if obj.is_node():
            if (obj.tags.get('highway') == 'motorway_junction' and
                    103.56 < obj.lon < 104.10 and 1.19 < obj.lat < 1.475):
                junctions.append([obj.id, *coordinates(obj), dict(obj.tags)])
            continue
        if obj.id in by_id or len(obj.nodes) < 2 or not obj.nodes[0].location.valid():
            continue
        a = obj.nodes[0]
        if not (103.54 < a.lon < 104.11 and 1.17 < a.lat < 1.49):
            continue
        t = obj.tags
        h = t['highway']
        if h not in FOOT | ADDED | {'construction', 'proposed', 'living_street', 'motorway',
                                    'trunk', 'corridor', 'bridleway'} and not h.endswith('_link'):
            continue
        if not all(n.location.valid() for n in obj.nodes):
            continue
        island = sh.contains_xy(national, a.lon, a.lat)
        bus = (t.get('bus') in {'yes', 'designated', 'permissive'} or
               t.get('psv') in {'yes', 'designated'})
        if not island and not bus:
            continue
        points = [n for n in obj.nodes]
        if t.get('oneway') == '-1':
            points.reverse()
        xyz = [v for n in points for v in coordinates(n)]
        refs = [n.ref for n in points]
        row = [obj.id, refs, xyz, selected(t)]
        if bus and tuple(xyz) in priority_id:
            k = priority_id[tuple(xyz)]
            assert not added[k], (obj.id, added[k])
            added[k] = row
            nodes.update(refs)
            continue
        if not island:
            continue
        highway[h] += 1
        if h in FOOT:
            foot.append(row)
        else:
            adjacent.append(row)
        nodes.update(refs)
    assert all(added), [i for i, r in enumerate(added) if not r]
    print('Additional bus', len(added), 'walk', len(foot), 'other', len(adjacent),
          'exits', len(junctions), 'ways by type', highway, flush=True)
    controls = {}
    stream = osm.FileProcessor(path, osm.osm.NODE).with_filter(osm.filter.IdFilter(list(nodes)))
    for obj in stream:
        if obj.tags and (t := selected(obj.tags)):
            controls[obj.id] = t
    print('Additional controls', len(controls), flush=True)
    data = dict(timestamp=VERSION, priority=added, foot=foot, adjacent=adjacent,
                controls=controls, junctions=junctions)
    with gzip.open(folder / 'roads-supplement.json.gz', 'wt', compresslevel=5) as dst:
        json.dump(data, dst, separators=(',', ':'))


if __name__ == '__main__':
    main()
