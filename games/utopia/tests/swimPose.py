"""Read the actual GPU swim vertex stage with Mesa transform feedback.

Run python3 tests/swimPose.py from the Utopia workspace. Uses the same
ModernGL, NumPy and EGL setup as the offscreen rendering check. The
geometry exchange is a pipe, never a second shipped mesh or shader.
"""
import json
from pathlib import Path
import subprocess

import moderngl
import numpy as np

source = """
import { Kit, shapes } from './src/kit.ts'
import { reefLife } from './src/oceanArt.ts'
import { reefVert } from './src/shaders.ts'
const k=new Kit(null,true)
reefLife(k,0)
const poses=[...k.buckets.values()].filter(b=>b.fx[0]!==22)
const meshes=poses.map(b=>{
  const g=shapes[b.kind]
  const {position:p,normal:n}=g.attributes
  return {position:Array.from(p.array),normal:Array.from(n.array),
    index:Array.from(g.index.array),kind:b.kind,style:b.fx[0],part:b.fx[1],states:[]}
})
const times=Array.from({length:128},(_,i)=>i/30)
// Keep the continuous stroke measurement. Then revisit actual close
// passes including the tail of the school on a later orbit.
for(const t of [475.36667,595.375,595.63333,1103+1/3,1103.458,16931.79167,19953.25,25608])
  for(let j=-4;j<=4;j++)times.push(t+j/24)
for(const t of times){
  k.reset()
  reefLife(k,t)
  for(let j=0;j<poses.length;j++){
    const b=poses[j]
    if(!b.mat.length)throw Error(b.kind)
    const states=[]
    for(let q=0;q<b.mat.length;q+=16)
      states.push([...b.mat.slice(q,q+16),...b.fx.slice(q/4,q/4+4)])
    meshes[j].states.push(states)
  }
}
console.log(JSON.stringify({vertex:reefVert,meshes,times}))
"""

data = json.loads(subprocess.check_output(
    ['node', '--experimental-transform-types', '--input-type=module', '-e', source],
    cwd=Path(__file__).resolve().parents[1]))
context = moderngl.create_standalone_context(backend="egl")
target = context.simple_framebuffer((2, 2))
target.use()
prefix = """#version 330
in vec3 position, normal;
in vec2 uv;
in mat4 instanceMatrix;
uniform mat4 projectionMatrix, viewMatrix;
"""
vertex = data['vertex'].replace('attribute', 'in').replace('varying', 'out')
program = context.program(vertex_shader=prefix + vertex, varyings=['P', 'N'])
for uniform in ['projectionMatrix','viewMatrix']:
    if uniform in program:
        program[uniform].write(np.eye(4, dtype='f4').tobytes())

