"""Cross-check every indexed Singapore way without manufacturing a graph edge.

Government map lines have a drawing direction. Their direction is never
treated as a traffic rule. Arrows and marked words have a separate bearing.
Keep disagreements, unpaired endpoints and out-of-scope local streets.
"""
from collections import Counter, defaultdict
from pathlib import Path
import re
import sys

import numpy as np
from scipy.spatial import cKDTree

from roads_survey import Roads, xy, coords, read, rows, points, save, ROOT, DIST


def clean(s):
    return re.sub('[^0-9A-Z ]+', '', (s or '').upper()).strip()


def national(folder, key):
    source = []
    for r in rows(folder / (key + '.geojson')):
        p = r['properties']
        kind = p['FOLDERPATH'].split('/')[-1]
        if kind not in ('Major_Road', 'Expressway', 'Expressway_Sliproad'):
            continue
        assert r['geometry']['type'] == 'LineString'
        source.append([p['OBJECTID'], p['NAME'], kind, p['INC_CRC'], p['FMEL_UPD_D'],
                       coords(xy(r['geometry']['coordinates']))])
    return source


def compare(a, b):
    def key(q):
        return (q[1], q[2], tuple(q[5]))
    first = {key(v): v for v in a}
    second = {key(v): v for v in b}
    updated = [second[k][0] for k in second.keys() & first if first[k][3] != second[k][3]]
    return dict(added=sorted(v[0] for k, v in second.items() if k not in first),
                removed=sorted(v[0] for k, v in first.items() if k not in second),
                changedMetadata=sorted(updated),
                unchanged=sum((Counter(map(key, a)) & Counter(map(key, b))).values()))


def sample(a):
    d = np.diff(a, axis=0)
    lens = np.hypot(*d.T)
    total = lens.sum()
    assert total > 0
    at = np.linspace(0, total, max(2, int(np.ceil(total/8))+1))
    xs = np.r_[0, lens.cumsum()]
    q = np.column_stack([np.interp(at, xs, v) for v in a.T])
    v = np.gradient(q, axis=0)
    return q, v / np.maximum(.01, np.hypot(*v.T))[:, None], total


def national_matches(net, layer):
    game_names = [clean(s) for s in net.names]
    name_id = {s: i for i, s in enumerate(game_names)}
    data, heads, labels, bounds, lengths = [], [], [], [0], []
    for item in layer:
        pts, d, total = sample(np.asarray(item[5]).reshape(-1, 2)*.1)
        data.append(pts)
        heads.append(d)
        lengths.append(total)
        labels.extend([name_id.get(clean(item[1]), -1)]*len(pts))
        bounds.append(bounds[-1]+len(pts))
    data, heads, labels = np.vstack(data), np.vstack(heads), np.asarray(labels)
    result = []
    for start in range(0, len(labels), 4000):
        sl = slice(start, start+4000)
        r, _, _, gap, side, direction = net.candidates(data[sl], 24)
        same = np.sum(heads[sl, None, :]*direction, axis=-1)
        angle = np.arccos(np.minimum(1, np.abs(same)))
        lateral = np.hypot(side, gap)
        error = np.hypot(gap, np.maximum(0, np.abs(side)-net.width[r]*.5))
        match = net.name[r] == labels[sl, None]
        # Prefer a short, aligned road over a same-name road across a
        # river or viaduct. Count the mismatch explicitly in the result.
        score = .42*lateral + error + 4.5*angle + np.where(match, 0, 3) + (net.kind[r] >= 6)*9
        m = np.arange(len(r)), np.argmin(score, axis=1)
        result.append(np.column_stack([r[m], np.rint(lateral[m]*10), np.rint(error[m]*10),
                                        np.rint(np.degrees(angle[m])), np.sign(same[m]), match[m]]).astype(int))
    compare = np.vstack(result)
    labels = sorted(set(q[1] for q in layer))
    by_name = {s: i for i, s in enumerate(labels)}
    details, gaps = [], []
    seen_by = defaultdict(set)
    for j, (obj, name, kind, crc, updated, _) in enumerate(layer):
        start, end = bounds[j:j+2]
        row = compare[start:end]
        # SLA has both unseparated and dual carriageway features. Keep
        # both ends, within-road correspondences and every long gap.
        ok = (row[:, 2] <= 70) & (row[:, 3] <= 44)
        exact = ok & (row[:, 5] > 0)
        run, ids = [], []
        for k, (id_, gap, width_error, angle, sign, same) in enumerate(row.tolist()):
            if ok[k]:
                v = (id_+1)*sign
                if not ids or v != ids[-1]:
                    ids.append(v)
                seen_by[id_].add(obj)
            elif not run or run[-1][-1] != k-1:
                run.append([k, k])
            else:
                run[-1][1] = k
        step = lengths[j]/(len(row)-1)
        for lo, hi in run:
            p = data[start+lo]
            q = data[start+hi]
            extent = (hi-lo + .5*(lo > 0)+.5*(hi+1 < len(row)))*step
            gaps.append([obj, round(lo*step*10), round(extent*10), *coords(np.r_[p, q]),
                         int(max(row[lo:hi+1, 2])), int(max(row[lo:hi+1, 3]))])
        details.append([obj, by_name[name], kind, round(lengths[j]*10), len(row), int(ok.sum()),
                        int(exact.sum()), row[0].tolist(), row[-1].tolist(), ids])
    return dict(names=labels, rows=details, gaps=gaps), seen_by


