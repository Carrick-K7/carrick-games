"""Prepare OSM sources for the access-road replay in roads-access.mjs.

Keep the first 143,584 indexed ways and the 479 priority links in place.
Only test additional ways. No coordinate search can create a connection.
"""
import collections
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys

from roads_survey import read, save, DIST


spec = spec_from_file_location('rules', Path(__file__).with_name('roads-rules.py'))
r = module_from_spec(spec)
spec.loader.exec_module(r)


def shape(tags):
    h = tags['highway']
    aisle = tags.get('service') == 'parking_aisle'
    link = h.endswith('_link')
    k = {'motorway_link': 0, 'trunk_link': 1, 'primary_link': 2}.get(h, 6)
    one = tags.get('oneway', 'yes' if k == 0 else None) in ('yes', '1', '-1', 'true')
    n = int(r.number(tags.get('lanes'))) or (1 if one else 2)
    width = r.number(tags.get('width'))
    # The narrow end of LTA's parking-aisle design range, used only
    # where OSM gives neither a kerb width nor measured lane widths.
    if not width:
        width = max(3.6 if one else 6, n * 3.) if aisle else 3.5*n if link else 3.2*n
    flags = int(one) | (8 if link else 0)
    assert 1 <= n <= 8 and 1 < width < 33, tags
    return k, round(width * 10), n, flags


def reason(t):
    h = t['highway']
    if h in ('proposed', 'construction'):
        return h
    if h in ('corridor', 'bridleway'):
        return 'nonMotor'
    if t.get('service') == 'emergency_access':
        return 'emergency'
    if not (r.modes(t, 6) & r.VEHICLES):
        return 'permission'
    if (t.get('tunnel') not in (None, 'no', 'building_passage') or t.get('layer') not in (None, '0')
            or t.get('bridge') not in (None, 'no') or t.get('level') not in (None, '0')
            or t.get('location') == 'underground' or t.get('indoor') == 'yes'):
        return 'otherLevel'
    return None


def main(folder):
    source = read(folder / 'roads-supplement.json.gz')
    primary = read(folder / 'movements.json.gz')
    assert source['timestamp'] == primary['timestamp'] == r.src.VERSION
    catalog = read(DIST / 'sg/roads.bin')
    base = catalog[1]
    references = [v[0] for v in primary['paths']]
    for oid, refs, coords, t in source['priority']:
        base.append([6, 0, 0, 16, 0, coords])
        references.append(refs)
    assert len(references) == len(base) == 144063
    existing = set()
    positions = collections.defaultdict(set)
    nodes = collections.defaultdict(list)
    selected = []
    rejected = collections.defaultdict(list)
    need = set()
    for oid, refs, p, t in source['adjacent']:
        why = reason(t)
        if why:
            rejected[why].append(oid)
            continue
        selected.append((oid, refs, p, t))
        need.update(refs)
    for i, refs in enumerate(references):
        xy = base[i][5]
        for j, n in enumerate(refs):
            positions[tuple(xy[2*j:2*j+2])].add(n)
            if n in need:
                nodes[n].append([i, 2*j])
        existing.update(zip(refs, refs[1:]))
        existing.update(zip(refs[1:], refs))
    chosen = []
    first = {}
    for oid, refs, p, t in sorted(selected):
        if any(x in existing for x in zip(refs, refs[1:])):
            rejected['sharedEdge'].append(oid)
            continue
        if len(set(zip(p[::2], p[1::2]))) < 2:
            rejected['subDecimetre'].append(oid)
            continue
        # Retain existing keys. Only a different OSM node at that
        # rounded point receives a new alias, also for supplemental pairs.
        aliases = []
        for j, n in enumerate(refs):
            k = tuple(p[2*j:2*j+2])
            old = positions.get(k)
            if old and (len(old) > 1 or n not in old) or not old and first.setdefault(k, n) != n:
                aliases.extend((2*j, n))
        k, width, lanes, flags = shape(t)
        modes = r.modes(t, k)
        coach = t.get('bus') in r.PERMITTED or t.get('psv') in r.PERMITTED
        # A bus interchange can use the parking_aisle service subtype
        # for authorised bus exits. Do not fold those into car parking.
        bus_only = (modes & r.VEHICLES) == r.BUS
        if bus_only:
            flags |= 16
        lot = not bus_only and (t.get('service') in ('parking_aisle', 'drive-through')
                                or t.get('access') == 'destination')
        fields = [int(r.number(t.get('maxspeed'))), t.get('turn:lanes', t.get('turn:lanes:forward', '')),
                  t.get('turn:lanes:backward', ''), t.get('junction', ''), t.get('highway', ''),
                  t.get('destination', ''), t.get('service', ''), t.get('sidewalk', '')]
        chosen.append([oid, refs, p, k, width, lanes, flags, t.get('name', ''), fields,
                       int(lot), aliases, modes, coach])
    # Relations exclusively between new links were outside the original
    # extractor. Read those too, retaining every member and its OSM role.
    keys = {row[0] for row in chosen} | {row[0] for row in source['priority']}
    existing_relations = {row[0] for row in primary['restrictions']}
    extra = []
    osm = r.src.osm
    path = str(folder / 'sg-261216.osm.pbf')
    stream = osm.FileProcessor(path, osm.osm.RELATION).with_filter(osm.filter.KeyFilter('type'))
    for rel in stream:
        if rel.id in existing_relations or not rel.tags['type'].startswith('restriction'):
            continue
        members = [(m.type, m.ref, m.role) for m in rel.members]
        if any(k == 'w' and ref in keys for k, ref, _ in members):
            extra.append([rel.id, r.src.selected(rel.tags), members])
    save(folder / 'roads-extra-turns.json.gz', extra)
    print('Additional turn relations', len(extra))
    controls = source['controls'] | primary['controls']
    gates = {k: r.modes(t) for k, t in controls.items() if int(k) in need and r.modes(t) != r.ALL}
    assert sum(map(len, rejected.values())) + len(chosen) == len(source['adjacent'])
    print('Potential access roads', len(chosen), 'nodes on indexed roads', len(nodes), 'gates', len(gates),
          {k: len(v) for k, v in rejected.items()})
    priorities = [row[1] for row in source['priority']]
    local = [[i, points] for i, (points, t) in enumerate(primary['paths'])
             if (t.get('access') == 'destination' or t.get('motor_vehicle') == 'destination')
             and r.modes(t, base[i][0]) & r.VEHICLES]
    save(folder / 'roads-access.json.gz', dict(date=source['timestamp'], rows=chosen, at=nodes, priorities=priorities, local=local,
                                               gates=gates, rejected=rejected))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
