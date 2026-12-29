"""Blender offline. Original tailored jacket in the 78 window.
Run with --background --factory-startup --python-exit-code 1 --python ... -- outdir.
The neutral hanger is not a person. Local game axes X right, Y up, Z toward glass.
"""
import base64
from bisect import bisect_right
from collections import Counter
from math import cos, sin, tau, pi, sqrt, copysign
from pathlib import Path
import struct
import sys

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

out = Path(sys.argv[sys.argv.index("--") + 1])
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
positions = []
faces = []
roles = []
cloth, lapel, welt, shirt, tie, button, binding = range(7)
samples = [
    ("Wool", (.10, .19, .23)), ("Lapel", (.15, .24, .28)),
    ("Flap", (.14, .22, .235)), ("Poplin", (.84, .83, .735)),
    ("Silk tie", (.49, .11, .07)), ("Buttons", (.53, .35, .17)),
    ("Seam", (.035, .056, .059)),
]


def point(x, y, z):
    # Millimetres in the design, metres in Blender, with Z up.
    positions.append((x * .001, -z * .001, y * .001))
    return len(positions)-1


def add(role, *v):
    faces.append(v)
    roles.append(role)


def rounded(a, power):
    return copysign(abs(a)**power, a)


def volume(rows, sides, role, power=.78, folds=0):
    rings = []
    for j, (y, x, z, w, d) in enumerate(rows):
        ring = []
        for i in range(sides):
            a = tau*i/sides
            grain = folds*sin(a*5.0 + j*.29)*(1-j/(len(rows)-1))
            ring.append(point(x + w*rounded(sin(a), power), y,
                              z+d*rounded(cos(a), power)+grain))
        rings.append(ring)
        if j:
            old = rings[j-1]
            for i in range(sides):
                add(role, old[i-1], old[i], ring[i], ring[i-1])
    add(role, *reversed(rings[0]))
    add(role, *rings[-1])


# Fitted block from hem to collar. Lock the pattern height and shoulder
# slope in real dimensions so the lapels, darts and sleeves share one cut.
tailoring = [
    (0, 0, 0, 209, 86), (24, 0, 0, 217, 89), (112, 0, 1, 218, 90),
    (201, 0, 1, 210, 89), (313, 0, 0, 191, 83), (399, 0, 0, 190, 85),
    (489, 0, 1, 206, 96), (567, 0, 0, 224, 109), (645, 0, -3, 234, 107),
    (682, 0, -6, 225, 99), (720, 0, -14, 171, 87), (749, 0, -17, 94, 69),
    (762, 0, -18, 68, 52),
]
volume(tailoring, 24, cloth, .74, 3.8)


def front(x, y):
    j = max(0, min(len(tailoring)-2, bisect_right([r[0] for r in tailoring], y)-1))
    row, end = tailoring[j], tailoring[j+1]
    t = (y-row[0])/(end[0]-row[0])
    z, w, d = [a+t*(b-a) for a,b in zip(row[2:],end[2:])]
    return z+d*max(0.,1-(abs(x)/w)**(2/.74))**(.74/2)


def strip(role, rows, side=1):
    # Left and right seam points of an actual folded piece.
    old = None
    for y, l, r, depth in rows:
        # A single chord across the chest cuts into the cloth. Sample
        # the curved front on the way across each pattern piece.
        steps = 4 if role in [shirt,lapel,welt] else 1
        edge = []
        for i in range(steps+1):
            x = l + (r-l)*i/steps
            curl = sin(i*pi/steps)*(3.9 if role == lapel else 1.4)
            edge.append(point(x*side, y, front(x, y)+depth+curl))
        if old:
            for i in range(steps):
                seq = [old[i],old[i+1],edge[i+1],edge[i]]
                add(role, *(seq if side>0 else seq[::-1]))
        old = edge


strip(shirt, [(389,-4,4,8),(505,-25,25,9),(611,-47,47,11),
              (647,-56,56,12),(698,-64,64,12),(721,-64,64,13),
              (743,-62,62,15),(759,-55,55,15)])
strip(tie, [(411,-5,5,17),(505,-19,19,21),(606,-16,16,22),
            (638,-13,13,23),(673,-11,11,24),(694,-18,18,28),(710,-14,14,24)])
