"""Join SG frontage and entrance records without moving source footprints.

Use the same edition as sg-street-data.py. Coordinates in the output are
decimetres. Filenames and licensing are documented in qa/address-review.md.
"""

import argparse
import csv
import gzip
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

import osmium as osm
import shapely as sh

base = Path(__file__).resolve().parent.parent / "dist"
categories = ("tourism", "amenity", "shop", "railway", "building", "leisure", "place")
source_fields = [
    "name",
    "name:en",
    "addr:housenumber",
    "addr:street",
    "addr:unit",
    "level",
    "entrance",
    "access",
    "indoor",
    "location",
    "disused",
    "vacant",
    "start_date",
    "end_date",
    "check_date",
    "layer",
    *categories,
]


def raw(file):
    return json.loads(gzip.decompress((base / file).read_bytes()))


def digest(path):
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def pack(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(
        gzip.compress(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0)
    )


def xy(a):
    return (a.lon - 103.82) * 1112900, (1.35 - a.lat) * 1105750


def extract(source, path):
    # Do not retain user, phone, website or contact fields.
    fp = osm.FileProcessor(str(source), osm.osm.NODE | osm.osm.WAY).with_locations()
    fp.with_filter(
        osm.filter.KeyFilter("entrance", "shop", "amenity", "tourism", "building", "addr:housenumber")
    )
    items = []
    for e in fp:
        t = e.tags
        if not (t.get("entrance") or t.get("addr:housenumber") or t.get("name") or t.get("name:en")):
            continue
        if e.is_node():
            x, z = xy(e)
        else:
            if len(e.nodes) < 3 or e.nodes[0].ref != e.nodes[-1].ref:
                continue
            a = [xy(n) for n in e.nodes if n.location.valid()]
            if len(a) < 3:
                continue
            m = sh.Polygon(a).centroid
            if m.is_empty:
                continue
            x, z = m.x, m.y
        if not (-270000 < x < 270000 and -160000 < z < 180000):
            continue
        tags = {k: v for k, v in t if k in source_fields}
        items.append([e.id if e.is_node() else -e.id, str(e.timestamp)[:10], round(x), round(z), tags])
    pack(path, items)
    print("Named and addressed source records", len(items), flush=True)
    return items


def street(s):
    # Preserve the same road abbreviations used by the HDB height join.
    full = "ROAD STREET AVENUE CRESCENT CLOSE DRIVE TERRACE LANE UPPER LOWER NORTH SOUTH CENTRAL HEIGHTS PLACE JALAN LORONG MARKET BUKIT BOULEVARD PARK COURT SQUARE COMMONWEALTH GARDENS MOUNT TAMAN"
    short = "RD ST AVE CRES CL DR TER LANE UPP LOWER NTH STH CTRL HTS PL JLN LOR MKT BT BLVD PK CT SQ C'WEALTH GDNS MT TMN"
    table = dict(zip(full.split(), short.split()))
    return " ".join(table.get(a, a) for a in s.upper().split())


def get_tags():
    (_, _), (tags, refs), *_ = raw("sg/streets.bin")
    return [(tags[ref] + [""] * 7)[:7] if ref >= 0 else [""] * 7 for ref in refs]


def key(number, road):
    return re.sub(r"^BLK\s+", "", number.strip().upper()), street(road.strip())


def footprint(b):
    coords, triangles = b[3:5]
    p = list(zip(coords[::2], coords[1::2]))
    poly = sh.Polygon(p)
    if poly.is_valid:
        return poly
    # Joined rings are encoded by the triangles in the original game.
    return sh.union_all(
        [sh.Polygon([p[j] for j in triangles[i : i + 3]]) for i in range(0, len(triangles), 3)]
    )


def estates(path, info, audit):
    by_address = defaultdict(list)
    for r in csv.DictReader(path.open()):
        by_address[key(r["blk_no"], r["street"])].append(r)
    buildings = defaultdict(list)
    for i, t in enumerate(info):
        if t[2] and t[3]:
            buildings[key(t[2], t[3])].append(i)
    out = []
    attrs = ("residential", "commercial", "market_hawker", "multistorey_carpark", "precinct_pavilion")
    for a, rows in by_address.items():
        if len(rows) != 1 or len(buildings[a]) != 1:
            continue
        i = buildings[a][0]
        r = rows[0]
        flags = sum((1 << j) for j, flag in enumerate(attrs) if r[flag] == "Y")
        out.append([i, int(r["year_completed"]), int(r["max_floor_lvl"]), flags])
    audit["hdb"] = {
        "rows": sum(map(len, by_address.values())),
        "match": len(out),
        "flags": {f: sum(r[3] >> j & 1 for r in out) for j, f in enumerate(attrs)},
    }
    print("HDB", audit["hdb"], flush=True)
    return sorted(out)


def preserve(path, tree, shapes, audit):
    from shapely.affinity import affine_transform

    buildings = defaultdict(list)
    rows = json.loads(path.read_bytes())["features"]
    zones = Counter()
    for f in rows:
        prop = f["properties"]
        geom = affine_transform(
            sh.geometry.shape(f["geometry"]), [1112900, 0, 0, -1105750, -103.82 * 1112900, 1.35 * 1105750]
        )
        if not geom.is_valid:
            geom = sh.make_valid(geom)
        for i in tree.query(geom):
            poly = shapes[i]
            overlap = poly.intersection(geom).area
            if overlap > 1200 and (overlap > poly.area * 0.54 or overlap > geom.area * 0.58):
                buildings[int(i)].append((prop["OBJECTID"], prop["NAME"], geom, overlap))
    rows_out = []
    refs = {}
    for i, candidates in sorted(buildings.items()):
        b = shapes[i]
        coverage = sh.union_all([c[2] for c in candidates]).intersection(b).area / b.area
        if coverage < 0.6:
            continue
        # Retain the original game footprint. Only use the projected
        # street ends of URA lots to divide joined facades.
        zones[max(candidates, key=lambda item: item[-1])[1]] += 1
        lots = []
        for _, _, g, area in sorted(candidates, key=lambda c: c[0]):
            if len(candidates) > 1 and area > g.area * 0.69 and g.geom_type == "Polygon":
                outline = g.simplify(1, preserve_topology=True).exterior
                lots.append([round(t) for point in outline.coords[:-1] for t in point[:2]])
        rows_out.append([i, lots if len(lots) >= 2 else []])
        refs[i] = [round(1000 * coverage), *sorted(c[0] for c in candidates)]
    audit["conserved"] = {"rows": len(rows), "match": len(rows_out), "zones": dict(zones), "refs": refs}
    print("Conserved", len(rows_out), len(rows), "multi-unit", sum(bool(p) for i, p in rows_out), flush=True)
    return rows_out


def markets(path, tree, shapes, info, audit):
    rows = json.loads(path.read_bytes())["features"]
    refs, result = [], []
    for r in rows:
        p = r["properties"]
        x, z = r["geometry"]["coordinates"]
        x, z = round((x - 103.82) * 1112900), round((1.35 - z) * 1105750)
        status = p["STATUS"]
        name = p["NAME"]
        n, s = p["ADDRESSBLOCKHOUSENUMBER"] or "", p["ADDRESSSTREETNAME"] or ""
        point = sh.Point(x, z)
        candidates = []
        for i in tree.query(point, predicate="dwithin", distance=175):
            t = info[i]
            if t[0] in ("roof", "hut", "garage", "parking") or shapes[i].area < 15000:
                continue
            same = bool(t[2] and t[3] and n and s and key(t[2], t[3]) == key(n, s))
            if not same and (
                any(a and b and a != b for a, b in zip(key(t[2], t[3]), key(n, s)))
                or not shapes[i].covers(point)
            ):
                continue
            candidates.append((not same, shapes[i].distance(point), int(i)))
        if not status.startswith("Existing") or not name or not n or not s:
            refs.append([p["OBJECTID"], status, -1])
            continue
        i = min(candidates)[2] if candidates else -1
        result.append([i, name, n, s, x, z, p["ADDRESSPOSTALCODE"] or ""])
        refs.append([p["OBJECTID"], status, i])
    audit["nea"] = {"rows": len(rows), "available": len(result), "refs": refs}
    print(
        "Hawker centres",
        len(result),
        "of",
        len(rows),
        "on footprint",
        sum(r[0] >= 0 for r in result),
        flush=True,
    )
    return result


def matching(items, info, tree, shapes, lineage, audit):
    nodes = defaultdict(list)
    entries = []
    for oid, changed, x, z, t in items:
        if (
            t.get("access") in ("private", "no", "customers_only", "employees", "delivery", "permit")
            or t.get("disused") == "yes"
            or t.get("end_date")
        ):
            continue
        if (
            oid > 0
            and t.get("entrance") in ("yes", "main", "shop", "entrance", "hotel")
            and t.get("level", "0") in ("0", "G", "ground")
        ):
            p = sh.Point(x, z)
            ids = [
                int(i)
                for i in tree.query(p, predicate="dwithin", distance=3.2)
                if shapes[i].boundary.distance(p) <= 3.2
            ]
            if len(ids) == 1:
                entries.append([ids[0], x, z, int(t["entrance"] == "main"), oid])
        name = t.get("name:en", t.get("name"))
        if name:
            cat = next((t[c] for c in categories if t.get(c)), None)
            if cat:
                nodes[name, cat].append((oid, changed, x, z, t))
    declared = defaultdict(list)
    for ix, way in enumerate(lineage):
        declared[way].append(ix)
    places = raw("sg/places.bin")
    numbers, hidden, links, reasons = [], [], {}, Counter()
    shops = {
        "alcohol",
        "art",
        "bag",
        "bags",
        "bakery",
        "bank",
        "bar",
        "barber",
        "beauty",
        "bed",
        "beverages",
        "bicycle",
        "biergarten",
        "books",
        "butcher",
        "cafe",
        "car",
        "car_parts",
        "car_repair",
        "chocolate",
        "clothes",
        "computer",
        "confectionery",
        "convenience",
        "copyshop",
        "cosmetics",
        "craft",
        "deli",
        "department_store",
        "dry_cleaning",
        "electronics",
        "fabric",
        "fashion",
        "fast_food",
        "florist",
        "food_court",
        "footwear",
        "frozen_food",
        "furniture",
        "garden_centre",
        "gift",
        "greengrocer",
        "hairdresser",
        "hardware",
        "hearing_aids",
        "ice_cream",
        "internet_cafe",
        "jewelry",
        "kiosk",
        "kitchen",
        "laundry",
        "lottery",
        "marketplace",
        "massage",
        "mattress",
        "medical_supply",
        "mobile_phone",
        "money_transfer",
        "music",
        "musical_instrument",
        "nightclub",
        "optician",
        "outdoor",
        "pastry",
        "pet",
        "pharmacy",
        "photo",
        "pub",
        "rental",
        "restaurant",
        "salon",
        "seafood",
        "seafood_shop",
        "second_hand",
        "shoes",
        "sports",
        "stationery",
        "storage_rental",
        "supermarket",
        "tailor",
        "tattoo",
        "tea",
        "tobacco",
        "toys",
        "trade",
        "travel_agency",
        "tyres",
        "variety_store",
        "video_games",
        "watches",
        "water_sports",
        "wine",
    }
    source_shops = {k[1] for k, rows in nodes.items() if any(t.get("shop") == k[1] for *_, t in rows)}
    shops.update(source_shops - {"mall", "shopping_centre", "shopping_center"})
    for j, (name, zh, category, x, z) in enumerate(places):
        if category not in shops:
            continue
        if category in {"closed", "vacant", "no", "empty"}:
            hidden.append(j)
            reasons["vacant"] += 1
            continue
        ids = [
            row
            for row in nodes.get((name, category), [])
            if abs(x * 10 - row[2]) <= 5 and abs(z * 10 - row[3]) <= 5
        ]
        reason = "source"
        if len(ids) == 1:
            oid, changed, u, v, t = ids[0]
            if t.get("shop") == "vacant":
                hidden.append(j)
                reasons["vacant"] += 1
                continue
            point = sh.Point(u, v)
            block_ids = declared.get(-oid, []) if oid < 0 and t.get("building") else []
            if not block_ids:
                block_ids = [int(i) for i in tree.query(point, predicate="covered_by")]
            own = key(t.get("addr:housenumber", ""), t.get("addr:street", ""))
            if len(block_ids) > 1 and all(own):
                block_ids = [i for i in block_ids if key(*info[i][2:4]) == own]
            reason = "footprint"
            if len(block_ids) == 1:
                i = block_ids[0]
                b = info[i]
                number, road = b[2:4]
                reason = "address"
                # Compare every populated field first, even if one record only
                # supplies the street. A tenant cannot replace a conflicting
                # partial address with its own complete address.
                building_key = key(number, road)
                compatible = all(not a or not b or a == b for a, b in zip(building_key, own))
                if all(own):
                    number = number or t["addr:housenumber"]
                    road = road or t["addr:street"]
                if number and road and compatible and not re.search(r"[;/,]", number):
                    unit = t.get("addr:unit", "")
                    if not re.fullmatch(r"[#A-Za-z0-9/ -]{1,17}", unit):
                        unit = ""
                    ground = (
                        t.get("level", "0") in ["0", "G", "ground"] and t.get("location") != "underground"
                    )
                    if unit and not re.match(r"^#?0?1[- ]", unit):
                        ground = False
                    # The shop position is not proof that it faces the main
                    # road. Allow a street sign only next to the selected wall.
                    wall = ground and (oid == -lineage[i] or shapes[i].boundary.distance(point) < 45)
                    numbers.append(
                        [
                            j,
                            i,
                            number if number != b[2] else "",
                            road if road != b[3] else "",
                            unit,
                            int(wall),
                        ]
                    )
                    links[j] = [oid, changed, i, int(all(own))]
                    continue
        hidden.append(j)
        reasons[reason] += 1
    audit["tenants"] = {"links": links, "omitted": dict(reasons), "categories": sorted(shops)}
    audit["entrances"] = [[q[0], q[-1]] for q in sorted(entries)]
    print(
        "Businesses",
        len(numbers),
        "matched,",
        len(hidden),
        "hidden",
        reasons,
        "entries",
        len(entries),
        flush=True,
    )
    return [[*e[:-1]] for e in sorted(entries)], numbers, hidden


def compile_records(args, items, info):
    header = {}
    folder = args.hdb.parent
    ura = folder / "conserved.geojson"
    nea = folder / "hawker.geojson"
    for p in [args.hdb, args.pbf, ura, nea]:
        header[p.name] = digest(p)
    audit = {
        "inputs": header,
        "osm": osm.io.Reader(str(args.pbf)).header().get("osmosis_replication_timestamp"),
    }
    blocks = raw("sg/blocks.bin")
    ids = raw("validation/lineage.json.gz")["blocks"]
    assert len(blocks) == len(ids) == len(info)
    shapes = [footprint(b) for b in blocks]
    tree = sh.STRtree(shapes)
    estate = estates(args.hdb, info, audit)
    lots = preserve(ura, tree, shapes, audit)
    halls = markets(nea, tree, shapes, info, audit)
    entries, business, hidden = matching(items, info, tree, shapes, ids, audit)
    pack(args.output / "fronts.bin", [estate, lots, entries, business, hidden, halls])
    pack(args.output / "fronts.json.gz", audit)
    print("Packed bytes", (args.output / "fronts.bin").stat().st_size)


def start():
    p = argparse.ArgumentParser()
    p.add_argument("pbf", type=Path)
    p.add_argument("hdb", type=Path)
    p.add_argument("output", type=Path)
    args = p.parse_args()
    stage = args.output / ("addresses-" + digest(args.pbf)[:18] + ".json.gz")
    items = json.loads(gzip.decompress(stage.read_bytes())) if stage.exists() else extract(args.pbf, stage)
    print(
        "Entrances",
        Counter(t.get("entrance") for i, d, x, z, t in items if i > 0 and t.get("entrance")).most_common(14),
    )
    print(
        "Numbered", sum(bool(t.get("addr:housenumber") and t.get("addr:street")) for i, d, x, z, t in items)
    )
    info = get_tags()
    print("Tagged blocks", len(info), sum(bool(t[2] and t[3]) for t in info))
    compile_records(args, items, info)


if __name__ == "__main__":
    start()
