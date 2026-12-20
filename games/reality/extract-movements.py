"""Recover the real OSM node references, directions, access and turn rules.

Write the intermediate outside the app. Never treat coincident projected
geometry as a shared OSM node. See DATA.md for the fixed PBF edition.
"""
import argparse
import gzip
import json
from pathlib import Path

import osmium as osm


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    root = Path(__file__).parent / "dist"
    roads = read(root / "sg/roads.bin")[1]
    ids = read(root / "validation/lineage.json.gz")["roads"]
    index = {key: i for i, key in enumerate(ids)}
    assert len(index) == len(roads)
    timestamp = osm.io.Reader(str(args.source)).header().get("osmosis_replication_timestamp")
    assert timestamp == "2026-12-16T21:21:18Z", timestamp
    keys = {"access", "access:conditional", "vehicle", "motor_vehicle", "motorcar",
            "bus", "psv", "taxi", "foot", "oneway", "highway", "busway", "service",
            "barrier", "locked", "opening_hours", "junction", "lanes", "turn",
            "restriction", "except", "bicycle", "footway", "sidewalk", "maxheight",
            "maxweight", "maxlength", "maxwidth", "width", "layer", "indoor", "toll"}

    def tags(obj):
        return {t.k: t.v for t in obj.tags if t.k.split(":")[0] in keys}

    paths = [None] * len(ids)
    nodes = set()
    fp = osm.FileProcessor(str(args.source), osm.osm.WAY).with_filter(osm.filter.IdFilter(ids))
    for w in fp:
        j = index[w.id]
        refs = [n.ref for n in w.nodes]
        if w.tags.get("oneway") == "-1":
            refs.reverse()
        assert len(refs) * 2 == len(roads[j][5]), w.id
        paths[j] = [refs, tags(w)]
        nodes.update(refs)
    assert all(paths)
    print("Ways", len(paths), "nodes", len(nodes), flush=True)
    locations, barriers = {}, {}
    fp = osm.FileProcessor(str(args.source), osm.osm.NODE).with_filter(osm.filter.IdFilter(list(nodes)))
    for n in fp:
        locations[n.id] = [round((n.lon - 103.82)*111290*10), round((1.35 - n.lat)*110575*10)]
        if n.tags:
            t = tags(n)
            if t:
                barriers[n.id] = t
    for i, (refs, _) in enumerate(paths):
        a = [c for ref in refs for c in locations[ref]]
        assert a == roads[i][5], (i, ids[i])
    print("Node geometry matched. Tagged", len(barriers), flush=True)
    relations = []
    fp = osm.FileProcessor(str(args.source), osm.osm.RELATION).with_filter(osm.filter.KeyFilter("type"))
    for rel in fp:
        if not rel.tags["type"].startswith("restriction"):
            continue
        members = [(m.type, m.ref, m.role) for m in rel.members]
        if any(k == "w" and ref in index for k, ref, role in members):
            relations.append([rel.id, tags(rel), members])
    print("Turn relations", len(relations), flush=True)
    data = dict(timestamp=timestamp, paths=paths, controls=barriers, restrictions=relations)
    args.output.write_bytes(gzip.compress(json.dumps(data, separators=(",", ":")).encode(), 6, mtime=0))


if __name__ == "__main__":
    main()
