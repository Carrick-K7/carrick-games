"""Compile Singapore routing permissions from the exact source IDs.

Inputs are private working files produced by extract-movements.py and
roads-extract.py. They contain no player positions or service credentials.
Build into the supplied scratch directory. Review the generated files before
copying them to dist or qa. This tool does not write test expectations.
"""
import calendar
import collections
import datetime
import gzip
import json
import re
import sys
from pathlib import Path

from importlib.util import module_from_spec, spec_from_file_location

spec = spec_from_file_location('source', Path(__file__).with_name('roads-extract.py'))
src = module_from_spec(spec)
spec.loader.exec_module(src)
ROOT = src.ROOT
CAR, TAXI, BUS, FOOT = 1, 2, 4, 8
VEHICLES, ALL = CAR | TAXI | BUS, CAR | TAXI | BUS | FOOT
DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
HOLS, EVE, SKIP_HOLS = 128, 256, 512
PERMITTED = {'yes', 'designated', 'permissive', 'all', 'destination'}
NORMAL_GATES = {'lift_gate', 'toll_booth', 'entrance', 'height_restrictor'}
SOLID = {'bollard', 'block', 'hampshire_gate', 'border_control', 'fence', 'jersey_barrier',
         'planter', 'cycle_barrier', 'full-height_turnstile', 'stile', 'wedge', 'kerb'}
windows = [None]
unresolved = collections.Counter()


def slot(items):
    if items not in windows:
        windows.append(items)
    return windows.index(items)


def day_mask(days):
    if not days:
        return 127
    mask = 0
    for term in days.split(','):
        if term == 'PH':
            mask |= HOLS
        elif term == 'EV':
            mask |= EVE
        else:
            start, _, end = term.partition('-')
            d = DAYS.index(start)
            to = DAYS.index(end) if end else d
            for i in range((to - d) % 7 + 1):
                mask |= 1 << ((d + i) % 7)
    return mask


def hours(value, except_ph=False):
    """OSM interval subset in this snapshot. An overnight period belongs
    to the weekday of the start, including its after-midnight continuation.
    Unsupported opening hours remain closed, never silently 24/7.
    """
    if not value or value == '24/7':
        return 0
    raw = value
    dates = value.split(';')
    special = [re.fullmatch(r'no @ \((\d{4}) ([A-Za-z]{3}) (\d+) (\d+):(\d+)-(\d+):(\d+)\)', part.strip())
               for part in dates]
    if all(special):
        periods = []
        for m in special:
            year, month, day, h, start, end_h, end = m.groups()
            date = datetime.date(int(year), list(calendar.month_abbr).index(month), int(day))
            stamp = (date - datetime.date(1970, 1, 1)).days
            a = int(h) * 60 + int(start)
            b = int(end_h) * 60 + int(end)
            periods.append([127, a, b + (1440 if b < a else 0), stamp])
        return slot(periods)
    value = value.split('@')[-1].strip(' ()').replace('Sat-Sun', 'Sa-Su').replace('Mon-Fri', 'Mo-Fr')
    value = value.replace('am', '').replace('PH -1 day', 'EV').strip()
    value = re.sub(r'\s*-\s*', '-', value)
    value = re.sub(r'\s*,\s*', ',', value)
    value = re.sub(r'(?<=\d),(?=[A-Z])', ';', value)
    parts = [p.strip() for p in value.split(';') if p.strip()]
    skip = except_ph or 'PH off' in parts
    items = []
    if value in ('Mo-Fr "morning"', 'loading_unloading'):
        unresolved[raw] += 1
        return slot([])
    for p in parts:
        if p.endswith(' off'):
            continue
        if p[0].isdigit():
            d, times = '', p
        else:
            d, _, times = p.partition(' ')
        days = day_mask(d) | (SKIP_HOLS if skip else 0)
        for time in (times.strip() or '00:00-24:00').split(','):
            a, b, c, e = map(int, re.fullmatch(r'(\d+):(\d+)-(\d+):(\d+)', time).groups())
            lo = a * 60 + b
            hi = c * 60 + e
            items.append([days, lo, hi if hi > lo else hi + 1440])
    return slot(items)


