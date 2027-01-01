"""Read back the game's actual underwater particles and colour attenuation.

A scan advances through the same plane by equal steps before, during and
after the crossing. A separate sample looks exactly along two or three
equally dominant axes. Neither test depends on a moving fish or a screenshot.
"""
from itertools import product
import json
from pathlib import Path
import subprocess

import moderngl as gl
import numpy as np

source = """
import { common, reefFrag, reefSkyFrag, skyFrag } from './src/shaders.ts'
import { lagoonLight, lagoonSky } from './src/reefLight.ts'
import assert from 'node:assert/strict'
assert(reefFrag.includes(lagoonLight))
assert(reefSkyFrag.includes(lagoonLight))
assert(!skyFrag.includes(lagoonLight))
assert(reefSkyFrag.includes(lagoonSky))
console.log(JSON.stringify(common+lagoonLight+lagoonSky))
"""
shader = json.loads(subprocess.check_output(
    ['node', '--experimental-transform-types', '--input-type=module', '-e', source],
    cwd=Path(__file__).resolve().parents[1]))
ctx = gl.create_standalone_context(backend='egl')
vertex = """#version 330
out vec2 xy;
void main(){
  xy=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  gl_Position=vec4(xy,0.,1.);
}
"""
fragment = """#version 330
#define texture2D texture
uniform vec3 cameraPosition;
in vec2 xy;
""" + shader

size = (432, 288)
film = ctx.simple_framebuffer(size, components=1, dtype='f4')
film.use()
dots = ctx.program(vertex_shader=vertex, fragment_shader=fragment + """
uniform vec3 axis,right,up;
uniform float travel;
uniform bool orthographic;
out float value;
void main(){
  vec3 offset=right*xy.x+up*xy.y;
  vec3 start=orthographic?cameraPosition+1.17*offset:cameraPosition;
  vec3 ray=orthographic?axis:normalize(axis+.75*offset);
  value=flake(start,ray,travel);
}""")
quad = ctx.vertex_array(dots, [])


def orient(direction):
    axis = direction / np.linalg.norm(direction)
    a = (0, 1, 0) if abs(axis[1]) < .9 else (1, 0, 0)
    right = np.cross(a, axis)
    right /= np.linalg.norm(right)
    dots['axis'].value = tuple(axis)
    dots['right'].value = tuple(right)
    dots['up'].value = tuple(np.cross(axis, right))


def sample(pos):
    dots['cameraPosition'].value = tuple(pos)
    quad.render(vertices=3)
    a = np.frombuffer(film.read(components=1, dtype='f4'), 'f4')
    assert np.isfinite(a).all() and a.min() >= 0
    return a


def delta(a, b):
    total = (a + b).sum()
    assert total > 1
    return float(np.abs(a - b).sum() / total)


# The viewing ray changes continuously at grid planes 0.8 units apart.
# In either direction the change across a plane must be comparable to
# adjacent steps. Do not allow a uniform, empty field to pass.
dots['travel'].value = 12
dots['orthographic'].value = False
origin = np.array([80., -3.2, 240.])
changes = []
for time in (1.6, 7.31):
    dots['time'].value = time
    for axis in np.eye(3):
        for sign in (1, -1):
            orient(axis * sign)
            frames = [sample(origin + axis * s / 8192) for s in (-3, -1, 1, 3)]
            left, middle, right = [delta(a, b) for a, b in zip(frames, frames[1:])]
            changes.append((middle, middle / max(.001, (left + right) / 2)))

# Traverse a small patch of the bay with parallel rays. A single
# dominant-axis selector can cut completely empty stripes at 45 degrees.
dots['orthographic'].value = True
mass = {1: [], 2: [], 3: []}
for direction in product((-1, 0, 1), repeat=3):
    n = sum(abs(i) for i in direction)
    if n:
        orient(np.array(direction))
        mass[n].append(float(sample(origin).mean()))
dots['travel'].value = .08
assert not sample(origin).any()
ratios = [np.mean(mass[i]) / np.mean(mass[1]) for i in (2, 3)]
jump, relative = np.max(changes, axis=0)
print('Plane crossings, peak difference and ratio, diagonal light ratios',
      len(changes), float(jump), float(relative), *map(float, ratios))
assert jump < .1 and relative < 1.8
assert all(min(values) > 0 for values in mass.values())
assert all(.2 < f < 3 for f in ratios)
print('PASS underwater particle continuity on six axes and twenty diagonals')

