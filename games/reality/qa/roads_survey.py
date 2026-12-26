"""Shared projection onto the Singapore game centre lines for source audits.

The input layer stays separate. Nearest candidates are for comparison;
they cannot add edges to the routing graph.
"""
import gzip
import json
from pathlib import Path

import ijson
import numpy as np
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
PROJECTION = np.array((111290., -110575.))
CENTRE = np.array((103.82, 1.35))


def read(path):
    with gzip.open(path) as f:
        return json.load(f)


def rows(path):
    with path.open('rb') as f:
        yield from ijson.items(f, 'features.item', use_float=True)


def xy(coords):
    return (np.asarray(coords, dtype=float)[..., :2]-CENTRE)*PROJECTION


def coords(points):
    return [int(round(v * 10)) for v in points.reshape(-1)]


def save(path, data):
    body = json.dumps(data, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()
    path.write_bytes(gzip.compress(body, mtime=0))


def points(folder, name):
    props, positions = [], []
    for r in rows(folder / (name + '.geojson')):
        p = r['properties']
        assert r['geometry']['type'] == 'Point'
        positions.append(r['geometry']['coordinates'][:2])
        props.append(p)
    return xy(positions), props


def tag_values(p, key):
    return np.asarray([v.get(key) for v in p])


class Roads:
    def __init__(self):
        self.names, self.roads, _, _ = read(DIST / 'sg/roads.bin')
        priority = json.loads((DIST / 'sg-priority.js').read_text().split('=>', 1)[1])
        self.roads.extend(priority)
        self.osm = read(DIST / 'validation/lineage.json.gz')['roads'] + read(
            ROOT / 'qa/roads-relations.json.gz')['supplement']
        assert len(self.roads) == len(self.osm) == 144063
        header, access = (DIST / 'sg-access-data.js').read_text().split('=>', 1)
        widths, ends = [dict(json.loads(header.split('const '+key+'=new Map(')[1].split(')')[0]))
                        for key in ['usableWidths', 'endCaps']]
        names = {name: i for i, name in enumerate(self.names)}
        for oid, k, width, lanes, flags, name, p, *_ in json.loads(access):
            if name and name not in names:
                names[name] = len(self.names)
                self.names.append(name)
            for j in range(2, len(p)):
                p[j] += p[j-2]
            if oid in ends:
                p[-2:] = ends[oid]
            self.roads.append([k, widths.get(oid, width), lanes, flags, names[name] if name else 0, p, 0])
            self.osm.append(oid)
        assert self.osm[144063:] == read(ROOT / 'qa/roads-open.json.gz')['ids']
        # Geometry kept in lockstep with indexData() for the one adjusted
        # Mandai service lane. No new vertex, lane or road is introduced.
        assert self.roads[140972][5][:6] == [-44437, -65043, -44402, -64956, -43596, -64327]
        self.roads[140972][5][2:6] = [-44356, -65014, -43557, -64378]
        self.properties = np.asarray([r[:5] for r in self.roads], dtype=np.int32)
        self.kind, self.width, self.lanes, self.flags, self.name = self.properties.T
        self.width = self.width * .1
        self.one = (self.flags & 1) != 0
        self.vertex = np.asarray([k for r in self.roads for k in r[5]], dtype=float).reshape(-1, 2) * .1
        self.start = np.cumsum([0]+[len(r[5])//2 for r in self.roads])
        index = np.arange(len(self.vertex))
        use = np.ones(len(index), dtype=bool)
        use[self.start[1:] - 1] = False
        index = index[use]
        diff = self.vertex[index+1]-self.vertex[index]
        length = np.hypot(diff[:, 0], diff[:, 1])
        ok = length > .02
        self.index = index[ok]
        self.p = self.vertex[self.index]
        self.length = length[ok]
        self.u = diff[ok] / self.length[:, None]
        self.road = np.searchsorted(self.start, self.index, 'right') - 1
        self.local = self.index - self.start[self.road]
        self.lengths = np.bincount(self.road, weights=self.length, minlength=len(self.roads))
        at = np.cumsum(self.lengths)-self.lengths
        self.offset = np.cumsum(self.length)-self.length-at[self.road]
        self._tree = None

    def shape(self, i):
        return self.vertex[self.start[i]:self.start[i+1]]

    def sample(self, step, include_end=False):
        n = np.maximum(1, np.ceil(self.length / step).astype(int))
        counts = n + int(include_end)
        sub = np.repeat(np.arange(len(n)), counts)
        t = np.arange(len(sub))-(np.cumsum(counts)-counts)[sub]
        d = self.length[sub]*(t+(0 if include_end else .5))/n[sub]
        return sub, d, self.p[sub]+self.u[sub]*d[:, None]

    def candidates(self, p, count=24):
        if self._tree is None:
            self._edges, _, cloud = self.sample(8)
            self._tree = cKDTree(cloud)
        _, near = self._tree.query(p, k=count, workers=2)
        edges = self._edges[near]
        delta = p[:, None, :] - self.p[edges]
        direction = self.u[edges]
        actual = self.length[edges]
        t = np.sum(delta * direction, axis=-1)
        along = np.clip(t, 0, actual)
        gap = np.abs(t-along)
        left = direction[..., 1]*delta[..., 0]-direction[..., 0]*delta[..., 1]
        road = self.road[edges]
        return road, edges, along, gap, left, direction


def orientation(folder):
    net = Roads()
    for name in ('Arrow', 'WordMarkings', 'Signs'):
        pos, props = points(folder, name)
        angle = np.radians(np.asarray([v['BEARG_NUM'] or 0 for v in props]))
        head = np.column_stack((np.sin(angle), -np.cos(angle)))
        valid, differences = [], []
        for i in range(0, len(pos), 5000):
            j = i+5000
            r, e, d, g, side, u = net.candidates(pos[i:j], 12)
            rank = g*g + side*side
            m = np.arange(len(r)), np.argmin(rank, axis=1)
            same = np.sum(head[i:j] * u[m], axis=1)
            cross = head[i:j, 0]*u[m][:, 1]-head[i:j, 1]*u[m][:, 0]
            err = np.degrees(np.arctan2(cross, same)) % 360
            valid.append(net.one[r[m]] & (np.sqrt(rank[m]) < 12) & (net.kind[r[m]] <= 5))
            differences.append(err)
        keep = np.concatenate(valid)
        a = np.concatenate(differences)[keep]
        print(name, 'one-way matches', len(a), 'bearing relative to travel (15° bins)',
              np.histogram((a+7.5) % 360, bins=np.arange(0, 361, 15))[0].tolist(), flush=True)


if __name__ == '__main__':
    import sys
    orientation(Path(sys.argv[1]))
