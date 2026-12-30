"""EGL probe of the direct solar lobe and refracted light on a moving sea patch."""
import base64
import json
from pathlib import Path
import subprocess

import moderngl as gl
import numpy as np

game = Path(__file__).resolve().parents[1]
source = """
import { waterFrag } from './src/shaders.ts'
import { spectrumShader } from './src/waterSpectrum.ts'
import { smooth, sin, cos, TAU, rand } from './src/math.ts'
// Test the two light directions used at noon and 17:42.
const states = []
for(const minutes of [720,1062]){
  for(const rain of [0,1]){
    const time = ((minutes/60 - 6)/24)*TAU
    const elevation = sin(time)
    const day = smooth((elevation+.16)/.38)
    const dusk = Math.exp(-(((elevation-.05)/.28)**2))*(1-rain*.83)
    const v = [cos(time),Math.max(.18,elevation*1.4+.22),.52*sin(time+.83)+.55]
    states.push({minutes,sun:v.map(x=>x/Math.hypot(...v)),day,dusk,rain})
  }
}
const r=rand(299)
const grain=Buffer.from(Uint8Array.from({length:256*256},()=>r()*256)).toString('base64')
console.log(JSON.stringify({states,waterFrag,spectrumShader,grain}))
"""
bundle = json.loads(subprocess.check_output([
    'node', '--experimental-transform-types', '--input-type=module', '-e', source
], cwd=game))
frag = bundle['waterFrag']


def block(start, end):
    at = frag.index(start)
    return frag[at:frag.index(end, at + len(start))]


# Project a real camera ray through each pixel into a patch centred on the
# specular direction. Omit walls, wakes and diffuse sky, so they cannot
# change the result. Keep the exact spectral, noise, antialias and gold terms.
assert bundle['spectrumShader'] in frag
program_source = """#version 330
uniform sampler2D grain;
uniform float rain,day,dusk,time,sh,height;
uniform vec3 sun;
uniform vec2 uvStep;
uniform float side;
uniform vec3 background;
out vec4 colour;
""" + block('float noise(', 'vec3 mist(').replace('texture2D(', 'texture(') + \
    bundle['spectrumShader'] + block('vec2 sunlightEntry(', 'void main()') + """
void main(){
 vec2 uv=gl_FragCoord.xy*uvStep-1.;
 vec3 axis=vec3(side*sun.x,-sun.y,side*sun.z);
 vec3 right=normalize(cross(axis,vec3(0.,1.,0.)));
 vec3 e=normalize(axis+right*uv.x*.275+cross(right,axis)*uv.y*.1546875);
 float d=height/(-e.y);
 vec2 p=vec2(95.,218.)+e.xz*d;
""" + block('float pixel=max(length(dFdx(p))', 'vec4 bath=') + \
    block('float swell=noise(p*vec2(', 'vec3 drops=') + \
    block('vec3 n=normalize(vec3(-slope.x', 'float facing=') + \
    block('float sunlit=', 'float reef=') + """
 vec3 c=background;
""" + block('float glint=', 'float shore=') + """
 colour=vec4(c,refractedLight(sunlightEntry(p,vec2(0.),1.3,0.),pixel)*sunlit);
}
"""
ctx = gl.create_standalone_context(backend='egl')
program = ctx.program(vertex_shader="""#version 330
void main(){
 vec2 xy=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(xy*2.-1.,0.,1.);
}
""", fragment_shader=program_source)
quad = ctx.vertex_array(program, [])
noise = ctx.texture((256,256),1,base64.b64decode(bundle['grain']))
noise.build_mipmaps()
noise.filter = gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR
noise.use(location=0)
w,h=320,180
target=ctx.simple_framebuffer((w,h),components=4,dtype='f4')
target.use()
program['uvStep'].value=2/w,2/h


def render(state, t, side=1, height=4., shadow=1., background=(0.,0.,0.)):
    for field in ['sun','day','dusk','rain']:
        program[field].value=state[field]
    for field,value in dict(sh=shadow,time=t,side=side,height=height).items():
        program[field].value=value
    program['background'].value=background
    target.clear()
    quad.render(mode=gl.TRIANGLES,vertices=3)
    rgba=np.frombuffer(target.read(components=4,dtype='f4'),dtype=np.float32).reshape(h,w,4)
    assert np.all(np.isfinite(rgba)) and np.all(rgba>=0)
    return rgba

daylight={}
for state in bundle['states']:
    for height in (4.,38.):
        clip=np.stack([render(state,14.33+i/60,height=height) for i in range(30)])
        back=render(state,14.33,-1,height)
        dark=render(state,14.33,height=height,shadow=0)
        sun=clip[...,0]
        energy=sun.mean(axis=0)
        tv=np.abs(np.diff(sun.clip(0,1),axis=0))
        x,y=np.average(np.arange(w),weights=energy.sum(axis=0)),np.average(np.arange(h),weights=energy.sum(axis=1))
        print(state['minutes'],state['rain'],height,'red, away, caustic, clipped, p99 shift, steps > .45, ctr',
              *[round(float(v),6) for v in (sun.mean(),back[...,0].mean(),clip[...,3].mean(),np.mean(sun>=1),
                np.quantile(tv,.99),np.mean(tv>.45),x,y)])
        assert np.count_nonzero(dark)==0
        assert np.max(sun)>0 and np.mean(sun) > np.mean(back[...,0])*10
        assert abs(x-w/2)<w*.12 and abs(y-h/2)<h*.15
        assert np.max(clip[...,:3]) < 1.
        assert np.quantile(tv,.99)<.15 and np.mean(tv>.45)<.00001
        key=(state['minutes'],height)
        if not state['rain']:
            daylight[key]=float(sun.mean())
            assert daylight[key]>.05
            if height==4.:
                assert clip[...,3].mean()>.05
        else:
            assert 0<sun.mean()<.1*daylight[key]
        for bg in [(.123,.469,.446),(.85,.935,.956),(.975,.83,.699)]:
            lit=render(state,14.33,height=height,background=bg)[...,:3]
            assert np.all(lit>=np.array(bg,dtype=np.float32)) and np.max(lit)<=1.
print('PASS sun, reflections on bright backgrounds, shadow and caustics')
