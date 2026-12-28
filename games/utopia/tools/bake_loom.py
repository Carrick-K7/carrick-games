"""Pack broken twill density and thread normals from a 640 x 576 mm swatch."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from PIL import Image
from bake_maple import periodic

SIZE = 2048


def bake(source, destination, channels):
    with Image.open(source) as im:
        assert im.mode == 'RGBA' and im.size == (4096, 4096)
        assert im.getextrema()[3] == (255, 255)
        x = im.getchannel('R')
        assert all(x.tobytes() == im.getchannel(c).tobytes() for c in 'GB')
        thread = np.array(x.resize((SIZE, SIZE), Image.Resampling.LANCZOS), dtype='f') / 255.
    assert .067 < thread.std() < .129
    for axis in [0, 1]:
        periodic(thread, axis, 6)
    thread -= thread.mean()
    # Offset in millimetres. Central differences across the wrapped seam
    # make the last and first stitches share the same tangent direction.
    height = .89 * thread
    u, v = [(np.roll(height,1,i) - np.roll(height,-1,i)) / (2 * mm / SIZE)
            for i, mm in [(1,640), (0,576)]]
    length = np.sqrt(1 + u*u + v*v)
    nx, ny = u / length, v / length
    data = np.stack([128+384*thread, 128+198*nx, 128+198*ny], axis=-1)
    clipped = np.count_nonzero((data<0)|(data>255))
    assert clipped == 0
    packed = data.round().astype('uint8')
    Image.fromarray(packed).save(destination, compress_level=9)
    if channels:
        channels.mkdir(parents=True, exist_ok=True)
        normal = np.stack((nx, ny, 1/length), axis=-1)
        Image.fromarray((normal * 127.5 + 127.5).round().astype('uint8')).save(channels/'normal.png')
        for key, values in [('density',thread+.5), ('height',height+.5), ('roughness',.746-.25*thread)]:
            Image.fromarray((values.clip(0,1)*65535).round().astype('uint16')).save(channels/(key+'.png'))
    print(json.dumps(dict(std=packed.std(axis=(0,1)).tolist(), peak=float(np.abs(height).max()), clipped=int(clipped),
                          source=hashlib.sha256(source.read_bytes()).hexdigest(),
                          packed=hashlib.sha256(destination.read_bytes()).hexdigest())))


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('source', type=Path)
    p.add_argument('destination', type=Path)
    p.add_argument('--channels', type=Path)
    args = p.parse_args()
    bake(args.source, args.destination, args.channels)
