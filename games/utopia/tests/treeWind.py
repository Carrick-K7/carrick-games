"""Measure wind at real tree joints with transform feedback, using render.py's EGL stack."""
import json
from pathlib import Path
import subprocess

import moderngl as gl
import numpy as np


# Read the cap and leaf vertices separately. A nominal centre used for both
# would miss a detached root or a different UV-driven gust on the leaf.
scene = r"""
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {hedge, shrubs} from './src/hedges.ts'
import {reeds, sedge} from './src/riparian.ts'
import {bankGrass, treeBed, flowering} from './src/meadow.ts'
import {Kit, shapes, distantCanopies, horizonCanopies} from './src/kit.ts'
import {branchFrames} from './src/arbor.ts'
import {tree, palm, wood} from './src/botany.ts'
import {vert} from './src/shaders.ts'
import {boughVert,fieldVert} from './src/treeShade.ts'

const rows=[], fixed=[], links=[], neighbours=[], fronds=[]
function sample(batch, geom, at, index=0) {
  const {position:p,uv}=geom.attributes
  const v=new Vector3()
  for(let i=0;i<p.count;i++){
    if(v.fromBufferAttribute(p,i).distanceToSquared(at)>1e-12)continue
    return rows.push([...v.toArray(),uv.getX(i),uv.getY(i),
      ...batch.fx.slice(index*4,index*4+4), ...batch.mat.slice(index*16,index*16+16)])-1
  }
  assert.fail('anchor not found on '+batch.kind)
}
for (const [kind,seed] of [['leaf',.25],['fir',.115],['sakura',.742],['autumn',.52]]){
  const adjacent=[]
  for (const x of [5,9]){
    const k=new Kit(null,false,true)
    tree(k,x,7,3.73,()=>seed,.08,kind==='sakura',kind==='autumn'?0xcd7024:undefined)
    k.flush()
    const list=[...k.buckets.values()]
    const crown=list.find(b=>b.fx[0]===4&&b.fx[1]===0&&b.fx[3]===1)
    const {position:p,uv,normal}=crown.full.attributes
    const block=shapes.soft.attributes.position.count
    for(let j=0;j<p.count;j+=block){
      let top=j
      for(let i=j+1;i<j+block;i++)if(p.getY(i)>p.getY(top))top=i
      rows.push([p.getX(top),p.getY(top),p.getZ(top),uv.getX(top),uv.getY(top),
        ...crown.fx, ...crown.mat, normal.getX(top),normal.getY(top),normal.getZ(top)])
    }
    const bone=list.find(b=>branchFrames.has(b.kind))
    const leaf=list.find(b=>b.fx[0]===4&&b.fx[1]===2)
    const trunk=list.find(b=>b.kind===wood)
    for(const g of [shapes[wood],trunk.reduced]) {
      const pos=g.attributes.position
      let foot=0
      for(let i=1;i<pos.count;i++)if(pos.getY(i)<pos.getY(foot))foot=i
      fixed.push(sample(trunk,g,new Vector3().fromBufferAttribute(pos,foot)))
    }
    const [axis,...forks]=branchFrames.get(bone.kind)
    const tips=[]
    for(const level of ['full','reduced']){
      fixed.push(sample(bone,bone[level],axis.start))
      for(const {end} of forks){
        const a=sample(bone,bone[level],end)
        const b=sample(leaf,leaf[level],end)
        links.push([a,b])
        tips.push(a)
      }
    }
    adjacent.push(tips)
  }
  neighbours.push(adjacent)
}
const k=new Kit(null,false,true)
palm(k,4,8,4.3,()=>.45)
const fan=[...k.buckets.values()].find(b=>b.fx[0]===4&&b.fx[1]===3)
const g=shapes[fan.kind], p=g.attributes.position
let tip=0
for(let i=1;i<p.count;i++)if(p.getX(i)>p.getX(tip))tip=i
for(let j=0;j<9;j++){
  fixed.push(sample(fan,g,new Vector3(),j))
  fronds.push(sample(fan,g,new Vector3().fromBufferAttribute(p,tip),j))
}
// Follow the ground-contact vertices on all shrub forms, a raised bed,
// a grass tuft and the six flowers on an inclined bank. Source each matrix
// from the planting routine, including its tilt and the planter's wind flag.
const feet=[], tops=[], seen=new Set()
function baseAndTip(batch, levels){
  if(seen.has(batch.kind))return
  seen.add(batch.kind)
  for(const key of [batch.kind, distantCanopies.get(batch.kind), horizonCanopies.get(batch.kind)].slice(0,levels)){
    const {position:p,uv}=shapes[key].attributes
    const take=i=>rows.push([p.getX(i),p.getY(i),p.getZ(i),uv.getX(i),uv.getY(i),
        ...batch.fx.slice(0,4), ...batch.mat.slice(0,16)])-1
    const before=feet.length
    let high=0
    for(let i=0;i<p.count;i++){
      if(p.getY(i)<=0)feet.push(take(i))
      if(p.getY(i)>p.getY(high))high=i
    }
    assert(feet.length>before && p.getY(high)>.1)
    tops.push(take(high))
  }
}
const slope=(x,z)=>.13*x-.09*z
for(let i=0;i<96 && seen.size<14;i++){
  const planted=new Kit(null,false,true), x=1.1+i*.2, z=1+.23*i
  hedge(planted,x,0,z,.85,0x547139,.76)
  bankGrass(planted,slope,x,z,.47,.31,.65,0x658763,true)
  if(!i){
    bankGrass(planted,slope,4,2,.62,.35,.42)
    treeBed(planted,-3.15,.25)
  }
  for(const batch of planted.buckets.values()){
    assert(batch.fx[0]===4)
    baseAndTip(batch,shrubs.includes(batch.kind)?3:2)
  }
}
assert(shrubs.every(name=>seen.has(name))&&flowering.every(name=>seen.has(name)))
assert.equal(seen.size,14)
assert.equal(tops.length,34)
// In both reed LODs, compare the planted tips with the local light's
// animated depth. Mud below the surface must not slide with the wind.
const shore=new Kit(null,false,true)
sedge(shore,3.16,.08,1.42,.86,.472)
shore.flush()
assert.equal(shore.swaying.length,1)
assert.equal(shore.swaying[0].kind,reeds)
baseAndTip(shore.swaying[0],2)
assert.equal(tops.length,36)
// Use real dynamic submissions. Each growth stage appears in three
// meshes and two neighbouring plants retain distinct jitter and phase.
import {cropShapes,fields} from './src/crops.ts'
import {homesteads} from './src/islanders.ts'
const fieldFrom=rows.length, rooted=[], moving=[], canes=[]
const plants=new Kit(null,true), meshes=new Set()
for(let species=0;species<4;species++){
  const {x,s}=homesteads[species]
  for(const [stage,age] of [.075,.357,.6,.94].entries()){
    for(const [cut,y] of [207,32,.85].entries()){
      const eye={x,y,z:26.5*s}
      plants.reset(eye)
      fields(plants,192*(4+age-species*.29),eye)
      plants.flush()
      const key=cropShapes[species][stage][cut]
      const b=plants.swaying.find(b=>b.kind===key)
      assert(b && b.mesh.count>=2,key)
      meshes.add(key)
      const {position:p,uv,fx}=b.mesh.geometry.attributes
      let foot=0,tip=-1,cane=-1
      for(let j=0;j<p.count;j++){
        if(p.getY(j)<p.getY(foot))foot=j
        const d=Math.hypot(p.getX(j),p.getZ(j))
        if(species===1 && d<=.051 && (cane<0||p.getY(j)>p.getY(cane)))cane=j
        if(species===1 && d<.128)continue
        if(tip<0||p.getY(j)>p.getY(tip))tip=j
      }
      assert(tip>=0 && p.getY(foot)<0 && p.getY(tip)>.1,[key,tip])
      assert.notEqual(fx.getZ(0),fx.getZ(1))
      for(const i of [0,1]){
        const take=j=>rows.push([p.getX(j),p.getY(j),p.getZ(j),uv.getX(j),uv.getY(j),
          ...fx.array.slice(4*i,4*i+4),...b.mesh.instanceMatrix.array.slice(16*i,16*i+16)])-1
        rooted.push(take(foot))
        moving.push(take(tip))
        if(species===1){
          assert(cane>=0 && p.getY(cane)>1.2)
          canes.push(take(cane))
        }
      }
    }
  }
}
assert.equal(meshes.size,48)
console.log(JSON.stringify({vert,boughVert,rows,fixed,links,neighbours,fronds,feet,tops,
  fieldVert,fieldFrom,rooted,moving,canes}))
"""
data = json.loads(subprocess.check_output(
    ['node', '--experimental-transform-types', '--input-type=module', '-e', scene],
    cwd=Path(__file__).resolve().parents[1]))
