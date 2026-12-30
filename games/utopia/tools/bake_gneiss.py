"""2.8 by 1.4 metre gneiss. Red is mineral relief, GB the tangent normal."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

from bake_maple import periodic

SIZE=(2048,1024)
PITCH=2800/SIZE[0]


def bake(source,dest,channels=None):
    with Image.open(source) as image:
        assert image.size==(4096,4096) and image.mode=='RGBA'
        assert image.getextrema()[3]==(255,255)
        r=image.getchannel('R')
        assert all(image.getchannel(c).tobytes()==r.tobytes() for c in 'GB')
        facet=np.array(r.resize(SIZE,Image.Resampling.LANCZOS),dtype='f')/255
    assert .068<facet.std()<.235
    for axis in (0,1):
        periodic(facet,axis,5)
    # A narrow black schist layer separates the lifted quartz lenses.
    # Leave headroom for both slopes before converting to eight bits.
    relief=np.clip((facet-.081)/.843,0,1)
    height=.13+2.71*relief
    def slope(axis):
        return (np.roll(height,1,axis)-np.roll(height,-1,axis))/(2*PITCH)
    normal=np.stack([slope(1),slope(0),np.ones_like(height)],axis=2)
    normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    roughness=.879-.249*relief
    data=np.stack([relief*255,128+127*normal[:,:,0],128+127*normal[:,:,1]],axis=2)
    assert data.min()>=0 and data.max()<=255
    Image.fromarray(np.rint(data).astype('uint8')).save(dest,compress_level=9)
    if channels:
        channels.mkdir(parents=True,exist_ok=True)
        for name,field in [('height',height/3),('normal',.5+.5*normal),('roughness',roughness)]:
            Image.fromarray(np.rint(255*field).astype('uint8')).save(channels/(name+'.png'))
    sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
    print(json.dumps(dict(input=sha(source),packed=sha(dest),mean=float(relief.mean()),
                          reliefMm=[float(height.min()),float(height.max())],
                          roughness=[float(roughness.min()),float(roughness.max())])))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('destination',type=Path)
    p.add_argument('--channels',type=Path)
    a=p.parse_args()
    bake(a.source,a.destination,a.channels)
