"""Bake the SeaBreezeMaple 4K Material Maker red channel for the 019 worktop.

The original 128 px albedo remains the colour reference. The new RGB texture
is DATA, +U across the length and +V towards the customer, first PNG row V=0.
A tile spans 3117 x 1019 mm. Never embed lighting or AO into the wood colour.
"""
from pathlib import Path
import argparse
import hashlib
import json
import numpy as np
from PIL import Image

WIDTH, HEIGHT = 2048, 1024
TILE = (7886 / 2.53, 1274 / 1.25)


def periodic(a, axis, margin):
    # Meet at the mean without flattening either edge. Correction has zero
    # slope at both ends. Central differences then cross the wrap normally.
    a = np.swapaxes(a, 0, axis)
    delta = (a[-1] - a[0]) * .5
    t = np.linspace(1., 0., margin, dtype=np.float32)[:, None]
    correction = delta * t * t * (3 - 2 * t)
    a[:margin] += correction
    a[-margin:] -= correction[::-1]


def noise(seed, n, m):
    # One extra row/column on each edge for periodic bicubic interpolation.
    a = np.random.default_rng(seed).normal(size=(m, n)).astype('f')
    pad = 3
    w, h = pad * WIDTH // n, pad * HEIGHT // m
    im = Image.fromarray(np.pad(a, pad, mode='wrap'))
    return np.array(im.resize((WIDTH + 2*w, HEIGHT + 2*h), Image.Resampling.BICUBIC))[h:-h, w:-w]


def render(source, out, channels):
    with Image.open(source) as im:
        assert im.size == (4096, 4096) and im.mode == 'RGBA' and im.getextrema()[-1] == (255, 255)
        raw = im.getchannel('R')
        assert all(raw.tobytes() == im.getchannel(c).tobytes() for c in 'GB')
        tone = np.array(raw.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS), dtype='f') / 255
    assert .43 < tone.mean() < .55 and .09 < tone.std() < .15
    periodic(tone, 0, 52)
    periodic(tone, 1, 64)
    # Bend the fibres around the knots. The small-scale elevation is in mm,
    # so that changing the bake resolution does not increase the bump.
    y, x = np.indices(tone.shape)
    v = y + 3.2 * noise(19, 8, 16) + 6 * (tone - tone.mean())
    i = np.floor(v).astype(int)
    f = (v - i).astype('f')
    fibre = noise(331, 128, HEIGHT) * .75 + noise(390, 32, HEIGHT) * .45
    strand = fibre[i % HEIGHT, x] * (1 - f) + fibre[(i + 1) % HEIGHT, x] * f
    pores = np.maximum(0., -noise(7901, 512, HEIGHT) - .88)
    light = tone - tone.mean()
    height = .27 * light + .023 * strand - .026 * pores
    rough = np.clip(.434 - .29 * light - .028 * strand + .031 * pores, .32, .59)
    def slope(axis, mm):
        return (np.roll(height, 1, axis) - np.roll(height, -1, axis)) / (2 * mm)
    du, dv = slope(1, TILE[0] / WIDTH), slope(0, TILE[1] / HEIGHT)
    length = np.sqrt(du*du + dv*dv + 1.)
    nx, ny = du/length, dv/length
    # Encode the small, signed slopes around exact integer neutral 128. Use
    # RGB (no alpha) to prevent browser premultiplication of normal channels.
    packed = np.stack((rough * 255, nx * 1024 + 128, ny * 1024 + 128), axis=-1)
    assert np.count_nonzero((packed < 0) | (packed > 255)) < packed.size * .00001
    rgb = np.clip(np.rint(packed), 0, 255).astype('uint8')
    Image.fromarray(rgb).save(out, optimize=True)
    if channels:
        channels.mkdir(exist_ok=True)
        for name, value in [('base', tone), ('roughness', rough), ('height', .5 + height / .6)]:
            Image.fromarray(np.clip(np.rint(value * 65535), 0, 65535).astype('uint16')).save(channels / (name + '.png'))
        normal = np.stack((nx, ny, 1 / length), axis=-1)
        Image.fromarray(np.rint((normal + 1) * 127.5).astype('uint8')).save(channels / 'normal.png')
    print(json.dumps(dict(size=[WIDTH, HEIGHT], tileMm=TILE,
                          channels=['perceptual roughness', '128+1024*N.u', '128+1024*N.v'],
                          roughness=[float(rough.min()), float(rough.mean()), float(rough.max())],
                          heightRmsMm=float(height.std()), inputSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                          decodedSha256=hashlib.sha256(rgb.tobytes()).hexdigest()), indent=2))


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('source', type=Path)
    args.add_argument('output', type=Path)
    args.add_argument('--channels', type=Path)
    a = args.parse_args()
    render(a.source, a.output, a.channels)
