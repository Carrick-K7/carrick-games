"""Weave and calender the two floor finishes at four samples per millimetre.
All fields are original and periodic in both axes. Run with NumPy, SciPy, Pillow.
"""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree


N = 2048
SPAN = 512
tau = np.float32(2 * np.pi)
parser = ArgumentParser(description=__doc__)
mode = parser.add_mutually_exclusive_group()
mode.add_argument('--write', action='store_true')
mode.add_argument('--study', type=Path)
mode.add_argument('--check', action='store_true', help='Check every byte. This is the default.')
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
directory = args.study or root / 'public/assets/atelier'


def grain(rng, k):
    field = rng.standard_normal((N, N), dtype=np.float32)
    if k:
        field = gaussian_filter(field, k, mode='wrap')
    return np.clip(field / field.std(), -3, 3)


def loop_pile():
    # Pairs of counter-twisted loops on alternating needles. The face yarn
    # reverses lean at the herringbone turns. Three shades of yarn share a warp.
    rng = np.random.default_rng(15701)
    x = (np.arange(N, dtype=np.float32)[None, :] + .5) * (160 / N)
    z = (np.arange(N, dtype=np.float32)[:, None] + .5) * (192 / N)
    u = x + .067 * grain(rng, 13) + .023 * grain(rng, 2.1)
    col = np.floor(u).astype(np.int16)
    warp = col % 20
    lean = np.where(warp < 10, np.float32(1), np.float32(-1))
    v = z + .5 * (col % 2) + .08 * grain(rng, 5)
    row = np.floor(v).astype(np.int16)
    tone = rng.normal(0, .048, (192, 160)).astype(np.float32)[row % 192, col % 160]
    s = u - col - .5
    t = v - row - .5
    # Each bent tuft has two legs, a return at the crown and three finer
    # plies. The dyed tip ends at the loop itself, not the edge of a cell.
    along = t - .136 * lean * s
    across = s + (.163 + tone) * t * lean + .056 * np.sin(tau * (t + tone))
    crown = np.maximum(0, 1 - (across/.525)**2 - (along/.553)**2)**.685
    leg = np.sqrt((across/.244)**2 + (along/.389)**2)
    course = np.exp(-3.0 * (leg - .91)**2)
    depth = np.maximum(0, (1-4*s*s)*(1-4*t*t))**.5
    strand = (np.cos(tau * (s * 2.6 + t * lean * 1.683 + .38 * np.sin(tau * along)))
              + .38 * np.sin(tau * (across * 4.15 + along * 2.50)))
    welt = np.minimum(warp, 19 - warp)
    phase = (row + welt) % 12
    weft = np.where(phase < 5, 1, -1).astype(np.float32)
    tip = ((phase == 5) | (phase == 6)).astype(np.float32) * course * depth
    fleck = grain(rng, .51)
    loft = depth * (.19 + .123*crown + .171*course + .028*weft + .068*strand + .26*tone)
    height = gaussian_filter(loft + .032 * fleck, .53, mode='wrap')
    dyed = (.803 + .158 * crown + .194 * course * depth + .064 * strand * depth + .072 * fleck
            + .053 * weft + .046 * grain(rng, 26) + tone)
    rgb = [76 * dyed + 33 * tip, 82 * dyed + 18 * tip, 81 * dyed - 4 * tip]
    rough = .936 - .035 * crown - .023 * course + .024 * fleck - .011 * strand
    return rgb, height, rough


