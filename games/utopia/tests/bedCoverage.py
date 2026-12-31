"""The terrain's rectangular support must not become a visible shelf."""
from pathlib import Path
import json
import subprocess

import moderngl as gl
import numpy as np

game = Path(__file__).resolve().parents[1]
frag, ocean = json.loads(subprocess.check_output([
    "node", "--experimental-transform-types", "--input-type=module", "-e",
    "import {frag,waterFrag} from './src/shaders.ts';console.log(JSON.stringify([frag,waterFrag]))"
], cwd=game))
rock = frag[frag.index(" if(capture<-.5&&sty==19."):frag.index(" gl_FragColor=vec4(mix(mist(c,P)")]
tap = next(line for line in ocean.splitlines() if "coverage*=texelFetch(bedColour" in line)
ctx = gl.create_standalone_context(backend="egl")
vertex = """#version 330
void main(){
 gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);
}"""
# Six rows sample both cuts, the side and corner of the patch, an ordinary
# pile and a normal colour pass. The clear colour stands for a deeper object.
shader = ctx.program(vertex_shader=vertex, fragment_shader="""#version 330
out vec4 colour;
void main(){
 float t=(gl_FragCoord.x-.5)/512.;
 int row=int(gl_FragCoord.y);
 float sty=row==4?8.:17.,capture=row==5?0.:-1.,coverage=1.;
 vec4 V=vec4(sty,row==1?-1.:-2.,24.,49.);
 vec3 P=vec3(0.,mix(V.y,-.87,t),0.),Q=P;
 if(row==2||row==3){
   Q.x=V.z-.31*t;
   if(row==3)Q.z=V.w-.31*t;
   P.y=-.87;
 }
 if(row==6){
   sty=19.;V.y=0.;
   P.y=mix(-1.03,-.916,t);
 }
""" + rock + """
 colour=vec4(1.,0.,0.,coverage);
}""")
bed = ctx.texture((513, 7), 4)
fbo = ctx.framebuffer([bed])
fbo.use()
fbo.clear(0, 0, 1, 1)
ctx.vertex_array(shader, []).render(vertices=3)
rgb = np.frombuffer(bed.read(), dtype=np.uint8).reshape(7, -1, 4)
assert np.all(rgb[:2, 0] == [0, 0, 255, 255])
assert np.all(rgb[:2, 1:, 0] == 255)
assert np.all(rgb[4:6, :, 3] == 255)
assert np.all(rgb[2:4, 0, 3] == 0)
# Sample right up to either side of the first covered texel. Linear
# filtering of the weight would mix in 50% of the object behind it.
shader = ctx.program(vertex_shader=vertex, fragment_shader="""#version 330
uniform sampler2D bedColour;
out float strength;
void main(){
 vec2 uv=(gl_FragCoord.xy+vec2(-.49,0.))/vec2(textureSize(bedColour,0));
 float coverage=1.;
""" + tap + """
 strength=coverage;
}""")
bed.use(0)
water = ctx.texture(bed.size, 1)
target = ctx.framebuffer([water])
target.use()
ctx.vertex_array(shader, []).render(vertices=3)
weights = np.frombuffer(water.read(), dtype=np.uint8).reshape(7, -1)
np.testing.assert_array_equal(weights, rgb[:, :, 3])
fade = weights[:4, 1:].astype(int)
assert fade[:, 0].max() == 0 and fade[:, -1].min() == 255
assert np.diff(fade).min() >= 0 and np.diff(fade).max() <= 1
print("PASS submerged cliffs, datum, edge, corner, pile and main colour pass", weights[:6].size)
assert np.array_equal(rgb[6, 0], [0, 0, 255, 255])
assert np.all(rgb[6, 1:, 0] == 255)
np.testing.assert_allclose(weights[6, 1:], weights[0, 1:], atol=1, rtol=0)
print("PASS vertical sand skirt rejected, sloping foot continuous to storm waterline", weights[6].size)

# Drive the entire shoreline lookup with four independently controlled
# samples. The bathymetric plane is the zero-coverage fallback. Oblique
# displacement is zero here to measure subpixel footprint errors alone.
sample = ocean[ocean.index("vec2 chart("):ocean.index("vec2 sunlightEntry(")]
shader = ctx.program(vertex_shader=vertex, fragment_shader="""#version 330
uniform sampler2D bedColour,bedDepth;
const vec4 field=vec4(0.),bedParams=vec4(1.,.067,13.065,1.);
const float seaY=-.87;
const vec3 P=vec3(0.,seaY,0.);
out vec4 result;
""" + sample + """
void main(){
 vec2 f=(gl_FragCoord.xy-.5)/128.;
 vec2 p=((f+1.5)*.25-.5)*vec2(1.,-1.);
 float coverage;
 vec4 hit=seabed(p,vec2(0.),1.,false,coverage);
 result=coverage*vec4(hit.rg,hit.w-1.,1.);
}""")
shader["bedDepth"].value = 1
colour_tex = ctx.texture((4, 4), 4, dtype="f4")
depth_tex = ctx.texture((4, 4), 1, dtype="f4")
depth_tex.filter = gl.NEAREST, gl.NEAREST
colour_tex.use(0)
depth_tex.use(1)
readout = ctx.texture((129, 129), 4, dtype="f4")
ctx.framebuffer([readout]).use()
vao = ctx.vertex_array(shader, [])
u, v = np.meshgrid(np.arange(129) / 128, np.arange(129) / 128)
footprint = np.stack(((1-u)*(1-v), u*(1-v), (1-u)*v, u*v), axis=2)
# Lift the shore 4 cm above mean water. Use a deeper surface behind
# the front pair, a missing texel, and a partially covered cliff.
tests = [
    ([.12, .16, .136, .153], [1, 1, 1, 1]),
    ([-.02, .01, 13., 13.], [1, 1, 1, 1]),
    ([-.02, .01, 3., 3.01], [1, 1, 1, 1]),
    ([.12, .16, .136, .153], [0., .25, .5, 1.]),
    ([13., 13., 13., 13.], [1, 1, 1, 1]),
]
peak = 0.
for depths, opacity in tests:
    rgb = np.eye(4, dtype="f4")
    rgb[2, 0] = rgb[3, 1] = 1.
    rgb[:, 3] = opacity
    pixels = np.zeros((4, 4, 4), dtype="f4")
    pixels[1:3, 1:3] = rgb.reshape(2, 2, 4)
    colour_tex.write(pixels.tobytes())
    levels = np.ones((4, 4), dtype="f4")
    levels[1:3, 1:3] = np.minimum(1., (np.reshape(depths, (2, 2)) + .067)/13.065)
    depth_tex.write(levels.tobytes())
    vao.render(vertices=3)
    observed = np.frombuffer(readout.read(), dtype="f4").reshape(129, 129, 4)
    depths = np.asarray(depths)
    taps = footprint * opacity * (depths < 12.998)
    front = np.min(np.where(taps > 0, depths, np.inf), axis=2, keepdims=True)
    taps *= depths <= front + .064
    expected = np.concatenate((taps @ rgb[:, :2], (taps @ depths)[:, :, None],
                               taps.sum(2, keepdims=True)), axis=2)
    np.testing.assert_allclose(observed, expected, atol=1.e-5, rtol=0)
    peak = max(peak, float(np.max(np.abs(observed - expected))))
