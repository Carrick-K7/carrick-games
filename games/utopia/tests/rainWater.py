"""Render the sea shader's rain contribution in isolation on a fixed patch."""
from pathlib import Path
import json
import subprocess

import moderngl as gl
import numpy as np


game = Path(__file__).resolve().parents[1]
source = """
import { waterFrag } from './src/shaders.ts'
import { weatherNames } from './src/save.ts'
console.log(JSON.stringify({waterFrag, weatherNames}))
"""
bundle = json.loads(subprocess.check_output([
    'node', '--experimental-transform-types', '--input-type=module', '-e', source
], cwd=game))
frag = bundle['waterFrag']
assert bundle['weatherNames'] == ['晴朗','多云','小雨','大雨','雨后']
# The five atmospheric values used by Game.frame, in save-file order.


def block(start, end):
    at = frag.index(start)
    return frag[at:frag.index(end, at + len(start))]


# Keep the actual hash, antialiasing, radial envelope and storm mix. Isolate
# the contribution so a change in sky colour can't masquerade as a drop.
sh = """#version 330
uniform float rain,time,pixel,d;
out vec4 colour;
""" + block('float hash(', 'float noise(') + block('float band(', 'vec3 shipWaves(') + \
    block('vec3 impact(', 'vec3 skyline(') + """
void main(){
 vec2 p=vec2(87.7,219.2)+.032*gl_FragCoord.xy;
 vec2 slope=vec2(0.);
""" + block('vec3 drops=', 'vec3 wash=') + """
 colour=vec4(slope,drops.z,1.);
}
"""
ctx = gl.create_standalone_context(backend='egl')
programme = ctx.program(vertex_shader="""#version 330
void main(){
 vec2 xy=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(xy*2.-1.,0.,1.);
}
""", fragment_shader=sh)
quad = ctx.vertex_array(programme, [])
target = ctx.simple_framebuffer((384, 256), components=4, dtype='f4')
target.use()


def run(weather, t, distance=7, footprint=.009):
    programme['rain'].value = [0, .36, .67, 1, .18][weather]
    programme['time'].value = t
    programme['pixel'].value = footprint
    programme['d'].value = distance
    target.clear()
    quad.render(mode=gl.TRIANGLES, vertices=3)
    screen = np.frombuffer(target.read(components=4, dtype='f4'), dtype=np.float32).reshape(-1, 4)
    assert np.isfinite(screen).all() and (screen[:, 3] == 1).all()
    return screen[:, :3]


history = []
for state in range(5):
    readings = np.stack([run(state, 17.3 + k/24) for k in range(24)])
    amount = readings[:, :, 2]
    active = int(np.count_nonzero(amount > .01))
    history.append(active)
    print(bundle['weatherNames'][state], amount.size, active, round(float(amount.mean()), 6))
    if state in (2, 3):
        assert np.all(np.max(np.abs(np.diff(readings, axis=0)), axis=(1,2)) > .1)
        assert (amount >= 0).all() and np.max(np.abs(readings[:, :, :2])) > .02
        for dist, footprint in [(106, .01), (12, .11), (134, .18)]:
            assert not np.count_nonzero(run(state, 17.3, dist, footprint))
    else:
        assert np.count_nonzero(readings) == 0
assert 0 < history[2] < history[3] * .75
print('PASS calm and wet sea states, ring density and motion, distance and footprint cutoff')
