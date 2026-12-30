"""Refract into a villa pool, then check sunlight against the submerged tile hit."""
import json
from math import cos, sin, pi
from pathlib import Path
import subprocess

import moderngl as gl
import numpy as np

game = Path(__file__).resolve().parents[1]
src = json.loads(subprocess.check_output([
    'node', '--experimental-transform-types', '--input-type=module', '-e',
    """import {frag} from './src/shaders.ts'
    console.log(JSON.stringify(frag))"""
], cwd=game))


def block(a, b):
    start = src.index(a)
    return src[start:src.index(b, start + len(a))]


# Keep the actual view ray, tile hit and solar equations. Observe their
# intermediate values without changing the shading returned by swimWater.
pool = block('vec3 poolWaves(', '// Circular fountain.')
assert pool.count('return sky*mirror') == 1
pool = pool.replace('return sky*mirror', '''
  target=vec4(hit,depth,rays);
  normal=vec4(n,mirror);
  return sky*mirror''')
assert 'swimWater(a,n,eye,Q.xz,V.yz,poolLight)' in src
assert src.index('contact=visibility.y;') < src.index('a+=poolLight*sh;')
frag = """#version 330
layout(location=0) out vec4 target;
layout(location=1) out vec4 normal;
layout(location=2) out vec4 focus;
uniform vec3 sun,eye,haze,topSky;
uniform float sh,time,rain,day;
const float dusk=0.;
uniform vec2 turn,size;
""" + block('float limeFleck(', 'vec3 plaster(') + block('vec3 skyColor(', '\n}') + '\n}\n' + pool + """
void main(){
  vec3 a=vec3(1.),n=vec3(0.,1.,0.),poolLight=vec3(0.);
  vec3 spec=swimWater(a,n,eye,gl_FragCoord.xy/size-.5,turn,poolLight);
  vec3 base=a;
""" + block('a+=poolLight*sh;', ' // The departure hall') + """
  focus=vec4(a-base,length(spec));
}
"""
ctx = gl.create_standalone_context(backend='egl')
program = ctx.program(vertex_shader="""#version 330
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}
""", fragment_shader=frag)
size = (288, 128)
target = ctx.framebuffer([ctx.texture(size, 4, dtype='f4') for _ in range(3)])
target.use()
vao = ctx.vertex_array(program, [])
program['size'].value = size
program['topSky'].value = (.16, .47, .79)
program['haze'].value = (.65, .8, .85)
span = np.array([1.716, .766])
y, x = np.mgrid[:size[1], :size[0]]
pos = ((np.stack((x, y), axis=-1) + .5) * 2 / size - 1) * span
eta = .752


def local(v, yaw):
    return v[..., [0, 2]] @ np.array([[cos(yaw), sin(yaw)], [-sin(yaw), cos(yaw)]])


def enter(direction, normal):
    # Snell's law with both input vectors pointing away from the surface.
    proj = np.sum(direction * normal, axis=-1, keepdims=True)
    tangent = direction - proj * normal
    c = np.sqrt(1 - eta ** 2 * np.sum(tangent ** 2, axis=-1, keepdims=True))
    return -eta * tangent - c * normal


def render(yaw, eye, sun, time, sh=1., rain=0., day=1.):
    for name, value in dict(turn=(cos(yaw), sin(yaw)), eye=eye, sun=sun,
                            time=time, sh=sh, rain=rain, day=day).items():
        program[name].value = value
    vao.render(vertices=3)
    a = [np.frombuffer(target.read(attachment=i, components=4, dtype='f4'), 'f4')
         .reshape(size[1], size[0], 4) for i in range(3)]
    assert np.isfinite(a).all()
    return a


def direction(x, y, z):
    v = np.array([x, y, z], float)
    return tuple(v / np.linalg.norm(v))


