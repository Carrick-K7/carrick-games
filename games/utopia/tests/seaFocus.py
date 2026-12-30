"""Hold the bottom still. Swing the eye past a bright and shaded patch."""
import json
from math import asin, atan2, cos, hypot, pi, sin, tan
from pathlib import Path
import subprocess

import moderngl as gl
import numpy as np


game = Path(__file__).resolve().parents[1]
frag = json.loads(subprocess.check_output([
    'node', '--experimental-transform-types', '--input-type=module', '-e',
    "import { surfaceFragment } from './src/optics.ts'; console.log(JSON.stringify(surfaceFragment))"
], cwd=game))
functions = frag[frag.index('vec2 sunlightEntry('):frag.index('void main()')]
# Export both the optical coordinate and the location used for the shadow tap.
functions = functions.replace(' vec3 w=vec3(dot(q,', ' recorded=q; vec3 w=vec3(dot(q,')
light = frag[frag.index(' if(pixel<.227&&nearW'):frag.index(' float visibility=clamp(')]
ctx = gl.create_standalone_context(backend='egl')
program = ctx.program(vertex_shader="""#version 330
void main(){
 gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);
}""",fragment_shader="""#version 330
uniform float depth,height;
uniform vec3 sun;
uniform vec2 tilt;
const float time=17.83,day=1.,rain=0.,dusk=0.,seaY=-.87;
vec2 recorded;
vec3 occlusion;
float shadows(vec3 point,float bias){
 occlusion=point;
 return smoothstep(.11,.195,abs(sin(3.1*point.x-.47*point.z)));
}
layout(location=0)out vec4 position;
layout(location=1)out vec2 colour;
""" + functions + """
void main(){
 const float nearW=1.,pixel=.02,sand=1.;
 vec2 target=vec2(91.,221.)+gl_FragCoord.xy*.03125;
 vec2 p=target-tilt*(depth+height);
 vec3 P=vec3(p.x,seaY+height,p.y);
 vec3 water=vec3(0.);
 float sunlit=shadows(P,.56);
""" + light + """
 position=vec4(recorded,occlusion.xz);
 colour=vec2(water.g,occlusion.y);
}""")
draw = ctx.vertex_array(program, [])
w,h = 160,96
buffer = ctx.framebuffer([ctx.texture((w,h),n,dtype='f4') for n in (4,2)])
buffer.use()
y,x = np.indices((h,w))
patch = np.stack([91.+(x+.5)/32,221.+(y+.5)/32],axis=-1)
total = leaks = 0
peak = shade_peak = plane_peak = movement = light_sum = 0.
for minutes in (372,720,1062):
    t = (minutes-360)/1440*2*pi
    l = np.array([cos(t), max(.18,1.4*sin(t)+.22), .52*sin(t+.83)+.55])
    l /= np.linalg.norm(l)
    program['sun'].value = tuple(l)
    xy = l[[0,2]]
    # Independent angular form of Snell's law with the game's index ratio.
    angle = atan2(hypot(*xy),l[1])
    travel = xy/np.linalg.norm(xy)*tan(asin(.751*sin(angle)))
    for depth in (.19,.8,2.4,5.13):
        program['depth'].value = depth
        want = patch+travel*depth
        dark = np.abs(np.sin(3.1*want[:,:,0]-.47*want[:,:,1])) < .105
        for height in (-.067,0.,.074):
            program['height'].value = height
            base = None
            for tilt in [(0.,0.),(.24,-.27),(-.63,.68),(.13,.98),(-1.,-.24)]:
                program['tilt'].value = tilt
                draw.render(vertices=3)
                def read(i,n):
                    raw=buffer.read(components=n,attachment=i,dtype='f4')
                    z=np.frombuffer(raw,dtype='f4').reshape(h,w,n)
                    assert np.isfinite(z).all()
                    return z
                fields = read(0,4)
                values = read(1,2)
                green = values[:,:,0]
                if base is None:
                    base = green
                movement = max(movement,float(np.max(abs(green-base))))
                peak = max(peak,float(np.max(abs(fields[:,:,:2]-want))))
                shade_peak = max(shade_peak,float(np.max(abs(fields[:,:,2:]-want))))
                plane_peak = max(plane_peak,float(np.max(abs(values[:,:,1]+.87))))
                leaks += int(np.sum(green[dark]>.001))
                total += w*h
                light_sum += float(green.sum())
print('solar entry, shadow XZ and Y, view shift, leaks, mean',total,peak,shade_peak,plane_peak,movement,leaks,light_sum/total)
assert total==2764800 and light_sum/total>.004
assert peak<.00005 and shade_peak<.00005 and plane_peak<.000001
assert movement<.002 and leaks==0
print('PASS pier shade and view-independent underwater sunlight')