def modes(tags, cls=None, priority=False):
    barrier = tags.get('barrier')
    highway = tags.get('highway')
    mask = 0
    for mode, order in ((CAR, ('motorcar', 'motor_vehicle', 'vehicle', 'access')),
                        (TAXI, ('taxi', 'psv', 'motorcar', 'motor_vehicle', 'vehicle', 'access')),
                        (BUS, ('bus', 'psv', 'motor_vehicle', 'vehicle', 'access')),
                        (FOOT, ('foot', 'access'))):
        if priority and mode != BUS:
            continue
        # A gate in a private complex may allow motor vehicles generally
        # while still requiring a pass. A PSV marker is not a visitor pass.
        if (mode in (CAR, TAXI) and tags.get('access') in ('private', 'permit', 'military')
                and not (mode == TAXI and tags.get('taxi') == 'yes')):
            continue
        if tags.get('locked') == 'yes' or barrier == 'border_control':
            continue
        if mode == FOOT:
            if tags.get('foot') not in PERMITTED:
                if cls in (0, 1) or highway == 'busway' or barrier in ('fence', 'wall'):
                    continue
                if highway == 'cycleway' and not tags.get('foot'):
                    continue
            if barrier in ('gate', 'swing_gate', 'sliding_gate', 'chain') and (
                    tags.get('foot') not in PERMITTED and tags.get('access') not in PERMITTED and
                    tags.get('locked') != 'no' and not tags.get('opening_hours')):
                continue
        else:
            if cls == 7 or barrier in SOLID or highway == 'busway' and mode != BUS:
                continue
            if barrier and barrier not in NORMAL_GATES and not any(k in tags for k in order):
                if tags.get('locked') != 'no' and not tags.get('opening_hours'):
                    continue
        right = next((tags[k] for k in order if k in tags), None)
        if right is None or right in PERMITTED:
            mask |= mode
    return mask


def number(raw):
    match = re.fullmatch(r'([0-9.]+)\s*m?', raw or '')
    return float(match.group(1)) if match else 0


def rule(t, cls=None, priority=False):
    mask = modes(t, cls, priority)
    dest = VEHICLES if t.get('access') == 'destination' or t.get('motor_vehicle') == 'destination' else 0
    events = []
    if t.get('opening_hours') not in (None, '24/7'):
        events.append([ALL, 0, -hours(t['opening_hours'])])
    for field, target in [('access', ALL), ('motor_vehicle', VEHICLES),
                          ('foot', FOOT), ('locked', ALL), ('oneway', VEHICLES)]:
        condition = t.get(field + ':conditional')
        if not condition:
            continue
        action = condition.split('@')[0].strip()
        effect = 2 if field == 'oneway' else int(field != 'locked' and action in PERMITTED)
        # Keep explicit exceptions more specific than the blanket condition.
        if field != 'foot' and effect == 0:
            if t.get('bus') in PERMITTED:
                target &= ~BUS
            if t.get('taxi') in PERMITTED:
                target &= ~TAXI
        events.append([target, effect, hours(condition)])
    if t.get('access') not in PERMITTED | {None} and t.get('foot') in PERMITTED:
        mask |= FOOT
    if priority:
        mask = BUS
    height = round(number(t.get('maxheight')) * 100)
    weight = round(number(t.get('maxweight')) * 1000)
    width = round(number(t.get('maxwidth')) * 100)
    return compact([mask, dest, height, weight, width, events])


def compact(a):
    while len(a) > 1 and not a[-1]:
        a.pop()
    return a


