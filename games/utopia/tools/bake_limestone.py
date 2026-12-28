"""Prepare the honed shell limestone from the original 3.2 by 1.6 m graph.

The packed 8 bit RGB is data, with V=0 on its first row. R is the
mineral density. Smooth, pale bedding has a lower roughness than the
pores. GB encodes 128 + 640 * tangent normal XY. No lighting is baked.
"""
from pathlib import Path
import hashlib
import json
import argparse

import numpy as np
from PIL import Image

from bake_maple import periodic

SIZE = (2048, 1024)
PITCH = 3200 / SIZE[0]


def bake(source, destination, channels):
    with Image.open(source) as im:
        assert im.mode == 'RGBA' and im.size == (4096, 4096)
        assert im.getextrema()[3] == (255, 255)
        r = im.getchannel('R')
        assert all(im.getchannel(c).tobytes() == r.tobytes() for c in 'GB')
        density = np.array(r.resize(SIZE, Image.Resampling.LANCZOS), dtype='f') / 255
    assert .05 < density.std() < .085
    for axis in (0, 1):
        periodic(density, axis, 16)
    # Quantize once so the independent geometry check can recover the
    # exact height and roughness represented in the 8 bit delivery map.
    density = (density - density.mean()) * 1.09 + 128 / 255
    assert density.min() > 0 and density.max() < 1
    code = np.rint(density * 255)
    silt = (code - 128) / 255
    pits = np.maximum(-silt - .091, 0)
    height = .89 * silt - .64 * pits
    roughness = np.clip(.431 - .58 * silt + .74 * pits, .28, .86)
    dx, dy = [(np.roll(height, 1, i) - np.roll(height, -1, i)) / (2 * PITCH) for i in (1, 0)]
    normal = np.stack([dx, dy, np.ones_like(dy)], axis=2)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    data = np.stack([code, 128 + 640 * normal[:, :, 0], 128 + 640 * normal[:, :, 1]], axis=2)
    clipped = int(np.count_nonzero((data < 0) | (data > 255)))
    assert clipped == 0, (clipped, data.min(), data.max())
    Image.fromarray(np.rint(data).astype('uint8')).save(destination, compress_level=9)
    if channels:
        channels.mkdir(exist_ok=True)
        for label, a in [('roughness', roughness), ('height', .5 + .65 * height)]:
            assert a.min() > 0 and a.max() < 1
            Image.fromarray(np.rint(a * 65535).astype('uint16')).save(channels / (label + '.png'))
        Image.fromarray(np.rint(127.5 * (normal + 1)).astype('uint8')).save(channels / 'normal.png')
        # The unlit linear albedo preview is kept separate from reflectance.
        pigment = np.clip(1 + .948 * silt - .43 * pits, .43, 1.38)
        base = pigment[:, :, None] * np.array([.677, .596, .468])
        display = 1.055 * np.power(base, 1 / 2.4) - .055
        Image.fromarray(np.rint(display * 255).astype('uint8')).save(channels / 'color.png')
    sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
    print(json.dumps(dict(input=sha(source), packed=sha(destination), clipped=clipped,
                          density=float(code.std()), reliefMm=[float(height.min()), float(height.max())],
                          roughness=[float(roughness.min()), float(roughness.max())])))


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('source', type=Path)
    p.add_argument('destination', type=Path)
    p.add_argument('--channels', type=Path)
    args = p.parse_args()
    bake(args.source, args.destination, args.channels)
