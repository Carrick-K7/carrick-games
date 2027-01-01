"""Assemble a new parts board from the checked CAD library. Blender 5.2."""
import base64
import gzip
import json
import runpy
import sys
from math import radians, tau, sin, cos
from pathlib import Path
import bpy


def library():
    source = Path(__file__).resolve().parent
    payload = json.loads(gzip.decompress((source / "sections.json.gz").read_bytes()))
    record = json.loads(base64.b64decode(payload["cad"], validate=True))
    assert record["unit"] == "mm"
    return record["parts"], json.loads((source / "hardware.json").read_text())


def finish(name, colour, metal, rough):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    fields = mat.node_tree.nodes.get("Principled BSDF").inputs
    fields["Base Color"].default_value = (*colour, 1)
    fields["Metallic"].default_value = metal
    fields["Roughness"].default_value = rough
    mat.diffuse_color = (*colour, 1)
    return mat


def assemble():
    # Import the same settings used by the metre and axis checks.
    source = Path(__file__).resolve().parent
    standard = runpy.run_path(str(source.parent / "visual" / "datum-blender.py"))
    group = standard["template"]()["lod0"]
    parts, recipe = library()
    finishes = {
        "turned": finish("mat_steel_turned_01", (.56, .59, .62), .98, .25),
        "stainless": finish("mat_steel_brushed_01", (.44, .46, .51), .98, .34),
        "zinc": finish("mat_steel_zinc_01", (.64, .60, .51), .91, .32),
        "paint": finish("mat_paint_blue_01", (.021, .107, .155), 0, .31),
    }
    meshes = {}
    for name, data in parts.items():
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(n * .001 for n in v) for v in data["xyz"]], [], data["tri"])
        assert not mesh.validate(), name
        # Preserve the chamfer faces, rolled edges and the true bore.
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=radians(29))
        mesh.update()
        key = name.partition(".")[0]
        finish_id = {"nut": "zinc", "hinge": "zinc", "hub": "turned",
                     "channel": "paint", "clamp": "paint"}.get(key, "stainless")
        mesh.materials.append(finishes[finish_id])
        meshes[name] = mesh

    def insert(key, xyz, parent=None, angle=0, name=None):
        item = bpy.data.objects.new(name or key, meshes[key])
        group.objects.link(item)
        item.parent = parent
        item.location = tuple(n * .001 for n in xyz)
        item.rotation_euler.z = angle
        return item

    for part in ("left", "right", "top"):
        insert("railing." + part, (-465, 0, 0))
    insert("channel.body", (381, 0, 0))
    tube = insert("tube.body", (519, 0, 0))
    insert("clamp.body", (0, 0, 450), tube)
    pin = insert("hinge.pin", (690, -22, 81))
    for part in ("lower", "moving", "upper"):
        insert("hinge." + part, (0, 0, 0), pin)
    # The CAD plate stands vertically, with its front facing -Y. The
    # exporter maps that to +Z. The actual game engine faces north at -Z.
    plate = insert("hub.body", (871, 0, 688))
    plate.rotation_euler.x = radians(90)
    hub = recipe["hub"]
    for k in range(hub["count"]):
        a = k * tau / hub["count"]
        insert("nut.body", (hub["pitch"]*cos(a), hub["pitch"]*sin(a),
                            hub["thickness"]), plate, a, f"nut.{k:02d}")
    scene = bpy.context.scene
    scene.camera.location = (1.39, -5.30, 1.99)
    standard["point_at"](scene.camera, (-.07, 0, .586))
    bpy.context.view_layer.update()
    return group


def export(out, keep):
    if not out.is_dir() or any(out.iterdir()):
        raise ValueError("Supply a new empty directory")
    group = assemble()
    bpy.ops.object.select_all(action="DESELECT")
    for item in group.objects:
        item.select_set(True)
    if keep:
        bpy.ops.wm.save_as_mainfile(filepath=str(out / "sections.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(out / "sections.glb"), export_format="GLB",
                              use_selection=True, export_yup=True, export_normals=True,
                              export_cameras=False, export_lights=False, export_animations=False)
    print(bpy.app.version_string, "CAD board", len(group.objects), "objects")


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:]
    export(Path(args[0]).resolve(), "--save" in args)