def restrictions(data, ids, refs):
    indexes = {osm: i for i, osm in enumerate(ids)}
    direct, sequences = [], []
    results = collections.defaultdict(list)
    for rid, tags, members in data:
        source = [indexes.get(k) for obj, k, role in members if obj == 'w' and role == 'from']
        targets = [indexes.get(k) for obj, k, role in members if obj == 'w' and role == 'to']
        via = [indexes.get(k) for obj, k, role in members if obj == 'w' and role == 'via']
        nodes = [k for obj, k, role in members if obj == 'n' and role == 'via']
        if not source or not targets:
            results['incompleteRoles'].append(rid)
            continue
        if None in source + targets + via:
            results['outsideNetwork'].append(rid)
            continue
        cond = tags.get('restriction:conditional')
        kind = (cond or tags.get('restriction') or tags.get('restriction:bus', '')).split('@')[0].strip()
        mask = BUS if 'restriction:bus' in tags and not tags.get('restriction') else VEHICLES
        exc = tags.get('except', '').lower()
        mask &= ~{'psv': TAXI | BUS, 'bus': BUS, 'motorcar': CAR | TAXI}.get(exc, 0)
        if kind.startswith('only_'):
            mask |= 16
        if kind == 'allow_right_turn':
            results['permissive'].append(rid)
            continue
        if not (kind.startswith('no_') or kind.startswith('only_')):
            results['untyped'].append(rid)
            continue
        when = hours(cond or tags.get('access:conditional'), exc == 'ph')
        # Editors can split a single bidirectional way into several
        # segments while retaining all segments in both roles of the
        # original reversal restriction. A Cartesian product here would
        # ban continuing straight, e.g. relation 8932097 on Nanyang Drive.
        if (kind == 'no_u_turn' and not via and len(source) > 1
                and set(source) == set(targets) and not when and mask == VEHICLES):
            results['splitReversal'].append(rid)
            continue
        for fr in source:
            for to in targets:
                seq = [fr, *via, to]
                # A relation can lack via if its members are damaged. Only
                # derive the via from the sole common OSM vertex, never x/z.
                if not via and not nodes and fr != to:
                    common = set(refs[fr]).intersection(refs[to])
                    if len(common) == 1:
                        nodes = list(common)
                if fr == to and not via and kind == 'no_u_turn' and not when and mask == VEHICLES:
                    # Even when the redundant via role is damaged, the two
                    # members expressly prohibit turning back on this way.
                    results['directReversal'].append(rid)
                    continue
                if via:
                    if any(not set(refs[p]).intersection(refs[q]) for p, q in zip(seq, seq[1:])):
                        results['notContiguous'].append(rid)
                        continue
                    sequences.append(compact([seq, mask, when]))
                    results['viaWay'].append(rid)
                elif len(nodes) == 1 and nodes[0] in refs[fr] and nodes[0] in refs[to]:
                    # A split OSM way may be part of a closed loop. A via
                    # at its shared start and end applies to both occurrences.
                    for j, n in enumerate(refs[fr]):
                        if n == nodes[0]:
                            direct.append(compact([fr, 2*j, to, mask, when]))
                    results['viaNode'].append(rid)
                else:
                    results['ambiguousVia'].append(rid)
    return sorted(direct), sorted(sequences), results