ctx = gl.create_standalone_context(backend='egl')
ctx.simple_framebuffer((1, 1)).use()
prefix = """#version 330
in vec3 position, normal;
in vec2 uv;
in mat4 instanceMatrix;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 cameraPosition;
"""
vertex = prefix + data['vert'].replace('attribute', 'in').replace('varying', 'out')
program = ctx.program(vertex_shader=vertex, varyings=['P'])
rows = np.array([r[:25] for r in data['rows']], 'f4')
directions = np.array([r[25:] or [0, 0, 0] for r in data['rows']], 'f4')
assert rows.shape[1] == 25 and np.isfinite(rows).all()
for name in ['projectionMatrix', 'viewMatrix']:
    program[name].write(np.eye(4, dtype='f4').tobytes())
streams = [(ctx.buffer(rows[:, a:b].tobytes()), fmt, name)
           for name, a, b, fmt in [('position', 0, 3, '3f'), ('uv', 3, 5, '2f'),
                                   ('fx', 5, 9, '4f'), ('instanceMatrix', 9, 25, '16f')]
           if name in program]
streams.append((ctx.buffer(directions.tobytes()), '3f', 'normal'))
program['cameraPosition'].value = (7., 2.5, 7.)
vao = ctx.vertex_array(program, streams)
out = ctx.buffer(reserve=len(rows)*12)
positions = np.empty((721, len(rows), 3), 'f4')
for frame, points in enumerate(positions):
    program['time'].value = frame/60
    vao.transform(out, mode=gl.POINTS, vertices=len(rows))
    points[:] = np.frombuffer(out.read(), 'f4').reshape((-1, 3))
