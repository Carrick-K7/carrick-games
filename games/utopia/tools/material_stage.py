"""Blender 5.2 reference stage. Run in a separate background process.

blender --background --factory-startup --python-exit-code 1 \
  --python tools/material_stage.py -- <bake_maple --channels directory> <output>
Use -- --parts <output> <name> [name ...] to inspect CAD without rendering.
No images, mesh or .blend intermediates are saved in the source tree.
"""
import json
import math
from pathlib import Path
import sys
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
channels, destination = map(Path, args[:2])
if args[0] == '--parts' and (len(args)<3 or len(set(args[2:]))!=len(args[2:])):
    raise ValueError("Supply one or more distinct part names")
destination.mkdir(exist_ok=True)
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'tools'))
sys.dont_write_bytecode = True
from cad_mesh import PARTS, inspect

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.world = bpy.data.worlds.new('Neutral fill')
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.seed = 19
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 8
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '16'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = 0
pref = bpy.context.preferences.addons['cycles'].preferences
try:
    pref.compute_device_type = 'OPTIX'
    pref.refresh_devices()
    for d in pref.devices:
        d.use = d.type == 'OPTIX'
    if any(d.use for d in pref.devices):
        scene.cycles.device = 'GPU'
except (TypeError, RuntimeError):
    scene.cycles.device = 'CPU'


def linear(value):
    return tuple(((c + .055) / 1.055)**2.4 if c > .04045 else c / 12.92
                 for c in (i / 255 for i in bytes.fromhex(value)))


def material(name, color, rough, metal=0.):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return m


def finish(o, name, mat):
    o.name = name
    o.data.materials.append(mat)
    return o


def block(name, center, size, mat, radius=.004):
    bpy.ops.mesh.primitive_cube_add(size=1., location=center)
    o = finish(bpy.context.object, name, mat)
    o.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = o.modifiers.new('Edge return', 'BEVEL')
    mod.width, mod.segments, mod.harden_normals = radius, 5, True
    return o


def look(o, target):
    o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()


def cad(name, mat, center):
    data = json.loads((root / 'src' / (name + '.json')).read_text())
    report = inspect(name, data)
    size = PARTS[name][1] or (.1, .1, .1)
    def point(x, y, z):
        return (x * size[0] / 1000, -z * size[2] / 1000, y * size[1] / 1000)
    def normal(x, y, z):
        return Vector((x / size[0], -z / size[2], y / size[1])).normalized()
    def triples(key):
        return list(zip(*[iter(data[key])] * 3))
    verts = [point(*p) for p in triples('position')]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], triples('index'))
    assert not mesh.validate()
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.normals_split_custom_set_from_vertices([normal(*n) for n in triples('normal')])
    o = finish(bpy.data.objects.new(name, mesh), name, mat)
    scene.collection.objects.link(o)
    o.location = center
    # Compare indexed data after the actual Blender float32 conversion.
    errors = [math.dist(v.co, p) * 1000 for p, v in zip(verts, mesh.vertices)]
    report['maxDeviationMm'] = max(errors)
    assert max(errors) < .001
    report['blenderMetres'] = list(o.dimensions)
    assert max(abs(a * 1000 - b) for a, b in zip(o.dimensions, (report['mm'][0], report['mm'][2], report['mm'][1]))) < .01
    return o, report


def maple():
    m = material('019 satin maple', linear('ffe0b4'), .43)
    nodes, link = m.node_tree.nodes, m.node_tree.links.new
    p = nodes.get('Principled BSDF')
    uv = nodes.new('ShaderNodeTexCoord')
    def channel(name):
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(channels / (name + '.png')))
        tex.image.colorspace_settings.name = 'Non-Color'
        link(uv.outputs['UV'], tex.inputs['Vector'])
        return tex.outputs['Color']
    mix = nodes.new('ShaderNodeMixRGB')
    mix.inputs[1].default_value = (*linear('d8ae80'), 1.)
    mix.inputs[2].default_value = (*linear('fff2d4'), 1.)
    link(channel('base'), mix.inputs[0])
    link(mix.outputs[0], p.inputs['Base Color'])
    link(channel('roughness'), p.inputs['Roughness'])
    nm = nodes.new('ShaderNodeNormalMap')
    link(channel('normal'), nm.inputs['Color'])
    link(nm.outputs['Normal'], p.inputs['Normal'])
    block('Maple slab', (0, 0, -.056), (3.85, 1.85, .112), m, .012)
    obj = bpy.context.object
    # Project the broad face in metres. The sides continue over the lip.
    for face in obj.data.polygons:
        for i in face.loop_indices:
            x, y, z = obj.data.vertices[obj.data.loops[i].vertex_index].co
            obj.data.uv_layers.active.data[i].uv = (x / 3.117 + .44, .5 + (y + math.copysign(z - .056, y)) / 1.0192)


