"""Bake a periodic 3.2 x 1.6 m bed of basalt aggregate from Material Maker.

The RGB payload is linear. R records the exposed aggregate fraction and
drives dry roughness and unlit reflectance. G/B store 128 + 242 * normal
components along +X and +Z. Export independent study channels on request.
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
    assert .16 < density.std() < .21 and .44 < density.mean() < .5
    for axis in (0, 1):
        periodic(density, axis, 3)
    code = np.rint(density * 255)
    density = code.astype(np.float64) / 255
    tone = density-.4663
    # The roller leaves slightly flatter, glossier facets on exposed stones.
    height = .23+1.172*density-.28*density**2
    roughness = .808-.257*density
    dx, dy = [(np.roll(height, 1, i) - np.roll(height, -1, i)) / (2 * PITCH) for i in (1, 0)]
    normal = np.stack([dx, dy, np.ones_like(dy)], axis=2)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    data = np.stack([code, 128 + 242 * normal[:, :, 0], 128 + 242 * normal[:, :, 1]], axis=2)
    clipped = int(np.count_nonzero((data < 0) | (data > 255)))
    assert clipped == 0, (clipped, data.min(), data.max())
    Image.fromarray(np.rint(data).astype('uint8')).save(destination, compress_level=9)
    if channels:
        channels.mkdir(exist_ok=True)
        for label, a in [('roughness', roughness), ('height', height / 2)]:
            assert a.min() > 0 and a.max() < 1
            Image.fromarray(np.rint(a * 65535).astype('uint16')).save(channels / (label + '.png'))
        Image.fromarray(np.rint(127.5 * (normal + 1)).astype('uint8')).save(channels / 'normal.png')
        # The unlit linear albedo preview is kept separate from reflectance.
        base = np.array([.115,.16,.196])*(1+.53*tone)[:, :, None]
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