assert ctx.error == 'GL_NO_ERROR' and np.isfinite(positions).all()


# The local projector has its own light-space camera. Check the actual
# depth vertex output, with identity projection, against the visible
# vertices while the sun and the viewing position are independent.
light = ctx.program(vertex_shader=prefix + data['boughVert'], varyings=['gl_Position'])
for name in ['projectionMatrix', 'viewMatrix']:
    light[name].write(np.eye(4, dtype='f4').tobytes())
light['observer'].value = (7., 2.5, 7.)
checked = 0
max_offset = 0.
for species in np.unique(rows[:data['fieldFrom'], 5:9], axis=0):
    if species[0] != 4 or species[1] == 1:
        continue
    selected = np.flatnonzero((rows[:, 5:9] == species).all(axis=1))
    light['species'].value = tuple(species)
    arrays = [(ctx.buffer(rows[selected, a:b].tobytes()), fmt, name)
              for name, a, b, fmt in [('position', 0, 3, '3f'), ('uv', 3, 5, '2f'),
                                      ('instanceMatrix', 9, 25, '16f')]]
    arrays.append((ctx.buffer(directions[selected].tobytes()), '3f', 'normal'))
    caster = ctx.vertex_array(light, arrays)
    projected = ctx.buffer(reserve=len(selected)*16)
    for frame in range(0, 721, 15):
        light['time'].value = frame / 60
        caster.transform(projected, mode=gl.POINTS, vertices=len(selected))
        clip = np.frombuffer(projected.read(), 'f4').reshape((-1, 4))
        assert np.isfinite(clip).all() and (clip[:, 3] == 1).all()
        err = np.linalg.norm(clip[:, :3] - positions[frame, selected], axis=1)
        max_offset = max(max_offset, float(err.max()))
        checked += len(selected)
    caster.release()
    projected.release()
    for buf, _, _ in arrays:
        buf.release()
assert ctx.error == 'GL_NO_ERROR' and checked > 10000 and max_offset < 2e-5, (checked, max_offset)
print('Moving depth samples', checked, 'largest world offset', max_offset)

# Compare against the unbent world positions, including the first frame.
m = rows[:, 9:].reshape((-1, 4, 4))
still = np.einsum('ni,nij->nj', rows[:, :3], m[:, :3, :3]) + m[:, 3, :3]
motion = positions - still
def length(v):
    return np.linalg.norm(v, axis=-1)

# Unlike a static grove, crops of the same species in one draw use
# different per-instance parameters. Run the dedicated depth shader on
# the exact dynamic buffer for every frame of this twelve-second sample.
field = ctx.program(vertex_shader=prefix + data['fieldVert'].replace('attribute', 'in'),
                    varyings=['gl_Position'])