def render_stage():
    matte = material('18% grey', (.18,) * 3, .72)
    chrome = material('Polished chrome', (.95,) * 3, .085, 1.)
    ceramic = material('China enamel', linear('f5edda'), .29)
    brass = material('Brushed copper', linear('d49051'), .31, 1.)
    maple()
    block('Plinth', (0, 0, -.46), (3.73, 1.72, .72), material('Fir', linear('164b46'), .44), .035)
    block('Ground', (0, 0, -.88), (40, 40, .12), matte)
    shell, sh = cad('espressoShell', ceramic, (.07, -.08, .177))
    ring, ri = cad('shopBezel', brass, (1.22, .3, .395))
    ring.rotation_euler.z = -math.pi * .393
    ring.scale = (.61,) * 3
    for x, m in [(-1.46, matte), (-.99, chrome)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=64, radius=.22, location=(x, -.46, .22))
        finish(bpy.context.object, m.name, m)
        bpy.ops.object.shade_smooth()
    for i, radius in enumerate([.001, .003, .006, .012, .024]):
        block('Edge %d mm' % round(radius * 1000), (-1.67 + .185*i, .18, .08), (.15, .19, .16), ceramic, radius)
    colors = json.loads((root / 'tools/palette.json').read_text())
    block('Chart', (-.36, .83, .865), (2.33, .073, 1.35), matte)
    for j, (group, row) in enumerate(colors.items()):
        for i, code in enumerate(row):
            m = material(group + '-' + code, linear(code), .72)
            block(m.name, (-1.34 + .28*i, .786, 1.39 - .21*j), (.256, .024, .188), m)
    bpy.ops.object.camera_add(location=(1.78, -6.8, 2.98))
    scene.camera = bpy.context.object
    scene.camera.data.lens = 57
    look(scene.camera, (0, 0, .56))
    bpy.ops.object.light_add(type='AREA', location=(0, 0, 4))
    key = bpy.context.object
    key.data.shape, key.data.size, key.data.size_y = 'RECTANGLE', 2.8, 1.7
    bpy.ops.object.light_add(type='AREA', location=(.25, 2.6, 3))
    rim = bpy.context.object
    rim.data.size = 2.
    look(rim, (0, 0, .35))
    presets = {
        'morning': ((-3, -3, 3.1), (1, .85, .66), 580, .32),
        'noon': ((1.2, -1.5, 4.8), (.92, .96, 1), 785, .52),
        'dusk': ((3.7, -1.6, 1.5), (1, .54, .23), 510, .22),
        'night': ((-.3, -1.65, 2.5), (1, .69, .45), 168, .065),
    }
    for tag, (position, tint, energy, fill) in presets.items():
        scene.world.color = (fill*.84, fill*.93, fill)
        key.location, key.data.color, key.data.energy = position, tint, energy
        look(key, (0, 0, .15))
        rim.data.energy = 63 if tag == 'night' else 146
        scene.render.filepath = str(destination / (tag + '.png'))
        bpy.ops.render.render(write_still=True)
    report = dict(blender=bpy.app.version_string, devices=[d.name for d in pref.devices if d.use],
                  parts=[sh, ri], colors=colors, presets=presets, samples=scene.cycles.samples)
    (destination / 'measurements.json').write_text(json.dumps(report, indent=2))


if args[0] == '--parts':
    brass = material('Brushed brass', linear('dfac5b'), .31, 1.)
    results = [cad(name, brass, (0, 0, 0))[1] for name in args[2:]]
    report = dict(blender=bpy.app.version_string, parts=results)
    (destination / 'measurements.json').write_text(json.dumps(report, indent=2))
else:
    render_stage()
