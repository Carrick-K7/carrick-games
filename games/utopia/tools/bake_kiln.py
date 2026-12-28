"""Bake the tiled kiln graph into a 3.2 m square clay surface.

R is perceptual roughness. GB = 128 + 640 * tangent-space normal XY.
All channels are linear data, the first row corresponds to V=0.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from PIL import Image
from bake_maple import periodic

SIZE = 2048
PITCH = 3200 / SIZE


def bake(src, dest, channels):
    with Image.open(src) as image:
        assert image.mode == 'RGBA' and image.size == (4096, 4096)
        assert image.getextrema()[3] == (255, 255)
        x = image.getchannel('R')
        assert all(x.tobytes() == image.getchannel(c).tobytes() for c in 'GB')
        tone = np.array(x.resize((SIZE, SIZE),Image.Resampling.LANCZOS), dtype='f') / 255.
    assert .052 < tone.std() < .11
    for axis in (0,1):
        periodic(tone,axis,20)
    stone = (tone - tone.mean())
    # Fired iron varies the glaze, shallow pressed marks hold duller slip.
    rough = np.clip(.582 - .84 * stone, .348, .84)
    height = stone * 1.54 - np.maximum(-stone - .08,0) * .48
    du,dv = [(np.roll(height,1,i)-np.roll(height,-1,i))/(2*PITCH) for i in (1,0)]
    length = np.sqrt(1+du*du+dv*dv)
    du /= length
    dv /= length
    data = np.stack((rough * 255, 128 + 640*du, 128 + 640*dv),axis=-1)
    clipped = np.count_nonzero((data<0) | (data>255))
    assert clipped < SIZE*SIZE*.0001
    packed = data.clip(0,255).round().astype('uint8')
    Image.fromarray(packed).save(dest, compress_level=9)
    if channels:
        channels.mkdir(parents=True, exist_ok=True)
        for name,values in [('roughness',rough), ('height',.5+height*.49), ('density',tone)]:
            Image.fromarray((values.clip(0,1)*65535).round().astype('uint16')).save(channels/(name+'.png'))
        normal = np.stack((du,dv,1/length),axis=-1)
        Image.fromarray((normal*127.5+127.5).round().astype('uint8')).save(channels/'normal.png')
    print(json.dumps(dict(width=SIZE, channelDeviation=packed.std(axis=(0,1)).tolist(),
                          clipped=int(clipped), source=hashlib.sha256(src.read_bytes()).hexdigest(),
                          packed=hashlib.sha256(dest.read_bytes()).hexdigest())))


if __name__ == '__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('destination',type=Path)
    p.add_argument('--channels',type=Path)
    args=p.parse_args()
    bake(args.source,args.destination,args.channels)
