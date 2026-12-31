"""Pack the South Bay sand relief (1440 mm x 720 mm), without baked light."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from PIL import Image
from bake_maple import periodic

SIZE=(2048,1024)
PITCH=1440/SIZE[0]


def bake(source,destination,channels=None):
    with Image.open(source) as image:
        assert image.size==(4096,4096) and image.mode=='RGBA'
        assert image.getextrema()[3]==(255,255)
        r=image.getchannel('R')
        assert all(image.getchannel(c).tobytes()==r.tobytes() for c in 'GB')
        level=np.array(r.resize(SIZE,Image.Resampling.LANCZOS),dtype='f')/255
    for axis in (0,1):
        periodic(level,axis,5)
    assert .04<level.std()<.31
    # Set the low pockets and the ridges above the 0.3 / 99.7 percentiles.
    # Quantize height first so the packed normal can be reconstructed.
    low,high=np.quantile(level,[.003,.997])
    scalar=np.rint(np.clip((level-low)/(high-low),0,1)*255)
    c=scalar/255
    height=.04+1.2*c
    def gradient(axis):
        return (np.roll(height,1,axis)-np.roll(height,-1,axis))/(2*PITCH)
    n=np.stack([gradient(1),gradient(0),np.ones_like(c)],axis=2)
    n/=np.linalg.norm(n,axis=2,keepdims=True)
    dry=.932-.173*c
    saturated=.391-.162*c
    data=np.stack([scalar,128+140*n[:,:,0],128+140*n[:,:,1]],axis=2)
    assert data.min()>=0 and data.max()<=255
    Image.fromarray(np.rint(data).astype('uint8')).save(destination,compress_level=9)
    if channels:
        channels.mkdir(parents=True,exist_ok=True)
        for key,field in [('height',c),('normal',n*.5+.5),('dry',dry),('wet',saturated)]:
            Image.fromarray(np.rint(field*255).astype('uint8')).save(channels/(key+'.png'))
    sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
    print(json.dumps(dict(input=sha(source),packed=sha(destination),mean=float(c.mean()),
        contrast=float(c.std()),heightMm=[float(height.min()),float(height.max())],
        dry=[float(dry.min()),float(dry.max())],wet=[float(saturated.min()),float(saturated.max())])))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('destination',type=Path)
    p.add_argument('--channels',type=Path)
    a=p.parse_args()
    bake(a.source,a.destination,a.channels)
