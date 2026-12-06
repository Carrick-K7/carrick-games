"""Render preview images of the Villa residents.

    blender --background --python games/villa/assets-sources/residents/render_previews.py -- --blend .tmp/residents/blend --out .tmp/residents/previews

Renders front, three quarter and side views of the rest pose, mid walk and mid
sit for each character, plus a head close up.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

VIEWS = [
    ("front", Vector((0.00, -2.15, 0.56)), Vector((0.0, 0.0, 0.52))),
    ("threequarter", Vector((1.02, -1.62, 0.60)), Vector((0.0, 0.0, 0.52))),
    ("side", Vector((2.15, 0.00, 0.56)), Vector((0.0, 0.0, 0.52))),
    ("head", Vector((0.30, -0.66, 0.95)), Vector((0.0, 0.0, 0.92))),
]

POSES = [
    ("rest", None, 0),
    ("walk", "walk", 6),
    ("sit", "sit", 28),
]

PROP_BONES = ["cupR", "bookL"]
ALWAYS_PROPS = {"jiujiu": ["bookL"]}


def pick_engine(scene):
    available = [item.identifier for item in
                 bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    for name in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES", "BLENDER_WORKBENCH"):
        if name in available:
            scene.render.engine = name
            return name
    raise RuntimeError("no render engine available: %s" % available)


def setup(scene):
    scene.render.resolution_x = 700
    scene.render.resolution_y = 700
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    engine = pick_engine(scene)
    try:
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
    except Exception:
        pass
    if engine == "CYCLES":
        scene.cycles.samples = 24
        scene.cycles.device = "CPU"
    elif engine == "BLENDER_WORKBENCH":
        shading = scene.display.shading
        shading.light = "STUDIO"
        shading.color_type = "VERTEX"
        shading.show_shadows = True
    else:
        if scene.world is None:
            scene.world = bpy.data.worlds.new("preview")
        scene.world.use_nodes = True
        background = scene.world.node_tree.nodes.get("Background")
        if background:
            background.inputs[0].default_value = (0.42, 0.40, 0.38, 1.0)
            background.inputs[1].default_value = 0.30

    camera_data = bpy.data.cameras.new("preview")
    camera_data.lens = 50.0
    camera = bpy.data.objects.new("preview", camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera

    key_data = bpy.data.lights.new("key", type="SUN")
    key_data.energy = 1.5
    key_data.angle = math.radians(14.0)
    key = bpy.data.objects.new("key", key_data)
    scene.collection.objects.link(key)
    key.rotation_euler = (math.radians(56.0), 0.0, math.radians(34.0))

    fill_data = bpy.data.lights.new("fill", type="AREA")
    fill_data.energy = 35.0
    fill_data.size = 2.5
    fill = bpy.data.objects.new("fill", fill_data)
    scene.collection.objects.link(fill)
    fill.location = (-2.2, -2.0, 2.2)
    fill.rotation_euler = (math.radians(58.0), 0.0, math.radians(-48.0))
    return camera, engine


def look_at(camera, eye, target):
    camera.location = eye
    camera.rotation_euler = (target - eye).to_track_quat("-Z", "Y").to_euler()


def pose_character(armature, action_name, frame, visible_props):
    scene = bpy.context.scene
    if action_name is None:
        armature.animation_data_clear()
    else:
        action = None
        for item in bpy.data.actions:
            if item.name.endswith("_" + action_name):
                action = item
        if action is None:
            raise RuntimeError("missing action " + action_name)
        armature.animation_data_create()
        armature.animation_data.action = action
        if len(action.slots) and hasattr(armature.animation_data, "action_slot"):
            armature.animation_data.action_slot = action.slots[0]
    scene.frame_set(frame)
    bpy.context.view_layer.update()
    for bone_name in PROP_BONES:
        if bone_name in armature.pose.bones:
            scale = 1.0 if bone_name in visible_props else 0.0
            armature.pose.bones[bone_name].scale = (scale, scale, scale)


def render(blend_path, out_dir):
    bpy.ops.wm.open_mainfile(filepath=blend_path)
    scene = bpy.context.scene
    camera, engine = setup(scene)
    name = os.path.splitext(os.path.basename(blend_path))[0]
    armature = bpy.data.objects[name]
    height = 1.0
    for item in bpy.data.objects:
        if item.type == "MESH":
            for vertex in item.data.vertices:
                height = max(height, vertex.co.z)
    always = ALWAYS_PROPS.get(name, [])
    if not os.path.isdir(out_dir):
        os.makedirs(out_dir)
    head_bone = armature.pose.bones.get("head")
    head_point = Vector((0.0, 0.0, 0.0))
    if head_bone is not None:
        head_point = armature.matrix_world @ head_bone.matrix.translation
        head_point = Vector((0.0, 0.0, head_point.z))
    for pose_name, action_name, frame in POSES:
        pose_character(armature, action_name, frame, always)
        for view_name, eye_dir, target_dir in VIEWS:
            if view_name == "head":
                target = head_point + Vector((0.0, 0.0, 0.02))
                eye = target + Vector((0.26, -0.62, 0.10)) * height
            else:
                target = Vector(target_dir) * height
                eye = Vector(eye_dir) * height
            look_at(camera, eye, target)
            path = os.path.join(out_dir, "%s_%s_%s.png" % (name, pose_name, view_name))
            scene.render.filepath = path
            bpy.ops.render.render(write_still=True)
            print("rendered", path, engine)


def main():
    argv = sys.argv
    blend_dir = ".tmp/residents/blend"
    out_dir = ".tmp/residents/previews"
    if "--" in argv:
        extra = argv[argv.index("--") + 1:]
        for index, value in enumerate(extra):
            if value == "--blend" and index + 1 < len(extra):
                blend_dir = extra[index + 1]
            if value == "--out" and index + 1 < len(extra):
                out_dir = extra[index + 1]
    for name in sorted(os.listdir(blend_dir)):
        if name.endswith(".blend"):
            render(os.path.join(blend_dir, name), out_dir)


if __name__ == "__main__":
    main()
