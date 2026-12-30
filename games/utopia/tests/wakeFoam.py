"""Exercise the actual wake function at both ferry stops and each history knot."""
from pathlib import Path
import json
import subprocess

import moderngl as gl
import numpy as np


# Keep the chart fixed in world space while the ferry turns. A camera
# attached to a hull would rotate the entire patch in this comparison.
fixture = """
import { wakeShader } from './src/wake.ts'
import { waterFrag } from './src/shaders.ts'
import { wakeSeconds } from './src/hulls.ts'
import { vessels, wakeTrack } from './src/water.ts'
import assert from 'node:assert/strict'
assert(waterFrag.includes(wakeShader))
const landings=[]
for(const t of [50,125]){
  const centre=vessels(t)[3].toArray().slice(0,2)
  const axis=vessels(t-.05)[3].toArray().slice(2)
  const sample=s=>({time:s,path:wakeTrack(s).flatMap(p=>p.toArray())})
  const pairs=[]
  for(const event of [t,t+12])for(const age of wakeSeconds){
    // Velocity is measured over the following millisecond, so centre
    // the pair on the midpoint of that finite-difference interval.
    const at=event+age-.0005
    for(const step of [.002,1/60]){
      pairs.push([step,sample(at-step/2),sample(at+step/2)])
    }
  }
  const run=[-1.1,0,.49,1.24,2.32,3.74,5.6,8.01,10.25,11.88,12,12.49,13.24,14.32,15.74]
  landings.push({centre,axis,pairs,series:run.map(dt=>sample(t+dt))})
}
console.log(JSON.stringify({landings,wakeShader}))
"""
data = json.loads(subprocess.check_output(
    ['node', '--experimental-transform-types', '--input-type=module', '-e', fixture],
    cwd=Path(__file__).resolve().parents[1]))
ctx = gl.create_standalone_context(backend='egl')
program = ctx.program(vertex_shader="""#version 330
void main(){
  vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(v,0.,1.);
}
""", fragment_shader="""#version 330
uniform float time;
uniform vec2 centre, axis;
out vec4 result;
""" + data['wakeShader'] + """
void main(){
  vec2 u=normalize(axis), v=vec2(-u.y,u.x);
  vec2 q=gl_FragCoord.xy*.089-vec2(27.7,10.68);
  // Isolate bow and stern foam from wind chop and the moving background.
  result=vec4(shipWaves(centre+q.x*u+q.y*v,3,0.,.089),1.);
}
""")
vao = ctx.vertex_array(program, [])
target = ctx.simple_framebuffer((400, 240), components=4, dtype='f4')
target.use()


def frame(sample):
    program['time'].value = sample['time']
    # A driver can discard later, unused vessels from this constant-index probe.
    traffic = program['traffic']
    traffic.write(np.asarray(sample['path'][:4*traffic.array_length], 'f4').tobytes())
    vao.render(mode=gl.TRIANGLES, vertices=3)
    pixels = np.frombuffer(target.read(components=4, dtype='f4'), 'f4').reshape(-1, 4)
    assert ctx.error == 'GL_NO_ERROR' and np.isfinite(pixels).all()
    assert np.all(pixels[:, 3] == 1) and np.min(pixels[:, 0]) >= 0
    return pixels[:, 0]


for landing in data['landings']:
    for key in ('centre', 'axis'):
        program[key].value = landing[key]
    area = [float(frame(s).sum()) for s in landing['series']]
    assert area[0] > 1000 and all(a > b for a, b in zip(area[:7], area[1:8])), area
    assert max(area[7:11]) == 0 and all(a < b for a, b in zip(area[10:], area[11:])), area
    print('PASS previous trail decays in place, berth is still, new trail grows', area)
    for fast in (True, False):
        pairs = [(a, b) for step, a, b in landing['pairs'] if (step < .01) == fast]
        assert len(pairs) == 14
        delta = np.array([np.abs(frame(a) - frame(b)) for a, b in pairs])
        # In 2 ms a ferry advances less than 0.006 world units. A 60 Hz
        # step travels about half a pixel here, so allow real edge motion.
        peak = float(delta.max())
        total = float(delta.sum(axis=1).max())
        assert peak < (.09 if fast else .45) and total < (50 if fast else 270), (peak, total)
        print('PASS wake continuity', '2 ms' if fast else '60 Hz', delta.size,
              'peak', peak, 'largest L1', total, 'above .15', np.count_nonzero(delta > .15))
