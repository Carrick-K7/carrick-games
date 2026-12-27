"""Render the original right-hand bookmark in Blender 5.2, at 2.5 px/mm.

The origin is the lower-right corner of the leaf. The page fills -X, +Y
and is a holdout. The left hand uses the same print turned over. No camera
images, third-party meshes or external textures are used.
"""
import math
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.render.threads_mode = 'FIXED'
scene.render.threads = 4
scene.render.resolution_x = 840
scene.render.resolution_y = 1080
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 97
scene.render.filepath = str(Path(__file__).resolve().parents[1] / 'public' / 'assets' / 'reading.webp')
scene.world = bpy.data.worlds.new('Reading room')
scene.world.color = (.32, .30, .29)

def material(name, rgb, rough=.68):
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    s = m.node_tree.nodes.get('Principled BSDF')
    s.inputs['Base Color'].default_value = (*rgb, 1)
    s.inputs['Roughness'].default_value = rough
    return m

skin = material('Palm', (.624, .288, .153))
nail = material('Polished nail', (.73, .371, .248), .32)
edge = material('Nail rim', (.91, .71, .52))
joint = material('Fold', (.465, .22, .13))
green = material('Sage wool', (.072,.099,.076), .92)
gold = material('Thread', (.28,.215,.137))

def mesh(name, pts, faces, mat):
    g = bpy.data.meshes.new(name)
    g.from_pydata([tuple(.001*v for v in p) for p in pts], [], faces)
    g.update()
    obj = bpy.data.objects.new(name, g)
    scene.collection.objects.link(obj)
    if mat:
        g.materials.append(mat)
    for f in g.polygons:
        f.use_smooth = True
    return obj

def sweep(name, sections, mat, knit=False, smooth=2):
    pts, faces = [], []
    n = 160 if knit else 24
    for i,(x,y,z,breadth,depth) in enumerate(sections):
        a, b = sections[max(0,i-1)], sections[min(len(sections)-1,i+1)]
        aim = math.atan2(b[1]-a[1], b[0]-a[0])
        for j in range(n):
            t = math.tau*j/n
            rib = .976 if knit and j%2 else 1
            u, v = math.cos(t)*breadth*rib, math.sin(t)*depth*rib
            pts.append((x-math.sin(aim)*u, y+math.cos(aim)*u, z+v))
            if i:
                h, k = n*i+j, n*i+(j+1)%n
                faces.append((h-n,k-n,k,h))
    faces.append(tuple(reversed(range(n))))
    faces.append(tuple(range(len(pts)-n, len(pts))))
    obj=mesh(name, pts, faces, mat)
    if smooth:
        obj.modifiers.new('Round edges','SUBSURF').levels = smooth
    return obj

parts=[sweep('Thenar',[(63,-58,-2,22,16),(53,-41,-1,29,21),(42,-21,-1,31,21),
    (32,-7,-3,34,21),(25,7,-7,35,19),(21,17,-8,35,16),
    (18,25,-11,32,13),(12,30,-13,25,9),(7,34,-14,12,4)],skin)]
for i in range(4):
    y = 55-15.3*i
    w = 9.4-i*.60
    parts.append(sweep('Finger',[(37-i*7,13-i*8,-10,w*.82,7),
        (30-i*5,y-9,-8,w+1.3,10),(20-i*3,y-3,-8,w+1,10),
        (11,y,-10,w,10),(2,y+2,-13,w,9),(-8,y+3,-15,w,8),
        (-29,y+4,-15,w,7),(-43,y+2,-14,1,1)],skin))
parts.append(sweep('Thumb',[(52,-30,-1,14,11),(43,-11,4,24,15),
    (33,6,8,20,14),(19,18,10,15,13),(7,32,10,12,10.8),
    (.7,38,9.4,11.4,10),(-3,42,9.8,11.7,10.6),(-9,49,9.7,11,10.2),
    (-15,55,9.2,10,8.6),(-18,59,9.2,7.7,7.3),(-20,61,9,5.4,5.5),
    (-21,62,9,.6,.7)],skin))
# Weld tendon and thumb with the palm before shading. The finger pads wrap
# behind the card and the thumb rests on the visible face.
for p in parts:
    p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
p=bpy.context.object
p.data.remesh_voxel_size=.00058
bpy.ops.object.voxel_remesh()
m=p.modifiers.new('Palm smoothing','SMOOTH')
m.factor=.86
m.iterations=10
for face in p.data.polygons:
    face.use_smooth=True
sweep('Thumb nail',[(-5,44,19.15,.35,.35),(-6,45,19.7,4,.97),(-8,48,20,6.2,1.21),
    (-12,52,19.2,6.6,1.34),(-16,56,17.43,6,1.03),(-18,58,16.1,4,.80),
    (-19,59,15.2,.4,.35)],nail)
sweep('Nail edge',[(-21,54.8,16.3,.1,.1),(-20,56.2,16.81,.43,.38),
    (-18,58,16.85,.6,.3),(-15,60.2,16.6,.32,.27),(-13,61,15.7,.08,.06)],edge)
for x in (0, 2.4):
    sweep('Joint',[(x+6,42,17,.1,.15),(x+3,39,19,.27,.18),
        (x,36,19.45,.28,.20),(x-3,35,18,.17,.19)],joint)
sweep('Ribbed cuff',[(39,-26,0,27,22),(40,-28,0,34,28),(42,-30,0,35,30),
    (45,-34,0,35,30),(57,-55,0,35,32),(63,-63,0,38,33)],green,True,1)
sweep('Selvedge',[(45,-35,0,34,29),(46,-36,0,35.3,30.3),(46,-37,0,35,30)],gold)
sweep('Sleeve',[(59,-57,0,34,28),(60,-59,0,39,34),(63,-62,0,44,37),
    (67,-68,1,43,39),(71,-76,2,42,39),(74,-80,2,44,40),
    (84,-93,2,49,44),(98,-127,0,51,46),(126,-171,0,51,44),(207,-279,0,56,49),(282,-394,0,63,56)],green)
page=mesh('Paper',[(-200,0,0),(0,0,0),(0,250,0),(-200,250,0)],[(0,1,2,3)],None)
page.is_holdout=True

def place(obj, xyz):
    scene.collection.objects.link(obj)
    obj.location = Vector(xyz)*.001
    obj.rotation_euler = (-obj.location).to_track_quat('-Z','Y').to_euler()
    return obj

cam = place(bpy.data.objects.new('Print',bpy.data.cameras.new('Camera')), (126,-126,350))
cam.rotation_euler=(0,0,0)
cam.data.type='ORTHO'
cam.data.ortho_scale=.432
scene.camera=cam
for i,(xyz,power,size,col) in enumerate([
        ((-165,138,255),2.6,.30,(1,.92,.84)),
        ((160,71,160),.44,.20,(1,.96,.91)),
        ((-120,-200,50),.60,.17,(.91,.93,1))]):
    light=bpy.data.lights.new('Window %s'%i, 'AREA')
    light.energy,light.size,light.color = power,size,col
    place(bpy.data.objects.new(light.name,light),xyz)
bpy.ops.render.render(write_still=True)
