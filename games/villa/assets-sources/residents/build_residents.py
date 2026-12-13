"""Build the Villa resident characters, rig them and export the game data.

Run headless:

    blender --background --python games/villa/assets-sources/residents/build_residents.py -- --out .tmp/residents/export

The export is deterministic: the same script and the same Blender build produce
the same bytes, so the packer can regenerate the committed module byte for byte.
"""
import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.dont_write_bytecode = True

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import resident_clips  # noqa: E402
import resident_huhu  # noqa: E402
import resident_jiujiu  # noqa: E402
import resident_lib as lib  # noqa: E402

FPS = 24
AX = {"x": Vector((1.0, 0.0, 0.0)), "y": Vector((0.0, 1.0, 0.0)),
      "z": Vector((0.0, 0.0, 1.0))}


def rot(axis_name, degrees):
    return Quaternion(AX[axis_name], math.radians(degrees))


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start = 0
    scene.frame_end = 250
    scene.render.fps = FPS
    return scene


def create_armature(name, bone_specs):
    data = bpy.data.armatures.new(name)
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, head, tail, parent in bone_specs:
        edit = data.edit_bones.new(bone_name)
        edit.head = Vector(head)
        edit.tail = Vector(tail)
    for bone_name, head, tail, parent in bone_specs:
        if parent is not None:
            data.edit_bones[bone_name].parent = data.edit_bones[parent]
            data.edit_bones[bone_name].use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def rest_data(armature, bone_specs):
    data = {}
    for bone_name, head, tail, parent in bone_specs:
        bone = armature.data.bones[bone_name]
        data[bone_name] = {
            "head": bone.head_local.copy(),
            "rot": bone.matrix_local.to_quaternion(),
            "parent": parent,
        }
    for bone_name, head, tail, parent in bone_specs:
        entry = data[bone_name]
        if parent is None:
            entry["rel"] = entry["rot"].copy()
            entry["off"] = entry["head"].copy()
        else:
            parent_entry = data[parent]
            entry["rel"] = parent_entry["rot"].inverted() @ entry["rot"]
            entry["off"] = parent_entry["rot"].inverted() @ (
                entry["head"] - parent_entry["head"])
    return data


def evaluate_pose(rest, order, pose):
    """Turn an authored pose into per bone Blender basis deltas."""
    world_rot = {}
    world_pos = {}
    out = {}
    for name in order:
        entry = rest[name]
        parent = entry["parent"]
        if parent is None:
            base_rot = Quaternion((1.0, 0.0, 0.0, 0.0))
            base_pos = Vector((0.0, 0.0, 0.0))
        else:
            base_rot = world_rot[parent]
            base_pos = world_pos[parent]
        authored = pose.get(name) or {}
        if "world" in authored:
            target_rot = authored["world"]
        else:
            q = Quaternion((1.0, 0.0, 0.0, 0.0))
            if "worldRel" in authored:
                for axis_name, degrees in authored["worldRel"]:
                    q = rot(axis_name, degrees) @ q
                target_rot = q @ entry["rot"]
            else:
                for axis_name, degrees in authored.get("rel", []):
                    q = rot(axis_name, degrees) @ q
                target_rot = base_rot @ q @ entry["rel"]
        if parent is None:
            target_pos = entry["head"] + Vector(authored.get("off", (0.0, 0.0, 0.0)))
            quat = entry["rot"].inverted() @ target_rot
            loc = entry["rot"].inverted() @ (target_pos - entry["head"])
        else:
            target_pos = base_pos + base_rot @ entry["off"]
            if "off" in authored:
                target_pos = target_pos + Vector(authored["off"])
            quat = entry["rel"].inverted() @ base_rot.inverted() @ target_rot
            loc = entry["rel"].inverted() @ (
                base_rot.inverted() @ (target_pos - base_pos) - entry["off"])
        world_rot[name] = target_rot
        world_pos[name] = target_pos
        out[name] = (quat, loc)
    return out


def key_pose(armature, order, pose, frame):
    for name in order:
        channel = armature.pose.bones[name]
        channel.rotation_mode = "QUATERNION"
        quat, loc = pose[name]
        channel.rotation_quaternion = quat
        channel.location = loc
        channel.keyframe_insert("rotation_quaternion", frame=frame)
        channel.keyframe_insert("location", frame=frame)


def local_matrices(armature, order):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = armature.evaluated_get(depsgraph)
    world = {}
    for name in order:
        world[name] = evaluated.matrix_world @ evaluated.pose.bones[name].matrix
    out = {}
    for name in order:
        parent = evaluated.pose.bones[name].parent
        if parent is None:
            out[name] = world[name].copy()
        else:
            out[name] = world[parent.name].inverted() @ world[name]
    return out


