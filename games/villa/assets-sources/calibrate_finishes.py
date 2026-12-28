"""Cycles reference for Villa's mineral, timber and plaster finishes.
Run offline with Blender 5.2 --background --factory-startup. All lengths in m.
Uses linear data fields from the actual browser payload, never a beauty texture.
"""
import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HOME = Path(__file__).resolve().parents[1]
OUTPUT = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
data = (HOME / "src/villaFinishData.ts").read_text(encoding="utf8")
spec = json.loads(data.split(" = ", 1)[1].split(" as const;")[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 128
scene.cycles.seed = 71579
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 2048, 1152
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "AgX"
scene.world = bpy.data.worlds.new("Neutral booth")
scene.world.color = (.27, .27, .27)
scene.unit_settings.system = "METRIC"
scene.render.filepath = str(OUTPUT)
prefs = bpy.context.preferences.addons["cycles"].preferences
for backend in ["OPTIX", "CUDA"]:
    try:
        prefs.compute_device_type = backend
        prefs.refresh_devices()
        if not any(d.type == backend for d in prefs.devices):
            continue
        for device in prefs.devices:
            device.use = device.type == backend
        scene.cycles.device = "GPU"
        break
    except TypeError:
        continue


def base(name, rgb, roughness, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metal
    return m, p


def finish(name, strength, bias):
    m, p = base(name, (.5, .5, .5), .56)
    node = m.node_tree.nodes.new
    link = m.node_tree.links.new
    slots = []
    for channel in ("colour", "relief"):
        sample = node("ShaderNodeTexImage")
        sample.image = bpy.data.images.load(str(HOME / "public" / spec[name][channel]["path"]))
        sample.image.colorspace_settings.name = "sRGB" if channel == "colour" else "Non-Color"
        slots.append(sample.outputs[0])
    link(slots[0], p.inputs["Base Color"])
    swizzle = node("ShaderNodeSeparateXYZ")
    link(slots[1], swizzle.inputs[0])

    def operation(op, *args):
        n = node("ShaderNodeMath")
        n.operation = op
        for i, arg in enumerate(args):
            if isinstance(arg, (float, int)):
                n.inputs[i].default_value = arg
            else:
                link(arg, n.inputs[i])
        return n.outputs[0]

    link(operation('ADD', swizzle.outputs[2], bias), p.inputs["Roughness"])
    x, y = [operation("MULTIPLY_ADD", swizzle.outputs[i], 255/127, -128/127) for i in range(2)]
    z = operation("SQRT", operation("MAXIMUM", .01, operation("SUBTRACT", 1,
                  operation("ADD", operation("MULTIPLY", x, x), operation("MULTIPLY", y, y)))))
    slope = node("ShaderNodeCombineXYZ")
    for i, v in enumerate((x, y, z)):
        link(operation("MULTIPLY_ADD", v, .5 if i == 2 else .5*strength, .5), slope.inputs[i])
    normal = node("ShaderNodeNormalMap")
    link(slope.outputs[0], normal.inputs["Color"])
    link(normal.outputs[0], p.inputs["Normal"])
    return m


def slab(name, location, dims, material, pitch=(1, 1)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name, obj.dimensions = name, dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mesh = obj.data
    for face in mesh.polygons:
        for i in face.loop_indices:
            x, y, z = mesh.vertices[mesh.loops[i].vertex_index].co
            u = y if abs(face.normal.x) > .8 else x
            v = y if abs(face.normal.z) > .8 else z
            mesh.uv_layers.active.data[i].uv = (.5+u/pitch[0], .5+v/pitch[1])
    obj.data.materials.append(material)
    bevel = obj.modifiers.new("Eased edge", "BEVEL")
    bevel.width, bevel.segments = .0012, 5
    bevel.harden_normals = True
    return obj


slab("bench", (0,0,-.015), (5,5,.03), base("neutral", (.18,)*3,.69)[0])
for i,(key,scale,bias) in enumerate([("oak", .68, .022), ("limestone", .61, .11), ("plaster", .23, 0)]):
    x = .55*(i-1)
    m = finish(key, scale, bias)
    slab(key+" board", (x,0,.013), (.542,.68,.026), m, spec[key]["metres"])
    slab(key+" upright", (x,.355,.22), (.542,.024,.44), m, spec[key]["metres"])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=.091, location=(x,.13,.117))
    sphere = bpy.context.object
    bpy.ops.object.shade_smooth()
    sphere.data.materials.append(base(["grey","chrome","white"][i],
                                      [(.18,)*3,(.77,)*3,(.82,)*3][i],
                                      [.65,.075,.45][i], float(i == 1))[0])


def aim(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


for position, size, power, tint in [
    ((-1.45, -.2, .78), 1.1, 63, (1., .955, .91)),
    ((.3, -1.2, 1.35), 1.5, 22, (.85, .92, 1.)),
]:
    bpy.ops.object.light_add(type="AREA", location=position)
    lamp = bpy.context.object
    lamp.data.energy, lamp.data.size, lamp.data.color = power, size, tint
    aim(lamp, (0,0,.15))
bpy.ops.object.camera_add(location=(.48,-2.2,1.29))
scene.camera = bpy.context.object
scene.camera.data.lens = 46
aim(scene.camera, (0,0,.17))
bpy.ops.render.render(write_still=True)
