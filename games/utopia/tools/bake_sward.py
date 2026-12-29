"""2.40 by 1.20 metre turf sample. R is cover, GB are local XZ normals."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

from bake_maple import periodic

SIZE=(2048,1024)
PITCH=2400/SIZE[0]


def bake(source,dest,channels=None):
    with Image.open(source) as image:
        assert image.size==(4096,4096) and image.mode=='RGBA'
        assert image.getextrema()[3]==(255,255)
        r=image.getchannel('R')
        assert all(image.getchannel(c).tobytes()==r.tobytes() for c in 'GB')
        blades=np.array(r.resize(SIZE,Image.Resampling.LANCZOS),dtype='f')/255
    assert .12<blades.std()<.22
    for axis in (0,1):
        periodic(blades,axis,5)
    # Compress the exposed clay. Lift the rolled blades following the
    # strand direction in the source, leaving the filaments at full width.
    cover=np.clip((blades-.193)/.749,0,1)
    height=.177+2.43*cover
    def slope(axis):
        return (np.roll(height,1,axis)-np.roll(height,-1,axis))/(2*PITCH)
    normal=np.stack([slope(1),slope(0),np.ones_like(height)],axis=2)
    normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    roughness=.958-.164*cover
    data=np.stack([cover*255,128+140*normal[:,:,0],128+140*normal[:,:,1]],axis=2)
    assert data.min()>=0 and data.max()<=255
    Image.fromarray(np.rint(data).astype('uint8')).save(dest,compress_level=9)
    if channels:
        channels.mkdir(parents=True,exist_ok=True)
        for name,field in [('height',height/3),('normal',.5+.5*normal),('roughness',roughness)]:
            Image.fromarray(np.rint(255*field).astype('uint8')).save(channels/(name+'.png'))
    sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
    print(json.dumps(dict(input=sha(source),packed=sha(dest),mean=float(cover.mean()),
                          reliefMm=[float(height.min()),float(height.max())],
                          roughness=[float(roughness.min()),float(roughness.max())])))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('destination',type=Path)
    p.add_argument('--channels',type=Path)
    a=p.parse_args()
    bake(a.source,a.destination,a.channels)
