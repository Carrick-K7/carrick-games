"""Blender 5.2 offline. Four original models for the windows at Yungu.
Units in the design are mm, +X right, +Y up and +Z out to the glass.
Run in background using factory defaults. No external assets or add-ons.
"""
import base64
from math import sin, cos, pi, tau, sqrt, exp, copysign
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
glaze, crust, dough, split, dust, dark, filling = range(7)
palette = [
    ("Golden top", (.82, .277, .043)), ("Fold", (.43, .095, .015)),
    ("Soft centre", (.96, .662, .264)), ("Open score", (.98, .734, .372)),
    ("Floured crust", (.798, .49, .227)), ("Chocolate", (.155, .047, .021)),
    ("Honey", (.824, .391, .08)),
]
materials = []
for name, color in palette:
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.roughness = .42 if name == 'Golden top' else .72
    materials.append(mat)

def curve(q, power):
    return copysign(abs(q)**power, q)

def loaves(kind, t, a):
    # Cross sections are closed even underneath the tray. The upper
    # highlights and the projection of every score are part of the mesh.
    c, s = cos(a), sin(a)
    shoulder = max(.02, 1 - t*t)
    base = .5 + .5*curve(c, .87)
    if kind == 'crescent':
        bend = 35*t*t-17
        p = abs(t)*4.6 + .159*s + .022*c
        ridge = .5 + .5*cos(tau*p)
        mass = (.23+.77*shoulder**1.3) * (1-.16*ridge**4)
        l = (17+17*abs(t))*mass
        y, z = (61*mass)*base**.8, bend+(l+9*mass)*s
        shade = crust if ridge>.79 or c<-.67 else dough if ridge>.53 else glaze
        return (78*t,y,z), shade
    if kind == 'country':
        # A baguette with diagonal, opened scores, not dark paint lines.
        phase = (t-.108*s)*2.32+.5
        e = abs(phase-round(phase))
        cut = (1-min(1,e/.136))**1.35 * max(0,c)**1.15 * min(1,shoulder*3)
        lip = exp(-((e-.154)/.074)**2)*max(0,c)*shoulder
        m = shoulder**.267
        y = (62-11.3*cut+4.92*lip)*m*base**.72
        z = 39*m*curve(s,.811)
        shade = split if cut>.108 else glaze if lip>.3 else crust if c<-.07 else dust
        return (111*t, y, z), shade
    if kind == 'melon':
        # The scored crust is a shallow intersecting lattice on a round bun.
        m = shoulder**.48
        z = 49*m*s
        r = (t + z/48)*1.73
        q = (t - z/48)*1.73
        cross = min(abs(r-round(r)), abs(q-round(q)))
        line = max(0,1-cross*6.1)*max(0,c)
        y = (63-6*line)*m*base**.79
        shade = crust if c<-.37 or line>.34 else filling if line<.07 else glaze
        return (51*t, y, z), shade
    # Twisted cocoa brioche, with a pale second rope.
    twist = 2*a+t*3.36*pi
    m = shoulder**.31
    tooth = .91+.09*cos(twist)
    y = 56*tooth*m*base**.82
    z = 34*tooth*m*s
    shade = dark if cos(twist)<-.52 or c<-.24 else glaze if cos(twist*.5)>.15 else filling
    return (77*t,y,z), shade

def build(kind, passes, sides):
    points, faces, indices = [], [], []
    for i in range(passes+1):
        for j in range(sides):
            t, a = (i/passes*2-1)*.993, tau*j/sides
            (x,y,z), _ = loaves(kind,t,a)
            points.append((x/1000,-z/1000,y/1000))
            if i==passes:
                continue
            _, role = loaves(kind,t+.993/passes,a+pi/sides)
            first=i*sides+j
            second=i*sides+(j+1)%sides
            faces.append([first,second,second+sides,first+sides])
            indices.append(role)
    for i in (0,passes):
        ring=list(range(i*sides,(i+1)*sides))
        middle=sum((Vector(points[k]) for k in ring),Vector())/sides
        center=len(points)
        points.append(middle)
        if not i:
            ring.reverse()
        for j in range(sides):
            faces.append([ring[j],ring[(j+1)%sides],center])
            indices.append(crust)
    mesh=bpy.data.meshes.new(kind)
    mesh.from_pydata(points,[],faces)
    obj=bpy.data.objects.new(kind,mesh)
    bpy.context.collection.objects.link(obj)
    for m in materials:
        mesh.materials.append(m)
    for i,poly in enumerate(mesh.polygons):
        poly.material_index=indices[i]
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='FIXED')
    assert all(edge.is_manifold and edge.is_contiguous for edge in bm.edges)
    assert bm.calc_volume(signed=True)>0
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    assert not mesh.validate()
    for f in mesh.polygons:
        f.use_smooth=True
    bpy.context.view_layer.update()
    tree=BVHTree.FromPolygons([v.co for v in mesh.vertices],[list(f.vertices) for f in mesh.polygons],all_triangles=True)
    key=Vector((-.41,-.39,.82)).normalized()
    fill=Vector((.72,-.53,.24)).normalized()
    data=bytearray(struct.pack('<H',len(mesh.vertices)))
    quantized=[]
    for v in mesh.vertices:
        normal=v.normal.normalized()
        tangent=normal.orthogonal().normalized()
        bitangent=normal.cross(tangent)
        occ=0
        for j in range(64):
            above=sqrt((j+.5)/64)
            turn=j*2.399963229728653
            ray=normal*above+(tangent*cos(turn)+bitangent*sin(turn))*sqrt(1-above**2)
            point=tree.ray_cast(v.co+normal*.00019,ray,.032)
            if point[0] is not None:
                occ+=(1-point[3]/.032)/64
        x,y,z=v.co
        bounce=.13*min(1,z/.019)
        lighting=(.38+bounce+.49*max(0,key.dot(normal))+.21*max(0,fill.dot(normal)))*(1-.61*occ)
        xyz=[round(10000*s) for s in (x,z,-y)]
        quantized.append(Vector(xyz))
        data+=struct.pack('<hhhB',*xyz,min(255,round(lighting*224)))
    for f in mesh.polygons:
        a,b,c=[quantized[j] for j in f.vertices]
        assert (b-a).cross(c-a).length>.1
        data+=struct.pack('<HHHB',*f.vertices,f.material_index)
    print(kind,len(mesh.vertices),len(mesh.polygons),len(data))
    return obj,base64.b64encode(data).decode('ascii')

source = '// Blender 5.2, qa/visual/oven.py. 0.1 mm, right / up / towards street.\nexport const pastries={\n'
for i,(name,n,m) in enumerate([('crescent',58,16),('country',51,16),('melon',32,24),('twist',36,16)]):
    obj,encoded=build(name,n,m)
    obj.location.x=i*.26
    source+=' '+name+':\n'+'+\n'.join("  '"+encoded[j:j+128]+"'" for j in range(0,len(encoded),128))+',\n'
source+='}\n'
bpy.ops.export_scene.gltf(filepath=str(out/'oven.glb'),export_format='GLB',export_yup=True)
(out/'cloud-pastries.js').write_bytes(source.encode('utf8'))
