"""Original vein-cut limestone with continuous bedding in metres.

Use from the Villa workspace with --write or --check. No downloads, no
intermediate height fields on disk. One cell is 2.56 by 1.28 m. Row zero
is the bottom edge in UV so no colour conversion or vertical flip on load.
"""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import zoom, map_coordinates, gaussian_filter

assert sys.argv[1:] in (['--check'], ['--write'], ['--study'])
root = Path(__file__).resolve().parents[1]
study = sys.argv[1] == '--study'
out = Path(__file__).parent if study else root / 'public/assets/atelier'
rng = np.random.default_rng(903105)
w, h = 4096, 2048
mm = .625


def field(nx, ny, order=3):
    grid = rng.standard_normal((ny, nx), dtype=np.float32)
    result = zoom(grid, (h/ny, w/nx), order=order, mode='grid-wrap', grid_mode=True)
    return (result - result.mean()) / result.std()


def sat(a):
    return np.clip(a, 0, 1)


def warp(a, drift):
    v, u = np.indices((h, w), dtype=np.float32)
    v += drift
    return map_coordinates(a, [v, u], order=1, mode='grid-wrap')


def slope(z, axis):
    return (np.roll(z, 1, axis=axis) - np.roll(z, -1, axis=axis)) / (2*mm)


def encode(name, channels):
    data = np.stack([np.clip(c+.5, 0, 255) for c in channels], axis=2).astype('uint8')
    stream = BytesIO()
    Image.fromarray(data).save(stream, format='WEBP', lossless=True, method=6, quality=100)
    compressed = stream.getvalue()
    assert np.array_equal(np.asarray(Image.open(BytesIO(compressed))), data)
    target = out / ('quarry-'+name+'.webp')
    if sys.argv[1] == '--check':
        assert compressed == target.read_bytes()
    else:
        target.write_bytes(compressed)
    print(name, len(compressed), data.mean((0, 1)), data.std((0, 1)), flush=True)
    return dict(path='assets/atelier/'+target.name, w=w, h=h, bytes=len(compressed),
                sha256=sha256(compressed).hexdigest(), rgb=sha256(data.tobytes()).hexdigest())


# Warped beds and intermittent laminae, in geological order. No directional
# shadow or diffuse highlight in the stone. A waxy calcite seam has less
# surface roughness than the soft matrix on either side.
drift = 10.4*field(3, 3)+4.3*field(7, 7)+1.8*field(18, 14)+.65*field(64, 87)
bed = warp(.66*field(3, 23)+.39*field(7, 76)+.27*field(13, 208), drift)
thin = warp(.75*field(9, 202)+.5*field(13, 454)+.32*field(28, 810), drift)
calcite = sat((thin+.52*bed-1.18)*.88)*sat(.62+.43*field(6, 21))
salt = .66*field(37, 27)+.54*field(100, 67)+.42*field(398, 246, 1)
cloud = field(11, 8)
grain = field(w, h, 1)
# Pore clusters follow the bedding plane. Some deep cells are filled
# flush in a warm cement, leaving sparse open pits and rounded rims.
vein = sat(.36-.49*bed+.38*field(14, 67))
coarse = warp(field(340, 436, 1)+.44*field(131, 190, 1), drift)
fine = field(942, 896, 1)
opening = sat(1.65*(coarse+.48*fine+.21*grain-2.6+1.26*vein))
opening = gaussian_filter(opening, .49, mode='wrap')
fill = opening * sat(.26+.58*field(51, 48))
pits = opening-fill
edge = sat(gaussian_filter(opening, 1.43, mode='wrap')-opening)
fleck = sat((fine+.43*grain-2.01)*1.05)
cream = .79*field(4, 5)+.32*salt
value = (5.9*bed+3.45*thin+2.65*cloud+2.65*salt+1.6*grain
         -43*pits-16*fill+13*edge+8*calcite-12*fleck)
colour = encode('grain', [213+value+cream, 200+value-.4*cream, 178+value-2.65*cream])
# Millimetres. The slopes come from the same pore positions as the albedo.
height = (-.72*pits-.118*fill-.092*fleck+.029*salt+.013*grain
          +.062*calcite+.12*edge+.034*thin+.13*bed)
sx, sy = slope(height, 1), slope(height, 0)
k = 127 / np.sqrt(1+sx*sx+sy*sy)
rough = np.clip(.624+.026*bed-.13*calcite+.027*fine+.193*pits+.043*fill, .38, .93)
relief = encode('relief', [128+sx*k, 128+sy*k, 255*rough])
manifest = ('// Generated from the original bed in assets-sources/cut_limestone.py.\n'
            'export const VILLA_QUARRY = ' + json.dumps(dict(grain=colour, relief=relief), indent=2)
            + ' as const;\n')
meta = out/'villaQuarry.ts' if study else root/'src/villaQuarry.ts'
if sys.argv[1] == '--check':
    assert meta.read_text() == manifest
else:
    meta.write_text(manifest)