for name in ['projectionMatrix', 'viewMatrix']:
    field[name].write(np.eye(4, dtype='f4').tobytes())
field['observer'].value = (7., 2.5, 7.)
planted = rows[data['fieldFrom']:]
assert len(planted) == 216
inputs = [(ctx.buffer(planted[:, a:b].tobytes()), fmt, name)
          for name, a, b, fmt in [('position', 0, 3, '3f'), ('uv', 3, 5, '2f'),
                                   ('fx', 5, 9, '4f'), ('instanceMatrix', 9, 25, '16f')]]
inputs.append((ctx.buffer(directions[data['fieldFrom']:].tobytes()), '3f', 'normal'))
field_vao = ctx.vertex_array(field, inputs)
shadow = ctx.buffer(reserve=len(planted)*16)
offset = 0.
for frame in range(len(positions)):
    field['time'].value = frame/60
    field_vao.transform(shadow, mode=gl.POINTS, vertices=len(planted))
    clip = np.frombuffer(shadow.read(), 'f4').reshape((-1, 4))
    assert np.isfinite(clip).all() and (clip[:, 3] == 1).all()
    error = length(clip[:, :3] - positions[frame, data['fieldFrom']:])
    offset = max(offset, float(error.max()))
assert len(data['rooted']) == len(data['moving']) == 96 and len(data['canes']) == 24
anchored = positions[:, data['rooted'] + data['canes']]
fixed_error = length(anchored - anchored[0]).max()
travel = length(motion[:, data['moving']]).max(axis=0)
assert ctx.error == 'GL_NO_ERROR' and offset < 2e-5
assert fixed_error < 2e-5 and travel.min() > .0005, (fixed_error, travel.min())
print('PASS crop depth', len(positions)*len(planted), 'largest offset', offset,
      'root and stake drift', float(fixed_error), 'tip extrema', float(travel.min()), float(travel.max()))

# Sweep the camera through the whole transition, keeping time fixed.
# Wind affects only XZ. The vertical travel of each lobe must exactly
# match the radial contraction in the local frame, accounting for tilt.
lobes = np.flatnonzero(np.any(directions, axis=1))
assert len(lobes) == 110
offsets = np.einsum('ni,nij->nj', directions[lobes], m[lobes, :3, :3])
inset = offsets[:, 1] * rows[lobes, 3]
assert inset.min() > .001
worst = 0.
for dz in range(29):
    eye = (7., 2.5, 7. + dz)
    program['cameraPosition'].value = eye
    vao.transform(out, mode=gl.POINTS, vertices=len(rows))
    y = np.frombuffer(out.read(), 'f4').reshape((-1, 3))[lobes, 1]
    distance = length(m[lobes, 3, :3] - eye)
    f = np.clip((distance - 4) / 19, 0, 1)
    expected = still[lobes, 1] - inset * (1 - f*f*(3 - 2*f))
    worst = max(worst, float(np.max(np.abs(y - expected))))
assert ctx.error == 'GL_NO_ERROR' and worst < 2e-5, worst
print('Crown transitions', len(lobes)*29, 'largest height error', worst)

a, b = np.asarray(data['links']).T
gap = length(positions[:, a] - positions[:, b]).max()
drift = length(motion[:, data['fixed']]).max()
step = length(np.diff(positions, axis=0)).max()
assert gap < 2e-5 and drift < 2e-5, (gap, drift)
assert 0.0001 < step < .012, step
assert len(a) == 220 and len(data['fixed']) == 41
for left, right in data['neighbours']:
    for branch in [left, right]:
        near, far = np.split(np.asarray(branch), 2)
        assert length(positions[:, near] - positions[:, far]).max() < 2e-5
    assert length(motion[:, left] - motion[:, right]).max() > .004
assert length(motion[:, data['fronds']]).max(axis=0).min() > .005
ground = length(motion[:, data['feet']]).max()
tips = length(motion[:, data['tops']]).max(axis=0).min()
assert ground < 2e-5 and tips > .0005, (ground, tips)
print('Ground anchors', len(data['feet']), 'drift', float(ground), 'smallest tip travel', float(tips))
print('PASS wind over', len(positions), 'frames, joints', len(a), 'anchors', len(data['fixed']),
      'gap', float(gap), 'drift', float(drift), 'largest step', float(step))
