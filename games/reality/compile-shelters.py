"""Classify mapped single-storey shelters in the frozen 2026-12-16 extract.

Run from games/reality with pyosmium, the source PBF and a review directory.
Only OSM IDs and the structural attributes used for the models are exported.
"""
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import sys
import osmium

source, output = map(Path, sys.argv[1:])
with source.open('rb') as f:
    digest = hashlib.file_digest(f, 'sha256').hexdigest()
assert digest == 'f962d4b1aad0d9f0ac60adf3c36a25bbfffe0b67c4dd7f382e4644b4a77c50bb'
with gzip.open('dist/validation/lineage.json.gz') as f:
    indices = {o: i for i, o in enumerate(json.load(f)['blocks'])}
with gzip.open('dist/sg/blocks.bin') as f:
    blocks = json.load(f)

types = ['shelter', 'public_transport', 'pavilion', 'picnic_shelter', 'gazebo',
         'weather_shelter', 'lean_to', 'pergola', 'roof']
covered = {1497836019, 1523908689, 1523908691, 1568133429, 1568134613}
reasons, records = Counter(), []


def classify(osm_id, tags):
    if osm_id in covered:
        return 'station'
    if tags.get('building') not in ('yes', 'gazebo', 'pavilion', 'public'):
        return 'other use'
    if tags.get('access') in ('private', 'no') or tags.get('lockable') == 'yes' or 'power' in tags:
        return 'access'
    if tags.get('building:levels', '1') != '1' or 'min_height' in tags or 'building:min_level' in tags:
        return 'level'
    height = float(tags.get('height', '0'))
    if height and not 2.2 <= height <= 5:
        return 'height'
    idx = indices[osm_id]
    poly = blocks[idx][3]
    area = abs(sum(poly[i-2]*poly[i+1] - poly[i-1]*poly[i] for i in range(0, len(poly), 2)))/200
    kind = tags.get('shelter_type', 'shelter').split(';')[0]
    if area > 480 or (kind == 'shelter' and area > 180):
        return 'large'
    if kind == 'weather':
        kind = 'weather_shelter'
    shape = tags.get('roof:shape')
    flags = int(tags.get('lit') == 'yes') + 2*int(tags.get('bench') == 'yes')
    flags += 4*int(shape == 'pyramidal') + 8*int(shape == 'flat')
    records.append([idx, osm_id, types.index(kind), round(10*height), flags])
    return 'model'


class Reader(osmium.SimpleHandler):
    def way(self, way):
        if way.id in indices and way.tags.get('amenity') == 'shelter':
            reasons[classify(way.id, way.tags)] += 1


Reader().apply_file(source)
records.sort()
output.mkdir(parents=True, exist_ok=True)
print(reasons)
print(Counter(types[r[2]] for r in records))
header = ('// OpenStreetMap contributors, ODbL. See compile-shelters.py and DATA.md.\n'
          '// Block, way, kind, mapped height (dm or 0), light / bench / pyramid / flat bits.\n')
with (output/'sg-canopy-data.js').open('w') as f:
    f.write(header+'export const canopyData=[\n')
    for row in records:
        f.write(' '+json.dumps(row, separators=(',', ':'))+',\n')
    f.write(']\n')