print("PASS sand coverage, waterline crests, empty chart and occlusion", len(tests)*129**2, peak)

# Reproject a wall with its face exactly at x = 0. Changing the shear
# and refracted direction independently models viewing off the optical axis.
wall = frag[frag.index(" if(capture<-.5&&sty==46.&&V.y==1.)"):frag.index(" if(capture<-.5&&sty==19.")]
material = ctx.program(vertex_shader=vertex, fragment_shader="""#version 330
uniform float slope, phase, pitch;
out vec4 pixel;
void main(){
 float depth=((gl_FragCoord.x-32.)*pitch+phase)/slope;
 float capture=-1.,sty=46.,coverage=1.;
 vec3 P=vec3(0.,-.87-depth,0.);
 vec4 V=vec4(sty,1.,0.,4.);
""" + wall + """
 pixel=vec4(1.,0.,0.,coverage);
}""")
rays = ctx.program(vertex_shader=vertex, fragment_shader="""#version 330
uniform sampler2D bedColour,bedDepth;
uniform vec4 field,bedParams;
const float seaY=-.87;
const vec3 P=vec3(0.,seaY,0.);
out vec4 result;
""" + sample + """
void main(){
 vec2 p=vec2((gl_FragCoord.x-.5)/2048.,0.);
 float coverage;
 float target=-field.z+float(int(gl_FragCoord.y)-2)*.1;
 vec4 hit=seabed(p,vec2(-target,0.),0.,true,coverage);
 result=vec4(coverage,hit.w-1.,target,hit.r);
}""")
rays['bedDepth'].value = 1
patch = ctx.texture((64, 64), 4, dtype='f4')
depth = ctx.texture(patch.size, 1, dtype='f4')
depth.filter = gl.NEAREST, gl.NEAREST
results = ctx.texture((1281, 5), 4, dtype='f4')
wall_fbo = ctx.framebuffer([patch])
ray_fbo = ctx.framebuffer([results])
draw_wall = ctx.vertex_array(material, [])
draw_rays = ctx.vertex_array(rays, [])
locations = np.arange(1281) / 2048
max_step = max_error = 0.
count = 0
for resolution in [1024, 2048]:
    pitch = 72 / resolution
    rays['bedParams'].value = (1 / (64*pitch), .067, 13.065, 1.)
    material['pitch'].value = pitch
    for slope in [.46, .72, .91]:
        material['slope'].value = slope
        for phase in [0., pitch*.37]:
            material['phase'].value = phase
            wall_fbo.use()
            draw_wall.render(vertices=3)
            base = ((np.arange(64)+.5-32)*pitch+phase)/slope
            encoded = np.where((base>0)&(base<.49), (base+.067)/13.065, 1.)
            depth.write(np.broadcast_to(encoded, (64,64)).astype('f4').tobytes())
            rays['field'].value = (phase, 0., -slope, 0.)
            patch.use(0)
            depth.use(1)
            ray_fbo.use()
            draw_rays.render(vertices=3)
            recorded = np.frombuffer(results.read(),dtype='f4').reshape(5,-1,4)
            weights,distances,angles,colours = recorded.transpose(2,0,1)
            assert np.isfinite(recorded).all()
            approx = locations / angles
            core = (approx>.11)&(approx<.26)
            valid = core&(weights>.2)
            err = np.abs(approx[valid]-distances[valid])
            assert weights.min() >= 0 and weights.max() <= 1.00001
            assert np.all(valid == core)
            np.testing.assert_allclose(colours[valid], 1., atol=1.e-5)
            assert not np.any(weights[:, locations > .56])
            step = float(np.abs(np.diff(weights, axis=1)).max())
            max_step = max(max_step, step)
            max_error = max(max_error, float(np.max(err)))
            assert err.mean() < .31*pitch and np.max(err) < 1.36*pitch
            assert step < .062, (slope, pitch, phase, step)
            count += weights.size
print("PASS quay at two chart pitches, five directions, three shears and two phases",
      count, max_step, max_error)
