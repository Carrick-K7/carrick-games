"""Factory-startup project + glTF exchange test, no external add-ons."""
from pathlib import Path
import json
import sys
import bpy
from mathutils import Vector


def point_at(ob, target):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat("-Z", "Y").to_euler()


def template():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    scene.unit_settings.length_unit = "METERS"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0
    scene.view_settings.gamma = 1
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.color = (.072, .085, .094)
    groups = {}
    for name in ["source", "lod0", "lod1", "lod2", "reference", "studio"]:
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        groups[name] = group
    for name, pos, power, size, color in [
        ("Key", (-2, -3, 3), 255, 2, (1, .956, .88)),
        ("Fill", (3, -.7, 1), 96, 1.7, (.78, .86, 1)),
        ("Rim", (-1, 2, 1.9), 180, 1.2, (.97, .98, 1)),
    ]:
        light = bpy.data.lights.new(name, "AREA")
        light.energy, light.size, light.color = power, size, color
        ob = bpy.data.objects.new(name, light)
        groups["studio"].objects.link(ob)
        ob.location = pos
        point_at(ob, (0, 0, .14))
    camera = bpy.data.cameras.new("Inspection")
    camera.lens = 56
    ob = bpy.data.objects.new("Inspection", camera)
    groups["studio"].objects.link(ob)
    scene.camera = ob
    ob.location = (.55, -1.74, .98)
    point_at(ob, (0, 0, .15))
    return groups


def exercise(folder, save):
    groups = template()
    cad = json.loads((folder / "datum-cad.json").read_text(encoding="utf-8"))
    assert cad["unit"] == "mm"
    colors = {"bar": (.48, .52, .56), "up": (.12, .52, .26),
              "forward": (.14, .26, .72), "right": (.74, .17, .07)}
    for key, data in cad["parts"].items():
        mesh = bpy.data.meshes.new(key)
        vertices = [tuple(t * .001 for t in p) for p in data["vertices"]]
        mesh.from_pydata(vertices, [], data["triangles"])
        assert not mesh.validate(), key
        mesh.update()
        ob = bpy.data.objects.new(key, mesh)
        groups["reference"].objects.link(ob)
        material = bpy.data.materials.new(key)
        material.use_nodes = True
        inputs = material.node_tree.nodes.get("Principled BSDF").inputs
        inputs["Base Color"].default_value = (*colors[key], 1)
        inputs["Roughness"].default_value = .37
        inputs["Metallic"].default_value = .43 if key == "bar" else 0
        ob.data.materials.append(material)
        ob.select_set(True)
    bpy.context.view_layer.update()
    if save:
        project = folder / "studio.blend"
        assert not project.exists()
        bpy.ops.wm.save_as_mainfile(filepath=str(project), compress=True, check_existing=True)
    binary = folder / "datum.glb"
    assert not binary.exists()
    bpy.ops.export_scene.gltf(filepath=str(binary), export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_normals=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(binary))
    bpy.context.view_layer.update()
    points = {}
    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        assert ob.name in colors and ob.name not in points
        points[ob.name] = sorted(set(tuple(round(t, 9) for t in ob.matrix_world @ p.co)
                                     for p in ob.data.vertices))
    assert set(points) == set(colors)
    with (folder / "datum-readback.json").open("x", encoding="utf-8") as f:
        json.dump(dict(version=bpy.app.version_string, points=points), f, separators=(",", ":"))
    print("CAD -> Blender -> GLB -> Blender", {k: len(v) for k, v in points.items()})


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:]
    exercise(Path(args[0]), "--template" in args)