def build_mesh_object(name, mesh, armature, palette):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in mesh.verts], [], mesh.faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    groups = {}
    for bone_name in palette["bones"]:
        groups[bone_name] = obj.vertex_groups.new(name=bone_name)
    for index, weights in enumerate(mesh.weights):
        merged = lib.normalize_weights(weights)
        for bone_name, value in merged.items():
            if value > 0.0:
                groups[bone_name].add([index], value, "REPLACE")
    for poly in data.polygons:
        poly.use_smooth = True
    colour = data.color_attributes.new(name="palette", type="BYTE_COLOR", domain="POINT")
    for index, value in enumerate(mesh.colors):
        hex_color = palette["colors"][value].lstrip("#")
        colour.data[index].color = (
            int(hex_color[0:2], 16) / 255.0,
            int(hex_color[2:4], 16) / 255.0,
            int(hex_color[4:6], 16) / 255.0,
            1.0,
        )
    modifier = obj.modifiers.new("Armature", "ARMATURE")
    modifier.object = armature
    obj.parent = armature
    return obj


def setup_material(obj):
    material = bpy.data.materials.new("resident")
    material.use_nodes = True
    tree = material.node_tree
    principled = tree.nodes.get("Principled BSDF")
    attribute = tree.nodes.new("ShaderNodeAttribute")
    attribute.attribute_name = "palette"
    tree.links.new(attribute.outputs["Color"], principled.inputs["Base Color"])
    principled.inputs["Roughness"].default_value = 0.75
    # The game renders front faces only, so a flipped face has to be missing in the preview too.
    material.use_backface_culling = True
    obj.data.materials.append(material)


def seat_height(obj, mesh, frame, bone_names, rest_z_min):
    """Height of the pelvis underside in the seated pose.

    Only the pelvis band is measured: the legs and any garment that hangs below
    the seat contact would otherwise drag the value down.
    """
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    data = evaluated.to_mesh()
    best = None
    for index, vertex in enumerate(data.vertices):
        weights = mesh.weights[index]
        if not weights:
            continue
        dominant = max(weights.items(), key=lambda item: item[1])[0]
        if dominant not in bone_names:
            continue
        if mesh.verts[index].z < rest_z_min:
            continue
        y = lib.to_three_vector(vertex.co).y
        if best is None or y < best:
            best = y
    evaluated.to_mesh_clear()
    return best


def stride_of(armature, order, frames, bone_names):
    """Ground travel of the planted feet over one walk cycle."""
    tracks = {name: [] for name in bone_names}
    for frame in frames:
        bpy.context.scene.frame_set(frame)
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()
        evaluated = armature.evaluated_get(depsgraph)
        for name in bone_names:
            world = evaluated.matrix_world @ evaluated.pose.bones[name].matrix
            tracks[name].append((Vector((world.translation.x, world.translation.y)),
                                 world.translation.z))
    total = 0.0
    for name in bone_names:
        points = tracks[name]
        floor = min(point[1] for point in points)
        contact = [point[0].y for point in points if point[1] <= floor + 0.03]
        if contact:
            total += max(contact) - min(contact)
    return total


def bone_rest_export(rest, bone_specs):
    index = {}
    for number, spec in enumerate(bone_specs):
        index[spec[0]] = number
    out = []
    for bone_name, head, tail, parent in bone_specs:
        entry = rest[bone_name]
        matrix = Matrix.Translation(entry["head"]) @ entry["rot"].to_matrix().to_4x4()
        if parent is not None:
            parent_entry = rest[parent]
            parent_matrix = Matrix.Translation(parent_entry["head"]) @ \
                parent_entry["rot"].to_matrix().to_4x4()
            matrix = parent_matrix.inverted() @ matrix
        location, quat, _scale = matrix.decompose()
        three_location = lib.to_three_vector(location)
        three_quat = lib.to_three_quaternion(quat)
        out.append({
            "name": bone_name,
            "parent": -1 if parent is None else index[parent],
            "position": [round(three_location.x, 6), round(three_location.y, 6),
                         round(three_location.z, 6)],
            "quaternion": [round(three_quat.x, 6), round(three_quat.y, 6),
                           round(three_quat.z, 6), round(three_quat.w, 6)],
        })
    return out


def write_export(out_dir, meta, palette_colors, bone_specs, mesh, triangles, clips,
                 seat, stride):
    target = os.path.join(out_dir, meta["id"])
    if not os.path.isdir(target):
        os.makedirs(target)
    bone_index = {}
    for number, spec in enumerate(bone_specs):
        bone_index[spec[0]] = number
    normals = lib.vertex_normals(mesh.verts, triangles)
    with open(os.path.join(target, "mesh.bin"), "wb") as handle:
        handle.write(lib.pack_mesh(mesh.verts, normals, mesh.colors, mesh.weights,
                                   bone_index))
    with open(os.path.join(target, "indices.bin"), "wb") as handle:
        handle.write(lib.pack_indices(triangles))
    clip_meta = []
    for number, clip in enumerate(clips):
        data = lib.pack_clip(clip["frames_data"], len(bone_specs),
                             clip["position_indices"])
        with open(os.path.join(target, "clip-%d.bin" % number), "wb") as handle:
            handle.write(data)
        clip_meta.append({
            "name": clip["name"],
            "fps": clip["fps"],
            "frames": clip["frames"],
            "loop": clip["loop"],
            "props": clip["props"],
            "positionBones": [bone_specs[i][0] for i in clip["position_indices"]],
            "bytesFile": "clip-%d.bin" % number,
        })
    manifest = {
        "id": meta["id"],
        "name": meta["name"],
        "nameEn": meta["nameEn"],
        "height": meta["height"],
        "seatHeight": round(seat, 4),
        "stride": round(stride, 4),
        "palette": palette_colors,
        "bones": bone_rest_export(clips[0]["rest"], bone_specs),
        "alwaysProps": meta["alwaysProps"],
        "vertexCount": len(mesh.verts),
        "indexCount": len(triangles) * 3,
        "meshFile": "mesh.bin",
        "indicesFile": "indices.bin",
        "clips": clip_meta,
    }
    with open(os.path.join(target, "manifest.json"), "w", encoding="utf-8") as handle:
        handle.write(json.dumps(manifest, ensure_ascii=False, indent=2,
                                sort_keys=False))
    return manifest