def light_at(point):
    # CPU evaluation at the entry point. The historical pattern evaluated
    # these waves on the camera ray at the surface instead.
    k = point @ np.array([[11., -8., 17.], [7., 18., 23.]])
    phase = k + np.array([.94, -1.52, 1.74])*5.36 + .88*np.sin(k[..., [1, 2, 0]]*.43 + 5.36*.52)
    folded = np.sin(phase + 1.16*np.sin(phase[..., [1, 2, 0]]*.74))
    return np.exp(-31.*(folded @ np.array([1., .64, .53]))**2)


legacy = light_at(pos)
old_error = new_error = 0.
old_leaks = 0
coverage = [0, 0, 0]
max_error = 0.
samples = 0
for axis in (0, .68, -1.2):
    for quarter in range(4):
        angle = axis + quarter * pi / 2
        sun = direction(.73, .59, .32)
        for eye in [direction(-.14, 1, .12), direction(.87, .32, -.12), direction(.14, .21, .91)]:
            tile, surface, light = render(angle, eye, sun, 5.36)
            n = surface[..., :3].astype(float)
            assert np.abs(np.linalg.norm(n, axis=-1) - 1).max() < 1.e-6
            ray = enter(eye, n)
            slope = local(ray, angle) / -ray[..., 1:2]
            with np.errstate(divide='ignore'):
                edges = (span - np.sign(slope) * pos) / np.abs(slope)
            depth = np.minimum(edges.min(axis=-1), .52)
            hit = pos + depth[..., None] * slope
            max_error = max(max_error, np.abs(hit-tile[..., :2]).max(), np.abs(depth-tile[..., 2]).max())
            assert (np.abs(hit) <= span + 1.e-6).all()
            assert (depth > 0.).all()
            coverage[0] += int((depth == .52).sum())
            for i in (0, 1):
                coverage[i+1] += int((np.abs(hit[..., i]) > span[i] - 1.e-7).sum())
            sunlight = enter(sun, np.array([0., 1., 0.]))
            entry = hit + depth[..., None] * local(sunlight, angle) / sunlight[1]
            blocked = (np.abs(entry) > span + 1.e-5).any(axis=-1)
            gap = ((span - np.abs(entry)).min(axis=-1)/.039).clip(0., 1.)
            expected = light_at(entry) * gap**2 * (3.-2.*gap)
            old_error += np.abs(legacy-expected).sum()
            new_error += np.abs(tile[..., 3]-expected).sum()
            old_leaks += int((legacy[blocked] > .1).sum())
            assert blocked.any() and not tile[..., 3][blocked].any()
            assert not light[..., :3][blocked].any()
            samples += depth.size
assert min(coverage) > 0 and max_error < .000003
print('PASS sun entry MAE, old/current', old_error/samples, new_error/samples, 'old through wall', old_leaks)
assert old_leaks > 0 and new_error/samples < .00001
print('PASS bottom and both walls', samples, coverage, 'max error', max_error)

eye, sun = direction(.13, .85, .38), direction(.5, 1., -.25)
seq = [render(.68, eye, sun, 5.36 + frame/60)[2][..., :3] for frame in range(31)]
full = seq[0]
assert np.count_nonzero(full.max(axis=-1) > .04) > 500
dark = render(.68, eye, sun, 5.36, sh=0.)[2]
quarter = render(.68, eye, sun, 5.36, sh=.25)[2]
wet = render(.68, eye, sun, 5.36, rain=1.)[2]
night = render(.68, eye, sun, 5.36, day=0.)[2]
assert not dark[..., :3].any() and not night[..., :3].any()
assert np.abs(.25*full-quarter[..., :3]).max() < 1.e-6
assert wet[..., :3].mean() < .15*full.mean()
delta = np.abs(np.diff(seq, axis=0))
assert delta.mean() > .0001 and delta.max() < .2
print('PASS local shadow, rain, night and moving sunlight', full.mean(), wet[..., :3].mean(),
      'temporal mean/peak', delta.mean(), delta.max())