def labels(net, folder):
    # URA's planning layer contains disconnected text runs. Preserve
    # each fragment instead of joining strings from intersecting roads.
    text = [s for s in rows(folder / 'RoadName.geojson')]
    tokens = [set(clean(s).split()) for s in net.names]
    abbreviations = dict(AVE='AVENUE', RD='ROAD', ST='STREET', JLN='JALAN', LOR='LORONG',
                         DR='DRIVE', CRES='CRESCENT', CL='CLOSE', PL='PLACE', EXPY='EXPRESSWAY')
    q, vectors = [], []
    for r in text:
        a = xy(r['geometry']['coordinates'])
        q.append(a.mean(axis=0))
        v = a[-1]-a[0]
        vectors.append(v / max(.1, np.hypot(*v)))
    q, vectors = np.asarray(q), np.asarray(vectors)
    out, matched = [], defaultdict(set)
    for i in range(0, len(text), 1200):
        sl = slice(i, i+1200)
        roads, _, _, gap, side, direction = net.candidates(q[sl], 120)
        angle = np.arccos(np.clip(np.abs(np.sum(vectors[sl, None, :]*direction, axis=-1)), 0, 1))
        dist = np.hypot(gap, side)
        for j, record in enumerate(text[sl]):
            p = record['properties']
            words = {abbreviations.get(w, w) for w in clean(p['TEXTSTRING']).split()}
            found = []
            if words:
                for r, a, d in zip(roads[j], angle[j], dist[j]):
                    if d < 65 and a < .82 and words <= tokens[net.name[r]]:
                        found.append((d+a*18, int(r), round(d*10)))
            if found:
                _, id_, distance = min(found)
                matched[id_].add(p['OBJECTID'])
                out.append([p['OBJECTID'], id_, distance])
            else:
                out.append([p['OBJECTID'], -1])
    return out, matched


def directional(net, folder):
    support = Counter()
    matches, opposition = {}, {}
    for name in ['Arrow', 'WordMarkings']:
        p, props = points(folder, name)
        angle = np.radians(np.asarray([v['BEARG_NUM'] or 0 for v in props]))
        head = np.column_stack((np.sin(angle), -np.cos(angle)))
        details, conflicts = [], []
        for i in range(0, len(p), 4800):
            sl = slice(i, i+4800)
            r, _, _, gap, side, direction = net.candidates(p[sl], 20)
            dot = np.sum(head[sl, None, :]*direction, axis=-1)
            diff = np.arccos(np.clip(np.abs(dot), 0, 1))
            # Use the physical centre and its axis only. Do not prefer
            # a permitted traffic direction when checking the bearing.
            score = np.hypot(side, gap)*.38 + np.maximum(0, np.abs(side)-net.width[r]*.5) + gap + diff*8
            a = np.arange(len(r)), np.argmin(score, axis=1)
            for j, (id_, lateral, end, ang, cosine) in enumerate(zip(r[a], side[a], gap[a], diff[a], dot[a])):
                s = 1 if cosine >= 0 else -1
                oid = props[i+j]['OBJECTID_1']
                if not np.isfinite(cosine) or ang > .55 or end > 4 or abs(lateral) > net.width[id_]*.5+1.6:
                    details.append([oid, 0])
                    continue
                code = (int(id_)+1)*s
                details.append([oid, code])
                support[code] += 1
                if s < 0 and net.one[id_]:
                    # Keep the nearest mismatch and independently check
                    # for another aligned lane at comparable distance.
                    near = (gap[j] <= 4) & (np.abs(side[j]) <= net.width[r[j]]*.5+1.6)
                    legal = (~net.one[r[j]] | (dot[j] >= 0)) & (diff[j] < .55) & near
                    possible = int(np.argmin(np.where(legal, score[j], np.inf))) if legal.any() else None
                    candidate = 0
                    if possible is not None:
                        candidate = (int(r[j, possible])+1)*(1 if dot[j, possible] >= 0 else -1)
                    conflicts.append([oid, int(id_), candidate, *coords(p[i+j]),
                                      round(float(props[i+j]['BEARG_NUM'] or 0)*10)])
        matches[name] = details
        opposition[name] = conflicts
    return matches, support, opposition


