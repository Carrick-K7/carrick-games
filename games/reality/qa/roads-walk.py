"""Extract directed pedestrian links from the same OSM edition as the roads.

This stage keeps node identities even where two points round to the same
coordinate. A later stage checks the actual game geometry and elevations.
"""
from collections import Counter
import gzip
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import sys

spec = spec_from_file_location('rules', Path(__file__).with_name('roads-rules.py'))
rules = module_from_spec(spec)
spec.loader.exec_module(rules)
F = rules.FOOT
read = rules.src.read_gz
root = rules.ROOT / 'dist'


def access(t):
    if t.get('locked:conditional') or t.get('foot:backward:conditional'):
        # No path through an unresolved timed lock or directional-only gate.
        return [0]
    if 'closed' in t.get('opening_hours', ''):
        t = dict(t, opening_hours=t['opening_hours'].replace('closed', 'off'))
    if t.get('barrier') in ('wicket_gate', 'turnstile', 'full-height_turnstile',
                             'jersey_barrier', 'yes') and not any(
            k in t for k in ('access', 'foot', 'locked', 'opening_hours')):
        return [0]
    raw = rules.rule(t, 7)
    events = [v for v in raw[5] if v[0] & F] if len(raw) > 5 else []
    return rules.compact([raw[0] & F, 0, 0, 0, 0, events])


def reason(t, profiled):
    if t.get('indoor') not in (None, 'no'):
        return 'indoor'
    if t.get('tunnel') not in (None, 'no', 'building_passage', 'covered'):
        return 'underground'
    if not profiled:
        if t.get('layer') not in (None, '0') or t.get('level') not in (None, '0'):
            return 'unprofiled'
        if t.get('bridge') not in (None, 'no'):
            return 'unprofiled'
    return None


def main(folder):
    src = read(folder / 'roads-supplement.json.gz')
    move = read(folder / 'movements.json.gz')
    assert src['timestamp'] == move['timestamp'] == rules.src.VERSION
    contacts = src['controls'] | move['controls']
    osms = read(root / 'validation/lineage.json.gz')['roads']
    roads = read(root / 'sg/roads.bin')[1]
    for way, (refs, t), w in zip(osms, move['paths'], roads):
        if w[0] == 7:
            src['foot'].append([way, refs, w[5], t])
    spans = {osm for _, osm, *_ in read(root / 'validation/footbridges.json.gz')['details']}
    stairs = json.loads((root / 'sg-walk-data.js').read_text().split('export const stairways=')[1])
    flights = {r[0] for r in stairs}
    nodes, collisions, rows, rejected = {}, set(), [], {}
    counts = Counter()
    for way, refs, p, t in src['foot']:
        off = reason(t, way in spans or way in flights)
        rights = access(t)
        if off or rights == [0]:
            rejected[way] = off or 'access'
            continue
        style = (3 if way in spans else 4 if way in flights else
                 2 if t.get('footway') == 'crossing' or t.get('highway') == 'crossing' else
                 1 if t.get('covered') == 'yes' else 0)
        assert len(refs) * 2 == len(p)
        for i, node in enumerate(refs):
            x, z = p[i*2:i*2+2]
            key = x + z * 10**6
            if nodes.setdefault(key, node) != node:
                collisions.add(key)
        rows.append([way, style, p, refs, rights if rights != [F] else 0])
        counts[style] += 1
    gates = {}
    for r in rows:
        p, refs = r[2], r[3]
        aliases = []
        for i, node in enumerate(refs):
            x, z = p[i*2:i*2+2]
            key = x + z * 10**6
            if key in collisions:
                aliases.extend((2*i, node))
                key = 10**12 + node
            tags = contacts.get(str(node))
            if tags:
                rights = access(tags)
                if rights != [F]:
                    gates[key] = rights
        r[3] = aliases or 0
    print('Walkways', len(rows), 'kinds', counts, 'coincident', len(collisions),
          'restricted nodes', len(gates), 'time slots', len(rules.windows), 'excluded',
          Counter(rejected.values()), flush=True)
    data = dict(source='© OpenStreetMap contributors, ODbL 1.0', date=src['timestamp'], rows=rows,
                gates=sorted(gates.items()), windows=rules.windows, excluded=rejected)
    with gzip.open(folder / 'walk-source.json.gz', 'wt', compresslevel=3) as dst:
        json.dump(data, dst, separators=(',', ':'))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