def main():
    folder = Path(sys.argv[1])
    movements = src.read_gz(folder / 'movements.json.gz')
    extra = src.read_gz(folder / 'roads-supplement.json.gz')
    assert movements['timestamp'] == extra['timestamp'] == src.VERSION
    ids = src.read_gz(ROOT / 'dist/validation/lineage.json.gz')['roads']
    roads = src.read_gz(ROOT / 'dist/sg/roads.bin')[1]
    n = len(roads)
    refs, tags = map(list, zip(*movements['paths']))
    for i, points, coords, t in extra['priority']:
        ids.append(i)
        refs.append(points)
        tags.append(t)
        roads.append([6, 0, 0, 1 if t.get('oneway') in ('yes', '-1') else 0, 0, coords])
    priority_end = len(roads)
    openings = src.read_gz(folder / 'roads-open.json.gz')
    by_id = {way[0]: way for way in extra['adjacent']}
    assert openings['date'] == src.VERSION
    for osm in openings['ids']:
        i, points, coords, t = by_id[osm]
        h = t['highway']
        cls = {'motorway_link': 0, 'trunk_link': 1, 'primary_link': 2}.get(h, 6)
        ids.append(i)
        refs.append(points)
        tags.append(t)
        roads.append([cls, 0, 0, int(t.get('oneway') in ('yes', '-1')), 0, coords])
    assert len(roads) == len(refs) == len(tags) == len(ids)
    controls = extra['controls'] | movements['controls']
    coords, aliases, gates, tags_to_rule = {}, {}, [], {}
    dictionary, access, other = [], [], []
    for i, (points, t, road) in enumerate(zip(refs, tags, roads)):
        cls = road[0]
        priority = n <= i < priority_end
        expected = (FOOT if cls == 7 else BUS if priority or t.get('highway') == 'busway' else
                    0 if road[3] & 16 else VEHICLES if cls < 2 else ALL)
        a = rule(t, cls, priority)
        if a != [expected]:
            k = json.dumps(a)
            if k not in tags_to_rule:
                tags_to_rule[k] = len(dictionary)
                dictionary.append(a)
            access.append([i, tags_to_rule[k]])
        if any(k in t for k in ('access:lanes', 'bus:lanes', 'lanes:psv', 'busway:left:conditional')):
            other.append([i, t.get('access:lanes', ''), t.get('bus:lanes', ''),
                          hours(t.get('lanes:psv:conditional') or t.get('busway:left:conditional'))])
        assert len(points)*2 == len(road[5])
        for j, node in enumerate(points):
            key = road[5][2*j] + road[5][2*j+1] * 10**6
            if key in coords and coords[key] != node:
                aliases[key] = node
            coords[key] = node
    assert len(aliases) == 8, aliases
    seen = set()
    for i, (road, points) in enumerate(zip(roads, refs)):
        for j, node in enumerate(points):
            if node in seen:
                continue
            seen.add(node)
            t = controls.get(str(node))
            if not t:
                continue
            key = road[5][2*j] + road[5][2*j+1] * 10**6
            if key in aliases:
                key = 10**12 + node
            a = rule(t)
            if a != [ALL] or t.get('barrier') or t.get('highway') in ('turning_circle', 'turning_loop'):
                gates.append([key, a, t.get('barrier', t.get('highway', ''))])
    candidates = set(ids[n:])
    added = [row for row in src.read_gz(folder / 'roads-extra-turns.json.gz')
             if any(k == 'w' and ref in candidates for k, ref, role in row[2])]
    direct, via, proof = restrictions(movements['restrictions'] + added, ids, refs)
    classified = set(n for values in proof.values() for n in values)
    assert len(classified) == len(movements['restrictions']) + len(added)
    print('clock', len(windows), 'openings without exact time', unresolved,
          'ways', len(access), 'rules', len(dictionary), 'nodes', len(gates),
          'turns', len(direct), len(via), 'status', {k: len(v) for k, v in proof.items()})
    def js(rows):
        return '[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows) + '\n]'
    output = ['// © OpenStreetMap contributors, ODbL 1.0. Generated by qa/roads-rules.py.',
              '// 16 Dec 2026 snapshot. Wall-clock periods use Singapore weekday and holiday masks.']
    for name, contents in (('windows', windows), ('permissions', dictionary),
                           ('roadRules', access), ('laneRules', other), ('controls', sorted(gates)),
                           ('viaNode', direct), ('viaWay', via)):
        output.append('export const ' + name + '=' + js(contents))
    (folder / 'sg-rule-data.js').write_text('\n'.join(output) + '\n')
    for k, v in proof.items():
        proof[k] = sorted(set(v))
    report = dict(source='© OpenStreetMap contributors, ODbL 1.0', date=src.VERSION,
                  supplement=ids[n:priority_end], baseRelations=len(movements['restrictions']),
                  accessRelations=[row[0] for row in added], counts={k: len(v) for k, v in proof.items()},
                  uncertainOpenings=unresolved, relationIds=proof)
    text = json.dumps(report, separators=(',', ':')).encode()
    (folder / 'roads-relations.json.gz').write_bytes(gzip.compress(text, mtime=0))


if __name__ == '__main__':
    main()