def epdm():
    # Fractured green-grey rubber. Pressure flattens the faces of the
    # larger fragments and squeezes dark binder into a shallow narrow seam.
    rng = np.random.default_rng(15702)
    m = 65000
    tree = cKDTree(rng.uniform(0, SPAN, (m, 2)), boxsize=SPAN)
    keys = rng.choice(6, m, p=[.44, .239, .14, .081, .06, .04])
    batch = np.array([[75, 79, 75], [89, 95, 88], [64, 70, 69],
                      [110, 116, 108], [167, 157, 126], [127, 148, 144]], np.float32)
    pigment = batch[keys] + rng.normal(0, 5, (m, 1)).astype(np.float32)
    level = rng.uniform(-.042, .042, m).astype(np.float32)
    tooth = rng.uniform(.655, .806, m).astype(np.float32)
    # Squash and shear the chips at fragment scale. A second, finer cut
    # exposes small isolated inclusions of crumb and dust in the binder.
    dx, dz = (.301 * grain(rng, 3.5) + .156 * grain(rng, 1.37) +
              .055 * grain(rng, .52) for _ in range(2))
    fines = .47 * grain(rng, .44) + .53 * grain(rng, 1.02)
    fine = np.clip((fines-1.305)*3.24, 0, 1)
    crumbs = np.clip((-fines-1.116)*2.89, 0, 1)
    out = np.zeros((N, N, 5), np.float32)
    step = SPAN / N / 2
    for i in range(0, N, 32):
        region = np.s_[i:i+32, :]
        z, x = np.mgrid[i*2:(i+32)*2, 0:2*N].astype(np.float32)
        def expand(a):
            return np.repeat(np.repeat(a[region], 2, axis=0), 2, axis=1)
        points = np.stack([step * (x + .5) + expand(dx),
                           step * (z + .5) + expand(dz)], axis=-1)
        d, idx = tree.query(points % SPAN, k=2, workers=1)
        frag = idx[..., 0]
        q = np.clip((d[..., 1] - d[..., 0]) / .36, 0, 1).astype(np.float32)
        edge = (1-q)**2
        channels = np.dstack([pigment[frag] * (1 - edge[..., None] * .29),
                              level[frag] - .151 * edge,
                              tooth[frag] + .136 * edge])
        out[region] = channels.reshape(32, 2, N, 2, 5).mean(axis=(1, 3))
    dust = grain(rng, .52)
    dye = 3.54 * dust + 2.05 * grain(rng, 22)
    # The final rolling pass shears prominent fragments and embeds the
    # fines halfway under the top layer. A pale chip is never a white hole.
    rgb = [out[..., i] * (1 - .68 * fine - .76 * crumbs) + dye +
           fine * (.68 * (127, 123, 97)[i]) + crumbs * (.76 * (52, 57, 54)[i]) for i in range(3)]
    height = gaussian_filter(out[..., 3], .68, mode='wrap') + .011 * dust - .032 * crumbs + .024 * fine
    return rgb, height, out[..., 4] + .026 * dust + .07 * crumbs - .052 * fine


def plate(name, channels):
    data = np.clip(np.rint(np.dstack(channels)), 0, 255).astype(np.uint8)
    for axis in (0, 1):
        # A seam should not stand out from equivalent cuts through the field.
        delta = data.astype(np.float32) - np.roll(data, 1, axis)
        seam = np.take(delta, 0, axis=axis)
        assert np.all(seam.std(axis=0) < 1.68 * delta.std(axis=(0, 1)))
    raw = BytesIO()
    Image.fromarray(data).save(raw, format='WEBP', lossless=True, quality=100, method=6, exact=True)
    encoded = raw.getvalue()
    assert np.array_equal(data, np.asarray(Image.open(BytesIO(encoded))))
    path = directory / (name + '.webp')
    if args.write or args.study:
        path.write_bytes(encoded)
    else:
        assert path.read_bytes() == encoded
    print(name, len(encoded), data.mean(axis=(0, 1)), data.std(axis=(0, 1)), flush=True)
    return dict(path='assets/atelier/' + path.name, w=N, h=N, bytes=len(encoded),
                sha256=sha256(encoded).hexdigest(), rgb=sha256(data.tobytes()).hexdigest())


def mill(name, rgb, height, rough):
    # ImageBitmap, flipY=false. Both positive texture axes advance in the array.
    x, y = ((np.roll(height, 1, i)-np.roll(height, -1, i)) * (N/(2*SPAN)) for i in (1, 0))
    nz = 127 / np.sqrt(1 + x*x + y*y)
    assert all(np.isfinite(q).all() for q in (*rgb, x, y, rough))
    top = plate(name + '-grain', rgb)
    base = plate(name + '-relief', [128 + x*nz, 128 + y*nz, np.clip(rough, .54, .968)*255])
    return dict(grain=top, relief=base)


tables = dict(wool=mill('twill', *loop_pile()), rubber=mill('epdm', *epdm()))
declaration = '// Generated by assets-sources/calender_floor.py. Span is in metres.\n'
declaration += 'export const VILLA_FLOOR_GAUGE = ' + str(SPAN/1000) + ';\n'
declaration += 'export const VILLA_FLOOR_DATA = ' + json.dumps(tables, indent=2) + ' as const;\n'
target = (args.study or root / 'src') / 'villaFloorData.ts'
if args.write or args.study:
    target.write_text(declaration, encoding='utf-8')
else:
    assert target.read_text(encoding='utf-8') == declaration
