"""Read the game's mirror UVs and compare with a fresh ray / wall intersection."""
import json
from pathlib import Path
import subprocess

import moderngl as gl
import numpy as np


game = Path(__file__).resolve().parents[1]
scene = """
import * as T from 'three'
import { sea, reflectCamera } from './src/water.ts'
import { surfaceFragment } from './src/optics.ts'
import { seaViews } from './tests/seaViews.mjs'
const shots=seaViews('harbours',{morning:[572,0],rain:[1278,3]})
const views=[]
for(const id of ['reflection0','stay','pier','cargo']){
  const {eye,aim,fov}=shots.find(s=>s.id==='morning-'+id)
  const c=new T.PerspectiveCamera(fov,16/9,.035,2100)
  c.position.set(...eye)
  c.lookAt(...aim)
  const m=c.clone()
  const matrix=reflectCamera(c,m)
  views.push({id,eye:m.position.toArray(),matrix:matrix.toArray(),near:m.near,far:m.far})
}
console.log(JSON.stringify({sea,views,surfaceFragment}))
"""
data = json.loads(subprocess.check_output([
    'node', '--experimental-transform-types', '--input-type=module', '-e', scene
], cwd=game))
fragment = data['surfaceFragment']
part = fragment[fragment.index('vec3 skyline('):fragment.index('vec2 chart(')]
ctx = gl.create_standalone_context(backend='egl')
program = ctx.program(vertex_shader="""#version 330
void main(){
  gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);
}""", fragment_shader="""#version 330
#define texture2D texture
uniform mat4 mirrorPV;
uniform vec4 mirrorStep;
uniform vec2 mirrorClip;
uniform sampler2D reflection,mirrorDepth,points;
uniform float seaY;
const float refl=1.;
vec3 P;
vec3 skyColor(vec3 dir){ return vec3(0.); }
out vec4 rgba;
""" + part + """
void main(){
  P=texelFetch(points,ivec2(gl_FragCoord.xy),0).xyz;
  // A perfectly flat interface isolates camera movement from wave normals.
  rgba=vec4(skyline(vec3(0.,1.,0.),vec3(0.,-1.,0.),5.,.83),1.);
}""")
draw = ctx.vertex_array(program, [])
w,h = 80,44
size = np.array([1680,945])
target = ctx.simple_framebuffer((w,h),components=4,dtype='f4')
target.use()
# The mirror stores an affine colour ramp, so filtered UVs can be read
# directly from red and green, including the symmetric roughness taps.
ty,tx = np.indices((216,384),dtype='f4')
uv = np.stack([(tx+.5)/384,(ty+.5)/216],axis=-1)
image = ctx.texture((384,216),2,uv.tobytes(),dtype='f4')
image.filter = (gl.LINEAR,gl.LINEAR)
image.use(0)
depth = ctx.texture((1,1),1,dtype='f4')
depth.use(1)
points = ctx.texture((w,h),3,dtype='f4')
points.use(2)
program['reflection'].value = 0
program['mirrorDepth'].value = 1
program['points'].value = 2
sea = data['sea']
program['seaY'].value = sea
iy,ix = np.mgrid[.075:.48:complex(h),.08:.92:complex(w)]
screen = np.stack([ix*2-1,iy*2-1,ix*0,ix*0+1],axis=-1)
errors = []
stationary = []
initial = []
for view in data['views']:
    m = np.array(view['matrix']).reshape(4,4).T
    eye = np.array(view['eye'])
    a,b = view['near'],view['far']
    world = screen @ np.linalg.inv(m).T
    ray = world[:,:,:3]/world[:,:,3:] - eye
    dist = (sea-eye[1])/ray[:,:,1:2]
    water = eye + ray*dist
    z = (water-eye) @ m[3,:3]
    points.write(water.astype('f4').tobytes())
    program['mirrorClip'].value = a,b
    program['mirrorPV'].write(m.T.astype('f4').tobytes())
    for wall in [12.,45.,310.]:
        depth.write(np.float32(b*(wall-a)/(wall*(b-a))).tobytes())
        for delta in [(0,0,0),(.022,0,-.04),(-.081,.015,0),(.135,-.065,.23),(-.29,.04,.18)]:
            moved = eye + delta
            d = water - moved
            # Intersect the new eye ray with a wall facing the OLD mirror.
            hit = moved+d*((wall-np.dot(delta,m[3,:3]))/(d @ m[3,:3]))[:,:,None]
            projected = hit @ m[:,:3].T + m[:,3]
            want = .5+.5*projected[:,:,:2]/projected[:,:,3:]
            use = (z>1.3)&(z<wall)&np.all((want>.05)&(want<.95),axis=2)
            assert use.sum()>500
            program['mirrorStep'].write((m[:,:3] @ delta).astype('f4').tobytes())
            draw.render(vertices=3)
            read = np.frombuffer(target.read(components=4,dtype='f4'),dtype='f4').reshape(h,w,4)
            result = np.linalg.norm((read[:,:,:2]-want)*size,axis=2)[use]
            if any(delta):
                errors.extend(result)
                initial.extend(np.linalg.norm((screen[:,:,:2]*.5+.5-want)*size,axis=2)[use])
            else:
                stationary.extend(result)
for title,samples in [('unshifted',initial),('moving',errors),('stationary',stationary)]:
    print(title,len(samples),'mirror pixels, mean/p95/max',np.mean(samples),np.percentile(samples,95),max(samples))
assert max(stationary)<.12
assert max(errors)<.12
assert np.percentile(initial,95)>5.