def duplicates(refs, net):
    exact, nearby, shared = [], [], defaultdict(set)
    indexed = {}
    for i, seq in enumerate(refs):
        key = min(tuple(seq), tuple(reversed(seq)))
        if key in indexed:
            exact.append([indexed[key], i])
        else:
            indexed[key] = i
        for a, b in zip(seq, seq[1:]):
            shared[(min(a, b), max(a, b))].add(i)
    reused = [[a, b, sorted(list(v))] for (a, b), v in shared.items() if len(v) > 1]
    # Identify possible duplicates with different IDs. A separate carriageway
    # or upper deck is kept in the list for review, never auto-deleted.
    endpoints = np.column_stack((net.vertex[net.start[:-1]], net.vertex[net.start[1:]-1]))
    tree = cKDTree(np.vstack([endpoints, endpoints[:, [2, 3, 0, 1]]]))
    n = len(refs)
    for a, b in tree.query_pairs(1.45, output_type='ndarray'):
        i, j = int(a), int(b)
        if i >= n or i == j % n or j >= n and i > j % n:
            continue
        j %= n
        if min(net.lengths[i], net.lengths[j]) < 2:
            continue
        if abs(net.lengths[i]-net.lengths[j]) > 2.1:
            continue
        px, py = net.shape(i), net.shape(j)
        if np.linalg.norm(px.mean(axis=0)-py.mean(axis=0)) > 2.1:
            continue
        nearby.append([i, j])
    return dict(exact=exact, shared=reused, nearby=sorted(nearby))


def review(net, sla, layer, folder):
    # Compare a second time over the same positions, using a wider
    # window. This identifies candidate realignments, not replacement
    # segments. The original test and residuals remain unchanged.
    orig = {line[0]: line for line in layer}
    raw = read(folder / 'roads-supplement.json.gz')['adjacent']
    known = set(net.osm)
    excluded = {}
    skipped = {oid: why for why, ids in read(ROOT / 'qa/roads-open.json.gz')['rejected'].items()
               for oid in ids}
    points, edges = [], []
    for oid, _, a, tag in raw:
        if oid in known or tag['highway'] in ('corridor', 'bridleway'):
            continue
        if tag['highway'] == 'construction' and tag.get('construction') in ('footway', 'cycleway', 'path', 'pedestrian'):
            continue
        p = np.asarray(a).reshape(-1, 2)*.1
        if not np.any(np.diff(p, axis=0)):
            continue
        q, direction, _ = sample(p)
        points.append(q)
        edges.extend((oid, unit[0], unit[1]) for unit in direction)
        excluded[oid] = invname(tag.get('name'))
    points, edges = np.vstack(points), np.array(edges)
    tree = cKDTree(points)
    names = np.array([invname(w) for w in net.names])
    result = []
    for obj, start, extent, *rest in sla['gaps']:
        line = orig[obj]
        q, direction, total = sample(np.asarray(line[5]).reshape(-1, 2)*.1)
        step = total/(len(q)-1)
        lo = int(round(start*.1/step))
        hi = min(len(q), lo+max(1, int(round(extent*.1/step))))
        q, d = q[lo:hi], direction[lo:hi]
        r, _, _, gap, side, head = net.candidates(q, 240)
        axis = np.abs(np.sum(d[:, None, :]*head, axis=-1))
        dist = np.hypot(gap, side)
        name = invname(line[1])
        named = (names[net.name[r]] == name) if name else np.zeros_like(r, dtype=bool)
        main = net.kind[r] < 6
        same = (axis > .74) & named
        score = dist + np.maximum(0, 1-axis)*80 + np.where(main, 0, 14) + np.where(same, 0, 12)
        keep = (np.arange(len(q)), np.argmin(score, axis=1))
        road = r[keep]
        close = (axis[keep] > .74) & (dist[keep] < 46) & main[keep]
        match = same[keep] & (dist[keep] < 90)
        span = round(10*np.median(dist[keep]))
        peak = round(10*np.max(dist[keep]))
        paths = list(dict.fromkeys(int(v) for v in road))
        gap0, j = tree.query(q, k=26)
        align = np.abs(np.sum(edges[j, 1:]*d[:, None, :], axis=-1))
        near = (align > .80) & (gap0 <= 16)
        source = []
        for j0, ok in zip(j, near):
            source.extend(int(i) for i in edges[j0[ok], 0])
        extra = sorted(set(source))
        assoc = Counter(skipped[v] for v in source if excluded[v] == name)
        if assoc and np.mean(near.any(axis=1)) >= .5 and not np.mean(match & (dist[keep] < 18)) > .8:
            kind = assoc.most_common(1)[0][0]
        elif np.mean(match) > .54:
            kind = 'offset' if span < 200 else 'shift'
        elif np.mean(close) > .54:
            kind = 'aligned'
        elif name == 'PUNGGOLROAD' and obj in (71958, 66810, 71577, 70008):
            # JTC permanent closure, 26 August 2018. See roads-sources.md.
            kind = 'footConversion'
        elif obj == 67397 and set(paths) == {15867, 10971}:
            # Clementi Road crosses this bend. Both sides of the
            # divided intersection are explicit in the road inventory.
            kind = 'ClementiJunction'
        elif extent <= 170 and peak < 400:
            kind = 'join'
        else:
            kind = 'unmatched'
        result.append([kind, span, peak, paths, [[v, skipped[v]] for v in extra]])
    return result


