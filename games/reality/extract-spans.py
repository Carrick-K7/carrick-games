"""Recover the way IDs and neighbours of the pedestrian bridges in streets.bin.

Use on the same edition as the road network. Keep the intermediate, including
unmatched staircase geometry, outside the game.
"""
import argparse
import collections
import gzip
import json
from pathlib import Path

import osmium as osm

parser = argparse.ArgumentParser()
parser.add_argument("pbf", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
source = Path(__file__).parent / "dist/sg/streets.bin"
paths = json.loads(gzip.decompress(source.read_bytes()))[3]
ids = {tuple(p): i for i, (kind, p) in enumerate(paths) if kind == 3}
assert len(ids) == sum(kind == 3 for kind, _ in paths)
timestamp = osm.io.Reader(str(args.pbf)).header().get("osmosis_replication_timestamp")
assert timestamp == "2026-12-16T21:21:18Z"

spans, stairs, connections = {}, [], collections.defaultdict(list)
reader = (osm.FileProcessor(str(args.pbf), osm.osm.NODE | osm.osm.WAY).with_locations()
          .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
          .with_filter(osm.filter.TagFilter(("highway", "steps"), ("highway", "footway"),
                                            ("highway", "cycleway"), ("highway", "path"))))
for el in reader:
    t = el.tags
    if len(el.nodes) < 2 or not el.nodes[0].location.valid():
        continue
    if not (103.54 < el.nodes[0].lon < 104.11 and 1.17 < el.nodes[0].lat < 1.49):
        continue
    if t.get("access") in ("private", "no") or t.get("indoor") == "yes":
        continue
    if t.get("foot") == "no" and t.get("bridge", "no") == "no":
        continue
    nodes = [n for n in el.nodes if n.location.valid()]
    if t.get("oneway") == "-1":
        nodes.reverse()
    if len(nodes) < 2:
        continue
    steps = t.get("highway") == "steps"
    if not steps and t.get("bridge", "no") == "no":
        connections[nodes[0].ref].append(el.id)
        connections[nodes[-1].ref].append(el.id)
        continue
    p = [v for n in nodes for v in (round((n.lon-103.82)*1112900),
                                    round((1.35-n.lat)*1105750))]
    tags = {k: v for k, v in t if k in ("bridge", "highway", "foot", "layer", "covered", "lit",
            "width", "incline", "step_count", "level", "wheelchair", "ramp", "surface")}
    row = [el.id, [n.ref for n in nodes], tags]
    if steps:
        stairs.append(row + [p])
    elif tuple(p) in ids:
        spans[ids[tuple(p)]] = row
assert set(ids.values()) == set(spans), set(ids.values()) - set(spans)
endpoints = {n for _, nn, _ in spans.values() for n in nn}
linked = [s for s in stairs if s[1][0] in endpoints or s[1][-1] in endpoints]
more = {n for _, nn, _, _ in linked for n in (nn[0], nn[-1])}
linked = [s for s in stairs if s[1][0] in more or s[1][-1] in more]
links = {n: connections[n] for n in more if n in connections}
data = dict(timestamp=timestamp, spans=spans, stairs=linked, links=links)
args.output.write_bytes(gzip.compress(json.dumps(data, separators=(",", ":")).encode(), mtime=0))
print("Bridges", len(spans), "stair sections", len(linked), "links", len(links))