low, high, error = 0., -20., 0.
count = 0
stroke = {}
sharp = {}
skins, joints, bounds = {}, {}, {}
continuous = 128
assert len(data['times']) == 200
for mesh in data['meshes']:
    points = np.array(mesh['position'], dtype='f4').reshape(-1, 3)
    normals = np.array(mesh['normal'], dtype='f4').reshape(-1, 3)
    data_in = context.buffer(np.hstack((points, normals)).tobytes())
    states = np.array(mesh['states'], dtype='f4')
    ticks, instances = states.shape[:2]
    animation = context.buffer(states.tobytes())
    vao = context.vertex_array(program, [
        (data_in, '3f 3f', 'position', 'normal'),
        (animation, '16f 4f /i', 'instanceMatrix', 'fx'),
    ])
    dest = context.buffer(reserve=points.shape[0] * ticks * instances * 24)
    vao.transform(dest, mode=moderngl.POINTS, vertices=points.shape[0], instances=ticks * instances)
    feedback = np.frombuffer(dest.read(), dtype='f4').reshape(ticks, instances, -1, 6)
    assert np.isfinite(feedback).all()
    assert context.error == 'GL_NO_ERROR'
    count += int(np.prod(feedback.shape[:3]))
    positions = feedback[..., :3]
    lengths = np.linalg.norm(feedback[..., 3:], axis=-1)
    error = max(error, float(abs(lengths - 1).max()))
    low = min(low, float(positions[..., 1].min()))
    high = max(high, float(positions[..., 1].max()))
    # Track a fin tip in local space. This separates propulsion from
    # progression on the observation path, banking and school offsets.
    ident = mesh['style'], mesh['part']
    # Save the actual deformed skin, plus a single embedded vertex at
    # each moving root. A caudal fin and its body are separate meshes.
    # The turtles' shoulders and hips are embedded in the lower shell.
    style, part = ident
    key = (style, instances)
    if (style == 25 and instances == 6) or style == 29:
        low_corner = positions.min(axis=2)
        high_corner = positions.max(axis=2)
        if style in bounds:
            a, b = bounds[style]
            low_corner = np.minimum(a, low_corner)
            high_corner = np.maximum(b, high_corner)
        bounds[style] = low_corner, high_corner
    if part == (1 if style == 28 else 0):
        skins[key] = positions.copy(), np.asarray(mesh['index']).reshape(-1, 3).T
    if (style < 28 and part in (1, 3)) or (style == 28 and part in (12, 13)):
        # A closed section ends in its start and end caps. The paired
        # fins have the same topology and are consecutive in the mesh.
        roots = [-2] if part == 1 else [len(points) // 2 - 2, -2]
        for i in roots:
            joints.setdefault(key, []).append(positions[:, :, i, :].copy())
    if style == 29 and part == 16:
        # The whip, dorsal and pelvic fins share one bucket.
        root = np.flatnonzero(np.linalg.norm(points - [-.482, -.011, 0], axis=1) < 1e-6)
        assert len(root) == 1
        joints.setdefault(key, []).append(positions[:, :, root[0], :].copy())
    if instances == 1 and ident in [(25, 1), (26, 1), (27, 1), (28, 12), (29, 0)]:
        fish = ident[0] < 28
        i = points[:, 0].argmin() if fish else points[:, 2].argmax()
        mat = states[:, 0, :16].reshape(-1, 4, 4)
        delta = positions[:, 0, i, :] - mat[:, 3, :3]
        local = np.einsum('ijk,ik->ij', mat[:, :3, :3], delta)
        tip = local[:continuous, 2 if fish else 1]
        stroke[ident[0]] = float(np.ptp(tip))
        sharp[ident[0]] = float(np.abs(np.diff(tip, n=2)).max())
    for obj in (dest, animation, data_in, vao):
        obj.release()
assert low > -4.815 and high < -.87, (low, high)
assert error < .00005, error
assert len(stroke) == 5 and min(stroke.values()) > .14, stroke
assert max(sharp.values()) < .019, sharp
print('PASS continuous swimming and close passes, surface and colony clearance, unit normals',
      dict(vertices=count, low=low, high=high, normalError=error))
print('PASS tail and flipper strokes in local coordinates', stroke, sharp)


def embedded(skin, faces, point):
    # Odd ray parity in world space. Shear along an oblique ray so
    # we can test for the projected origin without inverting matrices.
    a, b, c = faces
    delta = skin.astype('f8') - point[..., None, :]
    x, y, z = np.moveaxis(delta, -1, 0)
    x -= .371 * z
    y += .477 * z
    ab = x[..., a] * y[..., b] - y[..., a] * x[..., b]
    bc = x[..., b] * y[..., c] - y[..., b] * x[..., c]
    ca = x[..., c] * y[..., a] - y[..., c] * x[..., a]
    intersects = ((ab > 0) & (bc > 0) & (ca > 0)) | ((ab < 0) & (bc < 0) & (ca < 0))
    depth = ab * z[..., c] + bc * z[..., a] + ca * z[..., b]
    forward = (depth > 0) == (ab > 0)
    return np.count_nonzero(intersects & forward, axis=-1) % 2 == 1


checks = 0
assert joints.keys() == skins.keys()
for key, roots in joints.items():
    body, triangles = skins[key]
    for n, root in enumerate(roots):
        for start in range(0, len(body), 8):
            block = slice(start, start + 8)
            inside = embedded(body[block], triangles, root[block])
            assert inside.all(), (key, n, start, np.argwhere(~inside))
            checks += inside.size
assert checks == len(data['times']) * (21 * 3 + 4 + 1), checks
print('PASS moving pectoral and caudal fins, turtle shoulders and hips, ray tail', checks)

# Combine all fins, eyes and body components after the shader bends
# them. Whenever the horizontal extents overlap, the whole follower
# must be below even the lowest part of the wing or whip.
fish_lo, fish_hi = bounds[25]
ray_lo, ray_hi = bounds[29]
across = ((fish_hi >= ray_lo) & (fish_lo <= ray_hi))[..., (0, 2)].all(axis=-1)
clearance = (ray_lo[..., 1] - fish_hi[..., 1])[across]
assert len(clearance) >= 24, len(clearance)
assert clearance.min() > .05, clearance.min()
print('PASS school under the ray', len(clearance), 'minimum separation', float(clearance.min()))