def build_character(module, out_dir, blend_dir):
    mesh, bone_specs, palette, meta = module.build()
    scene = bpy.context.scene
    armature = create_armature(meta["id"], bone_specs)
    obj = build_mesh_object(meta["id"], mesh, armature,
                            {"bones": [spec[0] for spec in bone_specs],
                             "colors": palette.colors})
    setup_material(obj)
    rest = rest_data(armature, bone_specs)
    order = [spec[0] for spec in bone_specs]

    shin_len = (rest["shinL"]["head"] - rest["footL"]["head"]).length
    seated_hips_z = (rest["footL"]["head"].z
                     + (rest["hips"]["head"].z - rest["thighL"]["head"].z)
                     + shin_len)
    drop = rest["hips"]["head"].z - seated_hips_z
    spec = {
        "seat_drop": drop,
        "teaProps": ["cupR"] + (["bookL"] if "bookL" in meta["alwaysProps"] else []),
        "readProps": ["bookL"],
    }
    clips = resident_clips.make_clips(rest, spec)

    sampled = []
    for clip in clips:
        action = bpy.data.actions.new(meta["id"] + "_" + clip["name"])
        action.use_fake_user = True
        armature.animation_data_create()
        armature.animation_data.action = action
        for frame in clip["keys"]:
            pose = evaluate_pose(rest, order,
                                 clip["pose"](frame / float(clip["frames"])))
            key_pose(armature, order, pose, frame)
        if len(action.slots) and hasattr(armature.animation_data, "action_slot"):
            armature.animation_data.action_slot = action.slots[0]
        frames_out = []
        for frame in range(clip["frames"]):
            scene.frame_set(frame)
            bpy.context.view_layer.update()
            locals_now = local_matrices(armature, order)
            quats = []
            positions = []
            for name in order:
                matrix = locals_now[name]
                quats.append(lib.to_three_quaternion(matrix.to_quaternion()))
                positions.append(lib.to_three_vector(matrix.to_translation()))
            frames_out.append({"quats": quats, "positions": positions})
        entry = {
            "name": clip["name"],
            "fps": clip["fps"],
            "frames": clip["frames"],
            "loop": clip["loop"],
            "props": clip["props"],
            "positionBones": clip["positionBones"],
            "position_indices": [order.index(name) for name in clip["positionBones"]],
            "frames_data": frames_out,
            "rest": rest,
        }
        sampled.append(entry)
        if clip["name"] == "walk":
            stride = stride_of(armature, order, range(clip["frames"]),
                               ["footL", "footR"])
        if clip["name"] == "sit":
            seat = seat_height(obj, mesh, clip["frames"] - 1,
                               ["hips", "thighL", "thighR"],
                               rest["hips"]["head"].z - 0.12)
    if not os.path.isdir(blend_dir):
        os.makedirs(blend_dir)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(blend_dir, meta["id"] + ".blend"))
    triangles = mesh.triangles()
    manifest = write_export(out_dir, meta, palette.colors, bone_specs, mesh,
                             triangles, sampled, seat, stride)
    print("[%s] vertices %d triangles %d bones %d seat %.3f stride %.3f"
          % (meta["id"], len(mesh.verts), len(triangles), len(bone_specs), seat,
             stride))
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default=".tmp/residents/export")
    parser.add_argument("--blend", default=".tmp/residents/blend")
    parser.add_argument("--only", choices=("huhu", "jiujiu", "huhu-v5"))
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    out_dir, blend_dir = args.out, args.blend
    if args.only == "huhu-v5":
        from draft_huhu_v5 import resident_huhu as draft

        # The draft shares the frozen model's internal ID. Isolate both outputs.
        out_dir = os.path.join(out_dir, "huhu-v5")
        blend_dir = os.path.join(blend_dir, "huhu-v5")
        modules = (draft,)
    else:
        residents = {"huhu": resident_huhu, "jiujiu": resident_jiujiu}
        modules = (residents[args.only],) if args.only else residents.values()
    reset_scene()
    for module in modules:
        build_character(module, out_dir, blend_dir)
        for obj in list(bpy.data.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        for action in list(bpy.data.actions):
            if action.users == 0:
                bpy.data.actions.remove(action)
        for mesh in list(bpy.data.meshes):
            if mesh.users == 0:
                bpy.data.meshes.remove(mesh)


if __name__ == "__main__":
    main()