# Subtracting two irradiances seen along the same ray cancels the scattered
# light, leaving the actual RGB transmission of the water column.
chip = ctx.simple_framebuffer((56, 1), components=3, dtype='f4')
chip.use()
column = ctx.program(vertex_shader=vertex, fragment_shader=fragment + """
out vec3 throughput;
void main(){
  float d=gl_FragCoord.x-.5;
  vec3 v=normalize(vec3(.316,.129,.61));
  throughput=waterPath(vec3(1.),v,d)-waterPath(vec3(0.),v,d);
}""")
scan = ctx.vertex_array(column, [])
for name, value in [('time', 2.958), ('cameraPosition', (79.324, -3.849, 236.341)),
                    ('sun', (0., 1., 0.)), ('day', 1.), ('dusk', 0.)]:
    if name in column:
        column[name].value = value
samples = []
for rain in (0., 1.):
    column['rain'].value = rain
    scan.render(vertices=3)
    rgb = np.frombuffer(chip.read(components=3, dtype='f4'), 'f4').reshape(-1, 3)
    assert np.isfinite(rgb).all() and np.allclose(rgb[0], 1)
    assert (np.diff(rgb, axis=0) < 0).all() and (np.diff(rgb[1:], axis=1) > 0).all()
    assert rgb[1, 0] > .9 and rgb[-1, 2] < .05
    samples.append(rgb)
assert (samples[1][1:] < samples[0][1:]).all()
assert ctx.error == 'GL_NO_ERROR'
print('PASS 112 underwater transmission samples, clear and rainy at 10 units',
      *(s[10].tolist() for s in samples))


# Sweep the actual sky from the zenith to the horizon. Change only the
# radiance above the surface. Far enough outside the refractive window the
# sky should have zero influence, even if the crest tilts towards the ray.
width, height = 384, 96
dome = ctx.simple_framebuffer((width, height), components=2, dtype='f4')
dome.use()
sky = ctx.program(vertex_shader=vertex, fragment_shader=fragment + """
out vec2 probe;
void main(){
  float a=(xy.x+1.)*.785398163;
  vec3 v=vec3(sin(a)*cos(xy.y*3.14159265),cos(a),sin(a)*sin(xy.y*3.14159265));
  float depth=-.87-cameraPosition.y;
  vec2 hit=cameraPosition.xz+v.xz*(depth/max(.048,v.y));
  vec2 slope=waveTilt(hit);
  float mu=dot(v,normalize(vec3(-slope.x,1.,-slope.y)));
  probe=vec2(lowerSky(v).g,mu);
}""")
disk = ctx.vertex_array(sky, [])
grain = ctx.texture((1, 1), 1, bytes([127]))
grain.use()
sky['sun'].value = (0., 1., 0.)
sky['day'].value = 1.
sky['time'].value = 2.958
rays = 0
for rain in (0., 1.):
    sky['rain'].value = rain
    for depth in (.384, 2.279, 3.72):
        sky['cameraPosition'].value = (92.872, -.87-depth, 241.864)
        fields = []
        for radiance in (0., 1.):
            sky['topSky'].value = sky['haze'].value = (radiance,) * 3
            disk.render(vertices=3)
            fields.append(np.frombuffer(dome.read(components=2, dtype='f4'), 'f4').reshape(-1, 2))
        gain = fields[1][:, 0] - fields[0][:, 0]
        angle = np.arccos(np.clip(fields[0][:, 1], -1., 1.))
        critical = np.arcsin(1 / 1.333)
        # The measured derivative band, wave crests included, is at most
        # 0.067 in squared refracted sine. Stay three degrees clear of it.
        inside = angle < critical - np.radians(3)
        outside = angle > critical + np.radians(3)
        assert min(inside.sum(), outside.sum()) > width * height * .2
        assert np.isfinite(fields).all() and gain.min() > -1.e-6
        assert gain[inside].min() > .12 and gain[outside].max() < 1.e-6
        rays += len(gain)
assert ctx.error == 'GL_NO_ERROR'
print('PASS refractive window across three depths and two skies', rays)

# A moonless canopy should keep the dark shelf distinct from the light
# passing through the waves. Sample the real underside of the surface,
# outside the refraction window, while the camera is just below it.
sky['day'].value = 0.
sky['rain'].value = 1.
sky['cameraPosition'].value = (92.872, -1.254, 241.864)
sky['topSky'].value = (.15, .21, .34)
sky['haze'].value = (.21, .29, .44)
disk.render(vertices=3)
night = np.frombuffer(dome.read(components=2, dtype='f4'), 'f4').reshape(height, width, 2)
edge = night[:, width * 2 // 3:, 0]
assert ctx.error == 'GL_NO_ERROR' and np.isfinite(edge).all()
assert edge.max() < .4 and edge.min() > .01 and edge.std() > .02, edge.std()
print('PASS rainy-night surface, green channel variation', float(edge.std()))