strip(binding, [(14,-14,-8,8),(262,-9,-4,8),(393,-6,-1,8)])
for side in [-1,1]:
    volume([(y,x*side,z,w,d) for y,x,z,w,d in [
        (37,272,52,46,49),(58,271,51,48,52),(145,268,32,51,56),
        (242,262,17,54,61),(314,261,2,56,57),(332,256,0,58,63),
        (354,260,5,59,64),(388,253,3,58,69),(522,241,0,61,73),
        (625,222,-2,57,75),(663,210,-4,57,74),(698,196,-8,34,46),
        (705,189,-8,23,34)]], 14, cloth, .86, 3)
    strip(shirt, [(630,39,42,18),(689,11,63,21),(724,10,70,26),
                  (746,49,64,19),(761,53,60,16)],side)
    strip(lapel, [(360,0,8,14),(417,8,43,15),(478,17,79,19),
                  (555,31,120,23),(619,45,151,24),(637,52,107,24),
                  (645,53,114,23),(655,55,137,22),(698,62,117,20),
                  (718,67,108,19),(748,65,76,14)],side)
    strip(welt, [(134,71,177,6),(145,61,188,10),(193,57,188,16),
                 (198,56,190,12)],side)
    strip(binding, [(197,55,190,21),(201,55,190,20)],side)
    strip(binding, [(212,103,106,6),(329,94,96,6),(477,103,105,7)],side)
strip(welt,[(492,107,188,9),(508,107,188,10)])
strip(shirt, [(509,122,166,10),(526,136,149,11)])
for y in [245,353]:
    volume([(y-10,1,front(0,y)+12,6,4),(y,1,front(0,y)+12,11,5),
            (y+10,1,front(0,y)+12,6,4)],10,button,1)

mesh = bpy.data.meshes.new("Tailored coat")
mesh.from_pydata(positions, [], faces)
mesh.update()
assert not mesh.validate()
obj = bpy.data.objects.new("Tailored coat", mesh)
bpy.context.collection.objects.link(obj)
for name, rgb in samples:
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb,1.)
    mat.use_backface_culling = False
    mat.roughness = .33 if name=="Buttons" else .67
    mesh.materials.append(mat)
for i,poly in enumerate(mesh.polygons):
    poly.material_index = roles[i]

# Triangulate before baking, so both graphics paths see the same folds.
bm = bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='FIXED',ngon_method='EAR_CLIP')
bm.to_mesh(mesh)
bm.free()
mesh.update()
assert not mesh.validate()
for face in mesh.polygons:
    face.use_smooth = True
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(out/"jacket.glb"),export_format='GLB',export_yup=True)

# Bake a soft key, fill and short-range contact occlusion from the final
# triangles. Use identical shading inputs in WebGL and the WASM fallback.
tree = BVHTree.FromPolygons(positions,[list(f.vertices) for f in mesh.polygons],all_triangles=True)
key = Vector((-.4,-.46,.8)).normalized()
fill = Vector((.68,-.54,.39)).normalized()
raw = bytearray()
for vertex in mesh.vertices:
    x,y,z = vertex.co
    raw += struct.pack('<hhh',round(2000*x),round(2000*z),round(-2000*y))
neighbours = [[] for v in mesh.vertices]
for f in mesh.polygons:
    for i in f.vertices:
        neighbours[i].append(f)


def bake_corner(poly, index):
    n = Vector()
    # Smooth the broad cloth and leave folds over 55 degrees crisp.
    for f in neighbours[index]:
        if f.normal.dot(poly.normal) > .574:
            n += f.normal
    n.normalize()
    aside = n.orthogonal().normalized()
    up = n.cross(aside)
    ao = 0.
    source = mesh.vertices[index].co.lerp(poly.center, .106) + poly.normal*.0006
    for j in range(36):
        height = sqrt((j+.5)/36)
        angle = j*2.399963229728653
        ray = n*height + (aside*cos(angle)+up*sin(angle))*sqrt(1-height**2)
        hit = tree.ray_cast(source,ray,.105)
        if hit[0] is not None:
            ao += (1-hit[3]/.105)/36
    intensity = (.49+.48*max(0,key.dot(n))+.19*max(0,fill.dot(n)))*(1-.62*ao)
    return min(255,round(224*intensity))


for poly in mesh.polygons:
    assert len(poly.vertices)==3 and poly.area>1e-10
    light = [bake_corner(poly,i) for i in poly.vertices]
    raw += struct.pack('<HHHBBBB',*poly.vertices,poly.material_index,*light)

source = '// Blender, qa/visual/jacket.py. XYZ at 0.5 mm per step. X right, Y up, Z facing glass.\n'
source += f'export const vertexCount={len(mesh.vertices)}\nexport const jacket=\n'
data = base64.b64encode(raw).decode('ascii')
source += '+\n'.join(" '"+data[i:i+120]+"'" for i in range(0,len(data),120))+'\n'
(out/"sg-jacket.js").write_bytes(source.encode('utf8'))
print('Baked',len(mesh.vertices),len(mesh.polygons),len(raw),Counter(p.material_index for p in mesh.polygons))
