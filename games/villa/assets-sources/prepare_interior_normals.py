"""Derive tangent-space normal maps for the Villa interior finishes from the
committed colour swatches. Offline, reproducible, no network, no downloads.

The three colour swatches in ../public/assets/swatches/ are photographic albedo
maps: their bytes carry no height channel. This recipe turns their luminance
(and, for the terrazzo, their chip chroma) into a *synthetic* micro-relief
height field, band-limits it, differentiates it and writes a tangent-space
normal map. The result is a plausible surface response for the same grain,
aggregate and trowel marks -- it is NOT a measured normal scan, claims no
depth, and its amplitude is authored, not observed.

Every step is periodic: the band-pass filter, the gradient and the integer box
reduction all wrap, so a normal map tiles exactly like its colour swatch and
each normal texel sits over the albedo texels it was derived from.

Usage (from the repository root):
    py -3 games/villa/assets-sources/prepare_interior_normals.py
    py -3 games/villa/assets-sources/prepare_interior_normals.py --write

Without --write the recipe only compares its own output against the committed
files and reports every difference. Nothing is fetched and nothing is installed.
"""

import argparse
import hashlib
import io
import math
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSET_DIR = ROOT / 'public' / 'assets' / 'swatches'
MODULE = ROOT / 'src' / 'villaInteriorSwatchData.ts'

# The only inputs: the colour swatches already committed to this repository.
# Bytes and SHA-256 are the receipts published in villaInteriorSwatchData.ts and
# asserted by games/villa/tests/villaInteriorSwatchData.test.ts.
COLOUR = {
    'oak': dict(file='oak.webp', width=1024, height=256, bytes=57026,
                sha256='bf1585a9edfd8d07a3df407024215bb218f25564b4dc8f84c3c216ae43d167f0'),
    'limestone': dict(file='limestone.webp', width=1024, height=1024, bytes=211154,
                      sha256='cbac978178962179223603a970745ec9360079edfb7fc35d4eba1930cae8da83'),
    'plaster': dict(file='plaster.webp', width=512, height=512, bytes=49162,
                    sha256='077b5bfd752ff332b2ee737435b4bf6c21d88380e2fe3c288ee4cfd8b017ae41'),
}

# One repeat of each finish in metres (U, V), identical to its colour swatch.
REPEAT_M = {'oak': (1.80, 0.18), 'limestone': (1.00, 1.00), 'plaster': (1.00, 1.00)}

# Each normal map is an integer box reduction of its colour map, so the relief
# lands exactly on the albedo feature it came from.
#   factor    : reduction per axis (2 = half, 4 = a quarter).
#   band_mm   : (fine, coarse) radii of the band-pass, in millimetres of real
#               surface. Structure finer than the fine radius (sensor noise,
#               paint tooth, the albedo JPEG) and coarser than the coarse radius
#               (the board tone, the binder tone, the wall tone) is dropped;
#               what survives is the relief a viewer would actually read.
#   chroma    : how much of the colour separation joins the height field. The
#               terrazzo aggregate is separated mostly in chroma, not luminance.
#   quality   : WebP lossy quality. The maps stay inside the shared budget.
NORMAL = {
    'oak':       dict(size=(512, 128), factor=2, band_mm=(2.5, 70.0),  chroma=0.00, quality=95),
    'limestone': dict(size=(512, 512), factor=2, band_mm=(8.0, 60.0),  chroma=0.85, quality=95),
    'plaster':   dict(size=(128, 128), factor=4, band_mm=(30.0, 400.0), chroma=0.30, quality=95),
}

# The slope magnitude at the 98th percentile is scaled to this tangent-space
# slope (about 24 degrees); the tail is clamped so no texel wraps to the back.
TARGET_SLOPE = 0.45
MAX_SLOPE = 0.75

# Both hard budgets of games/villa/tests/villaInteriorSwatchData.test.ts cover
# the colour and the normal swatches together.
COMPRESSED_BUDGET = 420_000
GPU_BUDGET = 10 * 1024 ** 2

BLOCK_MARKER = '// Tangent-space normal maps for the same three finishes'


def mip_pixels(width, height):
    """The exact mip chain the unit test accounts for: 4 bytes per texel."""
    total = 0
    while True:
        total += width * height
        if width == 1 and height == 1:
            return total
        width, height = max(1, width >> 1), max(1, height >> 1)


def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def height_field(rgb, chroma_gain):
    """Linear luminance of the albedo, plus its colour separation."""
    lin = srgb_to_linear(rgb.astype(np.float32) / 255.0)
    lum = 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]
    if chroma_gain:
        lum = lum + chroma_gain * (lin.max(axis=-1) - lin.min(axis=-1))
    return lum


