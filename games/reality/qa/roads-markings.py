"""Reduce LTA observations to candidate paint and signs. This step never
changes lane access, routing, a game expectation or a checked-in file.
"""
from collections import Counter
from pathlib import Path
import sys

import numpy as np
from shapely.geometry import LineString

from roads_survey import rows, points, xy, save, coords

# Source codes and meanings come from TYP_NAM. Do not render generic J
# records as stop bars until the angle to moving traffic has been checked.
lines = {'N', 'Y', 'T', 'J', 'D', 'D1', 'K', 'S', 'A4', 'A1', 'A3', 'A6', 'A7', 'L', 'Q'}
arrows = {'E': 1, 'D': 2, 'B': 3, 'A': 4, 'F': 5, 'C': 6, 'I': 7}
words = set("""SLOW AHEAD HUMP HUMPS BUS X-ING STRIPS SCHOOL STOP TAXI BAY PICK-UP
    PIE TPE KPE CTE MCE BKE SLE AYE ECP KJE CITY TUAS CHANGI JURONG BEDOK
    SENTOSA CLEMENTI A'PORT S'GOON P'GGOL YCK""".split())
signs = set("""1001 1002 1003 1004 1007 1017 1018 1019 1029 2006 2007
    2024 2025 2026 2036 2043 2048 3002 3005 3006 3007 3035 3064 3080 3110
    3134 3179 3439 5001 5002 5005 5006 5007 5008 6001 6002""".split())


def observed_lines(folder):
    seen = Counter()
    out, old = [], []
    # The catalog names Q and A6 as the current codes for Q1 and Q2.
    # Match older red stripes last so they cannot displace a new line.
    legacy = {'Q1': 'Q', 'Q2': 'A6'}
    for q in rows(folder / 'LaneMarkings.geojson'):
        props, g = q['properties'], q['geometry']
        code = props['TYP_CD']
        k = legacy.get(code, code)
        if k not in lines:
            continue
        assert g['type'] in ('LineString', 'MultiLineString')
        parts = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        for part, raw in enumerate(parts):
            p = xy(raw)
            # Simplify collinear runs of survey points before quantisation.
            path = np.asarray(LineString(p).simplify(.045, preserve_topology=False).coords)
            p = np.rint(path * 10).astype(int)
            q = np.vstack([p[:1], p[1:][(p[1:] != p[:-1]).any(axis=1)]])
            if len(q) < 2:
                continue
            target = old if code in legacy else out
            target.append([props['OBJECTID_1'], part, k, *map(int, q.ravel())])
            seen[code] += 1
    print('Line parts', seen, flush=True)
    save(folder / 'mark-lines.json.gz', out + old)


def observed_points(folder):
    for name in ('Arrow', 'WordMarkings', 'Signs'):
        pos, props = points(folder, name)
        data = []
        for p, q in zip(pos, props):
            if name == 'Arrow':
                code = arrows.get(q['TYP_CD'])
            elif name == 'Signs':
                code = int(q['TYP_NAM']) if q.get('TYP_NAM') in signs else None
            else:
                code = q['DESC_TXT'] if q['DESC_TXT'] in words else None
            if code and q.get('BEARG_NUM') is not None:
                data.append([q['OBJECTID_1'], code, *coords(p), round(q['BEARG_NUM']*10)])
        print(name, len(props), 'candidates', len(data), flush=True)
        save(folder / ('mark-'+name+'.json.gz'), data)


if __name__ == '__main__':
    root = Path(sys.argv[1])
    observed_points(root)
    observed_lines(root)
