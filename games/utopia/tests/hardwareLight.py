"""Separate the zinc fasteners, painted saddle and bronze torus under one light."""
import json
from pathlib import Path
import subprocess

import moderngl as gl
import numpy as np

game = Path(__file__).resolve().parents[1]
common, pavement = json.loads(subprocess.check_output([
    'node', '--experimental-transform-types', '--input-type=module', '-e',
    "import {common} from './src/shaders.ts';import {pavingShader} from './src/paving.ts';"
    "console.log(JSON.stringify([common,pavingShader]))"
], cwd=game))
shader = pavement[pavement.index('vec3 quayHardware('):pavement.index('vec3 pavingStone(')]
ctx = gl.create_standalone_context(backend='egl')
program = ctx.program(vertex_shader="""#version 330
void main(){
 gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);
}""", fragment_shader="""#version 330
uniform vec3 cameraPosition;
""" + common + shader + """
layout(location=0) out vec3 colour;
layout(location=1) out vec3 reflection;
void main(){
 int row=int(gl_FragCoord.y)/4;
 float t=(gl_FragCoord.x-.5)/512.;
 float o=1.2*(t-.5);
 vec3 n=vec3(0.,0.,1.);
 vec3 p=vec3(82.+o,69.,30.);
 if(row==1)p=vec3(122.+o,69.,43.);
 if(row==2)p=vec3(140.+o,69.,26.);
 if(row==3)p=vec3(143.+o,69.,23.);
 if(row==4)p=vec3(39.+o,0.,30.);
 if(row==5)p=vec3(o,0.,137.);
 bool hoop=row>=6;
 if(hoop){
    float a=t*6.283185307;
    float b=1.570796327*float(row-6);
    vec2 radial=vec2(cos(a),sin(a));
    n=vec3(radial*cos(b),sin(b));
    p=vec3(130.*radial,0.)+19.*n;
 }
 vec3 q=p/(hoop?vec3(298.):vec3(336.,336.,137.));
 vec3 a=vec3(105.,117.,120.)/255.;
 reflection=quayHardware(a,q,n,n,normalize(cameraPosition),hoop);
 colour=a;
}""")
w, h = 513, 40
out = ctx.framebuffer([ctx.texture((w, h), 3, dtype='f4') for _ in range(2)])
out.use()
vao = ctx.vertex_array(program, [])
# A fixed grain field isolates the contact masks and polished surfaces.
ctx.texture((1, 1), 1, bytes([128])).use(0)
program['grain'].value = 0
program['sun'].value = (.6, .8, 0.)
program['topSky'].value = (.235, .628, .834)
program['haze'].value = (.839, .913, .966)
program['dusk'].value = 0.
samples = 0
for light in (0., .5, 1.):
    program['day'].value = light
    for wet in (0., 1.):
        program['rain'].value = program['wet'].value = wet
        colours, glints = [], []
        for look in ((0., 0., 1.), (.3, .8, .4), (-.5, .24, .8)):
            program['cameraPosition'].value = look
            vao.render(vertices=3)
            def field(i):
                raw = out.read(components=3, attachment=i, dtype='f4')
                data = np.frombuffer(raw, dtype='f4').reshape(h, w, 3)[1::4]
                assert np.isfinite(data).all() and data.min() >= 0
                return data
            a, s = field(0), field(1)
            samples += w*len(a)
            # The head sits proud of its washer, which shades the recess.
            plate, head, washer, recess, root, crown = a[:6].mean(axis=(1, 2))
            assert head > 1.22*washer and washer > plate > 2*recess
            assert root < .58*plate and crown > 1.7*root
            # Inner ring at the lower rope contact, outer face, upper bearing seat.
            assert a[8,384,0] > a[6,384,0]*1.13
            assert a[7,128].mean() < .78*a[7,384].mean()
            np.testing.assert_allclose(a[6:,0], a[6:,-1], atol=.0001, rtol=0)
            colours.append(a)
            glints.append(s)
        for field in colours[1:]:
            np.testing.assert_allclose(field, colours[0], atol=.0001, rtol=0)
        # Moving the eye changes the reflected light independently of weathering.
        if light:
            assert np.mean(np.abs(glints[0][6:]-glints[1][6:])) > .018
print('PASS zinc head, recessed seat, casting foot, polished bronze, seam and view response', samples)