def gaussian_wrap(a, sigma_u, sigma_v):
    """Periodic Gaussian low-pass (separable, in the Fourier domain)."""
    ny, nx = a.shape
    fu, fv = np.fft.rfftfreq(nx), np.fft.fftfreq(ny)
    ku = np.exp(-2.0 * (math.pi ** 2) * (sigma_u ** 2) * (fu ** 2))
    kv = np.exp(-2.0 * (math.pi ** 2) * (sigma_v ** 2) * (fv ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * kv[:, None] * ku[None, :], s=a.shape)


def reduce_box(a, factor):
    """Exact integer area reduction; keeps the field periodic."""
    h, w = a.shape
    return a.reshape(h // factor, factor, w // factor, factor).mean(axis=(1, 3))


def derive_normal(key, rgb):
    """Return (normal RGB uint8, diagnostics) for one colour swatch."""
    plan = NORMAL[key]
    width, height = plan['size']
    repeat_u, repeat_v = REPEAT_M[key]
    texel_u_m = repeat_u / width
    texel_v_m = repeat_v / height

    field = reduce_box(height_field(rgb, plan['chroma']), plan['factor'])
    # Band-pass: keep the structure between the fine and the coarse radius.
    fine, coarse = (r / 1000.0 for r in plan['band_mm'])
    field = (gaussian_wrap(field, fine / texel_u_m, fine / texel_v_m)
             - gaussian_wrap(field, coarse / texel_u_m, coarse / texel_v_m))

    # Central differences with wrap-around: d/du along the columns, d/drow down
    # the rows. three.js flips the image on upload, so a positive row gradient
    # is a positive green channel.
    gx = (np.roll(field, -1, axis=1) - np.roll(field, 1, axis=1)) / (2.0 * texel_u_m)
    gy = (np.roll(field, -1, axis=0) - np.roll(field, 1, axis=0)) / (2.0 * texel_v_m)
    slope = np.hypot(gx, gy)

    reference = float(np.percentile(slope, 98))
    gain = TARGET_SLOPE / reference if reference > 0 else 0.0
    sx, sy = -gx * gain, gy * gain
    magnitude = np.hypot(sx, sy)
    clipped = magnitude > MAX_SLOPE
    scale = np.where(clipped, MAX_SLOPE / np.maximum(magnitude, 1e-9), 1.0)
    sx, sy = sx * scale, sy * scale

    normal = np.stack([sx, sy, np.ones_like(sx)], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    encoded = np.clip((normal * 0.5 + 0.5) * 255.0 + 0.5, 0.0, 255.0).astype(np.uint8)

    # A normal map must tile: the wrap step must not stand out against the
    # ordinary neighbour step.
    edges = encoded.astype(np.int16)
    seam_u = float(np.abs(edges[:, -1] - edges[:, 0]).mean())
    seam_v = float(np.abs(edges[-1, :] - edges[0, :]).mean())
    inner_u = float(np.abs(np.diff(edges, axis=1)).mean())
    inner_v = float(np.abs(np.diff(edges, axis=0)).mean())
    diagnostics = dict(
        reference=reference, gain=gain, clipped=float(clipped.mean()),
        p50=float(np.percentile(magnitude, 50)),
        p98=float(np.percentile(magnitude, 98)),
        peak=float(magnitude.max()),
        seam_u=seam_u, seam_v=seam_v, inner_u=inner_u, inner_v=inner_v,
    )
    return encoded, diagnostics


def encode_webp(rgb, quality):
    packed = io.BytesIO()
    Image.fromarray(rgb, 'RGB').save(packed, 'WEBP', lossless=False, quality=quality, method=6)
    return packed.getvalue()


def decoded_error(rgb, payload):
    """Angle between the intended and the decoded tangent-space normal."""
    with Image.open(io.BytesIO(payload)) as decoded:
        decoded.load()
        got = np.asarray(decoded.convert('RGB'), dtype=np.float32) / 255.0
    want = rgb.astype(np.float32) / 255.0
    a = want * 2.0 - 1.0
    b = got * 2.0 - 1.0
    a /= np.linalg.norm(a, axis=-1, keepdims=True)
    b /= np.linalg.norm(b, axis=-1, keepdims=True)
    cosine = np.clip((a * b).sum(axis=-1), -1.0, 1.0)
    angle = np.degrees(np.arccos(cosine))
    return float(angle.mean()), float(angle.max())


def module_block(files):
    lines = [
        BLOCK_MARKER + ',',
        '// derived offline from the committed colour swatches by',
        '// ../assets-sources/prepare_interior_normals.py. They are a luminance-derived',
        '// approximation of the micro-relief, not a measured normal scan.',
        'export const VILLA_INTERIOR_SWATCH_NORMALS = {',
    ]
    for key in COLOUR:
        lines.append(f"  {key}: 'assets/swatches/{key}-normal.webp',")
    lines += [
        '} as const;',
        '',
        'export const VILLA_INTERIOR_NORMAL_SWATCH_META = {',
    ]
    for key in COLOUR:
        meta = files[key]
        lines.append(
            f"  {key}: {{ path: VILLA_INTERIOR_SWATCH_NORMALS.{key}, width: {meta['width']}, "
            f"height: {meta['height']}, bytes: {meta['bytes']}, sha256: '{meta['sha256']}' }},"
        )
    lines += ['} as const;', '']
    return '\r\n'.join(lines)


def build():
    files = {}
    compressed = 0
    gpu = 0
    for key, colour in COLOUR.items():
        source = ASSET_DIR / colour['file']
        raw = source.read_bytes()
        if len(raw) != colour['bytes'] or hashlib.sha256(raw).hexdigest() != colour['sha256']:
            raise SystemExit(f'{colour["file"]}: unexpected bytes or SHA-256; the colour receipt changed.')
        with Image.open(io.BytesIO(raw)) as image:
            image.load()
            if image.format != 'WEBP' or image.mode != 'RGB' or image.size != (colour['width'], colour['height']):
                raise SystemExit(f'{colour["file"]}: unexpected format, channels or dimensions.')
            rgb = np.asarray(image.convert('RGB'))
        compressed += len(raw)
        gpu += 4 * mip_pixels(colour['width'], colour['height'])

        plan = NORMAL[key]
        encoded, diagnostics = derive_normal(key, rgb)
        payload = encode_webp(encoded, plan['quality'])
        mean_angle, max_angle = decoded_error(encoded, payload)
        width, height = plan['size']
        files[key] = dict(width=width, height=height, bytes=len(payload),
                          sha256=hashlib.sha256(payload).hexdigest(), payload=payload)
        compressed += len(payload)
        gpu += 4 * mip_pixels(width, height)
        print(f'{key:10s} colour {colour["width"]:>4d}x{colour["height"]:<4d} {len(raw):>7,} B  '
              f'-> normal {width:>4d}x{height:<4d} {len(payload):>7,} B  '
              f'sha {files[key]["sha256"]}')
        print(f'{"":10s} slope p50 {diagnostics["p50"]:.3f} p98 {diagnostics["p98"]:.3f} '
              f'peak {diagnostics["peak"]:.3f} clipped {diagnostics["clipped"] * 100:.3f}%  '
              f'webp error {mean_angle:.2f} deg mean / {max_angle:.2f} deg max  '
              f'seam {diagnostics["seam_u"]:.2f}/{diagnostics["inner_u"]:.2f} '
              f'{diagnostics["seam_v"]:.2f}/{diagnostics["inner_v"]:.2f} levels')
    print(f'Compressed {compressed:,} B of {COMPRESSED_BUDGET:,} B; '
          f'GPU {gpu:,} B of {GPU_BUDGET:,} B ({gpu / GPU_BUDGET * 100:.2f}%).')
    if compressed > COMPRESSED_BUDGET or gpu > GPU_BUDGET:
        raise SystemExit('Normal maps break the interior swatch budget.')
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true',
                        help='replace the normal WebP files and the data module; default: read-only comparison')
    args = parser.parse_args()

    files = build()
    block = module_block(files)
    differences = []
    for key, meta in files.items():
        target = ASSET_DIR / f'{key}-normal.webp'
        if not target.is_file():
            differences.append(f'{target.name}: missing')
        elif target.read_bytes() != meta['payload']:
            differences.append(f'{target.name}: differs from the committed bytes')
    committed = MODULE.read_bytes().decode('utf-8') if MODULE.is_file() else ''
    if BLOCK_MARKER not in committed:
        differences.append(f'{MODULE.name}: no normal block')
    else:
        tail = committed[committed.index(BLOCK_MARKER):]
        if tail.replace('\r\n', '\n').rstrip() != block.replace('\r\n', '\n').rstrip():
            differences.append(f'{MODULE.name}: normal receipts differ from the derived files')

    if args.write:
        ASSET_DIR.mkdir(parents=True, exist_ok=True)
        for key, meta in files.items():
            (ASSET_DIR / f'{key}-normal.webp').write_bytes(meta['payload'])
        text = committed.replace('\r\n', '\n').replace('\n', '\r\n')  # the module is committed with CRLF
        if BLOCK_MARKER in text:
            text = text[:text.index(BLOCK_MARKER)] + block
        else:
            text = text.rstrip('\r\n') + '\r\n\r\n' + block
        MODULE.write_bytes(text.encode('utf-8'))
        print(f'Wrote {len(files)} normal maps and the receipts in {MODULE.name}.')
        return

    if differences:
        print('DIFFERENCES:')
        for line in differences:
            print(f'  {line}')
        raise SystemExit('Committed normal maps differ; use --write only to regenerate.')
    print('Committed normal maps and receipts match this recipe byte for byte.')


if __name__ == '__main__':
    main()