def invname(name):
    return clean(name).replace(' ', '').replace('UNNAMEDROAD', '')


def main(folder):
    net = Roads()
    game = read(DIST / 'validation/junctions.json.gz')
    access = read(ROOT / 'qa/roads-open.json.gz')
    refs = [np.cumsum(r).tolist() for r in game['refs']+access['priorityRefs']+access['refs']]
    assert len(net.roads) == len(refs) == len(net.osm) == 161933
    print('Roads', len(refs), len(net.names), 'names including empty', flush=True)
    old = national(folder, 'NationalMapLine')
    new = national(folder, 'NationalDec')
    revisions = compare(old, new)
    assert len(new) == len(old) == 9195
    print('SLA', len(new), 'changed', {k: len(v) if isinstance(v, list) else v for k, v in revisions.items()}, flush=True)
    official, matched = national_matches(net, new)
    print('official', len(matched), 'segments', len(official['gaps']), 'gaps', flush=True)
    official["reviews"] = review(net, official, new, folder)
    fragments, annotated = labels(net, folder)
    print('URA', len(fragments), 'text runs', len(annotated), 'matched game rows', flush=True)
    directions, surveyed, opposition = directional(net, folder)
    rejected = {oid: why for why, ids in access['rejected'].items() for oid in ids}
    absent = []
    for oid, seq, p, tag in read(folder / 'roads-supplement.json.gz')['adjacent']:
        if oid in rejected:
            absent.append([oid, tag.get('name', ''), tag['highway'], tag.get('oneway', ''), seq[0], seq[-1],
                           *p[:2], *p[-2:], rejected[oid]])
    assert len(absent) == len(rejected)
    repeated = duplicates(refs, net)
    print('Duplicates', {k: len(v) for k, v in repeated.items()}, flush=True)
    names = defaultdict(list)
    roads, unnamed = [], []
    observations = [0, 0, 0]
    for i, w in enumerate(net.roads):
        names[w[4]].append(i)
        if w[4] == 0:
            unnamed.append(i)
        a, b = refs[i][0], refs[i][-1]
        f, rev = surveyed[i+1], surveyed[-i-1]
        if f:
            observations[0] += 1
        if rev and w[3] & 1:
            observations[2] += 1
        elif rev:
            observations[1] += 1
        roads.append([int(net.osm[i]), w[4], int(w[3] & 1), a, b, round(net.lengths[i]*10),
                      len(matched[i]), len(annotated[i]), f, rev])
    totals = dict(roads=len(roads), names=len(names)-1, unnamed=len(unnamed),
                  nominalDirections=int(sum(1 if w[3] & 1 else 2 for w in net.roads)),
                  forward=observations[0], backward=observations[1], contrary=observations[2])
    print(totals, flush=True)
    by_street = []
    for k, ids in sorted(names.items()):
        by_street.append([k, net.names[k], len(ids), sum(roads[j][2] for j in ids),
                          sum(roads[j][5] for j in ids), *[sum(roads[j][m] for j in ids) for m in range(6, 10)]])
    save(folder / 'roads-inventory.json.gz', dict(date='2026-12-26', source='OSM contributors ODbL 1.0, '
         'SLA LTA URA Singapore Open Data Licence', totals=totals, changes=revisions, rows=roads,
         names=by_street, sla=official, ura=fragments, lta=directions, opposition=opposition,
         missing=absent, duplicates=repeated))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
