"""Offline weapon export for the Villa wall rack.

Merges one Blender firearm into a single mesh, drops the parts that only exist
for the studio renders (individual rounds, muzzle flash, spent cases), reduces
the polygon count, bakes a flat vertex colour per source material and writes a
packed binary export for the TypeScript data module.

    blender --background --factory-startup --python build_weapons.py -- --blend-root <dir> --out .tmp/weapons/export

<dir> is the folder holding the three source .blend files (ak47/blend/ak47.blend,
mosin-nagant/blend/mosin_nagant.blend and mp5k/blend/mp5k.blend). Those sources
are not part of this repository; VILLA_WEAPON_BLEND_ROOT is read when the flag
is absent.
"""
import json
import math
import os
import struct
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True

REVIEW = [False]

HERE = os.path.dirname(os.path.abspath(__file__))
GUNS = [
    {
        "id": "ak47",
        "name": "AK47",
        "blend": "ak47/blend/ak47.blend",
        "collection": "AK47",
        "triangles": 700,
        "exclude": ("Round", "Flash", "Spent", "Case", "Target", "Backdrop", "Studio"),
    },
    {
        "id": "mosinNagant",
        "name": "MosinNagant",
        "blend": "mosin-nagant/blend/mosin_nagant.blend",
        "collection": "Mosin_Nagant_91_30",
        "triangles": 1000,
        "exclude": ("Round", "Flash", "Spent", "Case", "Target", "Backdrop", "Studio", "Bayonet"),
    },
    {
        "id": "mp5k",
        "name": "MP5K",
        "blend": "mp5k/blend/mp5k.blend",
        "collection": "MP5K",
        "triangles": 650,
        "exclude": ("Round", "Flash", "Spent", "Case", "Target", "Backdrop", "Studio"),
    },
]


# Curated display palette. The studio materials are procedural (wood grain,
# wear noise, paint chipping); a flat per-vertex bake cannot carry that, so the
# palette below maps each source material to the flat colour it reads as in the
# studio renders (checked against renders/side.png of every firearm).
PALETTE_OVERRIDES = {
    "AK_Wood_Stock": "#A85C2A",
    "AK_Wood_Handguard": "#A85C2A",
    "AK_Wood_Grip": "#9C5224",
    "AK_Steel_Parkerized": "#43464A",
    "AK_Steel_Worn": "#5A5D61",
    "AK_Steel_Bright": "#A2A4A6",
    "AK_Steel_Magazine": "#4E5155",
    "AK_Dark": "#1E2022",
    "AK_HandguardGap": "#2A2320",
    "AK_Brass": "#B08A3C",
    "AK_Copper": "#A2543A",
    "MN_Wood_Stock": "#A85C2A",
    "MN_Wood_Handguard": "#A85C2A",
    "MN_Steel_Blued": "#3E4249",
    "MN_Steel_Bright": "#8C8E90",
    "MN_Steel_Worn": "#6A6D70",
    "MN_ClipSteel": "#17191C",
    "MN_Dark": "#1E2022",
    "MN_Brass": "#B08A3C",
    "MN_Copper": "#A2543A",
    "MP5K_Paint_Steel": "#4E5155",
    "MP5K_Black": "#1C1E20",
    "MP5K_Steel_Blackened": "#45484B",
    "MP5K_Steel_Dark": "#43464A",
    "MP5K_Steel_Grey": "#85888B",
    "MP5K_Steel_Bare": "#AEB1B4",
    "MP5K_Polymer": "#34373A",
    "MP5K_Polymer_Smooth": "#3C3E41",
    "MP5K_Paint_Magazine": "#4A4D52",
    "MP5K_Mark_White": "#E5E5DF",
    "MP5K_Mark_Red": "#CB3527",
}


def hex_to_linear(text):
    value = text.lstrip("#")
    out = []
    for offset in (0, 2, 4):
        channel = int(value[offset:offset + 2], 16) / 255.0
        out.append(channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def socket_colour(socket, depth=0):
    """Average a procedural shader colour without a render pass."""
    if socket is None:
        return (0.5, 0.5, 0.5)
    try:
        if not socket.is_linked:
            value = socket.default_value
            if hasattr(value, "__len__") and len(value) >= 3:
                return (float(value[0]), float(value[1]), float(value[2]))
            return (float(value),) * 3
        if depth > 6:
            return (0.5, 0.5, 0.5)
        node = socket.links[0].from_node
        if node.type == "VALTORGB":
            stops = [tuple(e.color[:3]) for e in node.color_ramp.elements]
            count = len(stops)
            return tuple(sum(c[i] for c in stops) / count for i in range(3))
        if node.type == "MIX":
            factor = 0.5
            for candidate in node.inputs:
                if candidate.name == "Factor" and candidate.type == "VALUE":
                    factor = socket_colour(candidate, depth + 1)[0]
                    break
            a = b = (0.5, 0.5, 0.5)
            for candidate in node.inputs:
                if candidate.name == "A" and candidate.type == "RGBA":
                    a = socket_colour(candidate, depth + 1)
                if candidate.name == "B" and candidate.type == "RGBA":
                    b = socket_colour(candidate, depth + 1)
            return tuple(a[i] * (1 - factor) + b[i] * factor for i in range(3))
        if node.type == "MAP_RANGE":
            for candidate in node.inputs:
                if candidate.name == "Value":
                    return socket_colour(candidate, depth + 1)
            return (0.5, 0.5, 0.5)
        if node.type == "MATH":
            first = second = 0.5
            for candidate in node.inputs:
                if candidate.name == "Value":
                    first = socket_colour(candidate, depth + 1)[0]
                if candidate.name == "Value_001" or candidate.name == "Value 001":
                    second = socket_colour(candidate, depth + 1)[0]
            return (first * 0.5 + second * 0.5,) * 3
        if node.type in ("TEX_NOISE", "TEX_VORONOI"):
            for candidate in node.inputs:
                if candidate.name == "Color":
                    return socket_colour(candidate, depth + 1)
            return (0.5, 0.5, 0.5)
        for candidate in node.inputs:
            if candidate.type == "RGBA":
                return socket_colour(candidate, depth + 1)
        return (0.5, 0.5, 0.5)
    except Exception:
        return (0.5, 0.5, 0.5)


def material_colour(material):
    if material is None:
        return (0.5, 0.5, 0.5)
    override = PALETTE_OVERRIDES.get(material.name)
    if override:
        return hex_to_linear(override)
    if not material.use_nodes:
        return (0.5, 0.5, 0.5)
    for node in material.node_tree.nodes:
        if node.type == "BSDF_PRINCIPLED":
            base = node.inputs.get("Base Color")
            if base is not None:
                return socket_colour(base)
    return (0.5, 0.5, 0.5)


def srgb_to_linear(value):
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def srgb_to_linear(value):
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def linear_to_srgb(value):
    value = max(0.0, min(1.0, value))
    return value * 12.92 if value <= 0.0031308 else 1.055 * (value ** (1 / 2.4)) - 0.055


def apply_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for modifier in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        except Exception:
            obj.modifiers.remove(modifier)
    obj.select_set(False)



def palette_distance(first, second):
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(first, second)))


def merge_palette(palette, slot_palette, distance=34.0):
    """Collapse near identical shades into one palette entry.

    A per-vertex bake cannot carry the small difference between two nearly
    identical material shades: the vertex takes one of them and the shade
    smears across the decimated faces as blotches. Single-linkage clustering
    keeps every shade that is clearly distinct (wood against steel, brass
    against blued steel) and drops the duplicates inside one material family.
    """
    groups = [[index] for index in range(len(palette))]
    merged = True
    while merged:
        merged = False
        closest = None
        for first in range(len(groups)):
            for second in range(first + 1, len(groups)):
                gap = min(palette_distance(palette[a], palette[b])
                          for a in groups[first] for b in groups[second])
                if gap < distance and (closest is None or gap < closest[0]):
                    closest = (gap, first, second)
        if closest is not None:
            groups[closest[1]].extend(groups[closest[2]])
            del groups[closest[2]]
            merged = True
    remap = {}
    for index, group in enumerate(groups):
        for member in group:
            remap[member] = index
    kept = [palette[group[0]] for group in groups]
    return kept, [remap[index] for index in slot_palette]


def build_gun(spec, out_dir, blend_root):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(blend_root, *spec["blend"].split("/")))
    scene = bpy.context.scene
    deps = bpy.context.evaluated_depsgraph_get()
    collection = bpy.data.collections.get(spec["collection"])
    if collection is None:
        raise RuntimeError("missing collection " + spec["collection"])
    parts = []
    for obj in list(collection.all_objects):
        if obj.type != "MESH" or obj.hide_render:
            continue
        if any(token.lower() in obj.name.lower() for token in spec["exclude"]):
            continue
        parts.append(obj)
    if not parts:
        raise RuntimeError("no parts for " + spec["id"])
    source_tris = 0
    source_verts = 0
    for obj in parts:
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        source_tris += sum(len(p.vertices) - 2 for p in mesh.polygons)
        source_verts += len(mesh.vertices)
        evaluated.to_mesh_clear()
    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    for obj in parts:
        apply_modifiers(obj)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    weapon = bpy.context.view_layer.objects.active
    weapon.name = "Weapon_" + spec["id"]
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    mesh = weapon.data
    # Flatten coplanar faces first: the studio models are built from boxes and
    # lathed sections, so this removes geometry without touching the outline.
    dissolve = weapon.modifiers.new("dissolve", "DECIMATE")
    dissolve.decimate_type = "DISSOLVE"
    dissolve.angle_limit = math.radians(1.2)
    bpy.context.view_layer.objects.active = weapon
    bpy.ops.object.modifier_apply(modifier="dissolve")
    tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
    print("[%s] after dissolve %d tris" % (spec["id"], tris))
    target = spec["triangles"]
    if tris > target:
        collapse = weapon.modifiers.new("collapse", "DECIMATE")
        collapse.decimate_type = "COLLAPSE"
        collapse.ratio = max(0.005, target / float(tris))
        bpy.ops.object.modifier_apply(modifier="collapse")
        # The collapse pass leaves zero-area faces and doubled vertices; both
        # would show up as shredded slivers in the game.
        bpy.ops.object.select_all(action="DESELECT")
        weapon.select_set(True)
        bpy.context.view_layer.objects.active = weapon
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        for operator, names in ((bpy.ops.mesh.remove_doubles, ("dist", "thresh", "distance")),
                                (bpy.ops.mesh.dissolve_degenerate, ("dist", "distance"))):
            for name in names:
                try:
                    operator(**{name: 1e-5})
                    break
                except TypeError:
                    continue
        bpy.ops.object.mode_set(mode="OBJECT")
    tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
    verts = len(mesh.vertices)
    # Face colours come from the source material; the bake is a real face to
    # vertex pass, not a painted texture.
    slots = [slot.material for slot in weapon.material_slots]
    colours = [material_colour(material) for material in slots]
    palette = []
    for colour in colours:
        srgb = tuple(linear_to_srgb(c) for c in colour)
        quantised = tuple(min(255, int(round(c * 255))) for c in srgb)
        if quantised not in palette:
            palette.append(quantised)
    index_of = {colour: i for i, colour in enumerate(palette)}
    slot_palette = [index_of.get(tuple(min(255, int(round(linear_to_srgb(c) * 255))) for c in colour), 0)
                    for colour in colours]
    palette, slot_palette = merge_palette(palette, slot_palette)
    mesh = weapon.data
    # A vertex takes the palette entry of its largest adjacent face, so a
    # wood/steel seam keeps a crisp edge instead of averaging into a third hue.
    dominant = [(-1.0, 0) for _ in range(len(mesh.vertices))]
    for polygon in mesh.polygons:
        slot = polygon.material_index if polygon.material_index < len(slot_palette) else 0
        entry = slot_palette[slot]
        for loop_index in polygon.loop_indices:
            vertex = mesh.loops[loop_index].vertex_index
            if polygon.area > dominant[vertex][0]:
                dominant[vertex] = (polygon.area, entry)
    vertex_palette = [entry if area >= 0 else 0 for area, entry in dominant]
    minimum = Vector((1e9, 1e9, 1e9))
    maximum = Vector((-1e9, -1e9, -1e9))
    for vertex in mesh.vertices:
        for axis in range(3):
            minimum[axis] = min(minimum[axis], vertex.co[axis])
            maximum[axis] = max(maximum[axis], vertex.co[axis])
    span = [max(1e-6, maximum[axis] - minimum[axis]) for axis in range(3)]
    # Area-weighted smooth normals; the collapse pass can leave loose
    # vertices with no normal at all, so they are dropped here.
    normals = [Vector((0.0, 0.0, 0.0)) for _ in range(len(mesh.vertices))]
    used = [False] * len(mesh.vertices)
    for polygon in mesh.polygons:
        contribution = polygon.normal * polygon.area
        for index in polygon.vertices:
            normals[index] += contribution
            used[index] = True
    remap = [-1] * len(mesh.vertices)
    kept = []
    for index, is_used in enumerate(used):
        if is_used:
            remap[index] = len(kept)
            kept.append(index)
    record = bytearray()
    for index in kept:
        vertex = mesh.vertices[index]
        for axis in range(3):
            value = (vertex.co[axis] - minimum[axis]) / span[axis]
            record += struct.pack("<H", max(0, min(65535, int(round(value * 65535)))))
        normal = normals[index]
        if normal.length < 1e-9:
            normal = Vector((0.0, 0.0, 1.0))
        else:
            normal = normal.normalized()
        for axis in range(3):
            record += struct.pack("<b", max(-127, min(127, int(round(normal[axis] * 127)))))
        record += struct.pack("<B", vertex_palette[index])
    indices = []
    dropped = 0
    for polygon in mesh.polygons:
        vertices = [remap[index] for index in polygon.vertices]
        if polygon.area < 1e-9:
            dropped += 1
            continue
        for i in range(1, len(vertices) - 1):
            indices += [vertices[0], vertices[i], vertices[i + 1]]
    if dropped:
        print("[%s] dropped %d degenerate faces" % (spec["id"], dropped))
    index_bytes = bytearray()
    for value in indices:
        index_bytes += struct.pack("<H", value)
    target_dir = os.path.join(out_dir, spec["id"])
    if not os.path.isdir(target_dir):
        os.makedirs(target_dir)
    with open(os.path.join(target_dir, "mesh.bin"), "wb") as handle:
        handle.write(record)
    with open(os.path.join(target_dir, "indices.bin"), "wb") as handle:
        handle.write(index_bytes)
    manifest = {
        "id": spec["id"],
        "name": spec["name"],
        "vertexCount": len(kept),
        "indexCount": len(indices),
        "triangleCount": len(indices) // 3,
        "sourceTriangles": source_tris,
        "sourceVertices": source_verts,
        "palette": ["#%02X%02X%02X" % colour for colour in palette],
        "materialColours": [
            {"material": slots[i].name if slots[i] else None,
             "colour": "#%02X%02X%02X" % tuple(palette[slot_palette[i]])}
            for i in range(len(slots))
        ],
        "bounds": {
            "min": [round(minimum[axis], 6) for axis in range(3)],
            "max": [round(maximum[axis], 6) for axis in range(3)],
        },
        "length": round(span[0], 4),
        "height": round(span[2], 4),
        "width": round(span[1], 4),
    }
    with open(os.path.join(target_dir, "manifest.json"), "w", encoding="utf-8") as handle:
        handle.write(json.dumps(manifest, ensure_ascii=False, indent=2))
    if REVIEW[0]:
        render_views(weapon, out_dir, spec, palette, slot_palette)
    print("[%s] parts %d source %d tris/%d verts -> %d tris/%d verts, %d palette"
          % (spec["id"], len(parts), source_tris, source_verts, len(indices) // 3,
             len(kept), len(palette)))
    return manifest


def render_views(weapon, out_dir, spec, palette, slot_palette):
    """Contact sheet of the decimated gun, lit and coloured like the game."""
    scene = bpy.context.scene
    mesh = weapon.data
    attribute = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    for polygon in mesh.polygons:
        colour = palette[slot_palette[polygon.material_index if polygon.material_index < len(slot_palette) else 0]]
        linear = tuple(srgb_to_linear(channel / 255.0) for channel in colour)
        for loop_index in polygon.loop_indices:
            attribute.data[loop_index].color = (linear[0], linear[1], linear[2], 1.0)
    material = bpy.data.materials.new("weapon_flat")
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    attribute_node = tree.nodes.new("ShaderNodeAttribute")
    attribute_node.attribute_name = "Col"
    tree.links.new(attribute_node.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = 0.62
    tree.links.new(shader.outputs["BSDF"], output.inputs["Surface"])
    mesh.materials.clear()
    mesh.materials.append(material)
    scene.render.engine = "CYCLES"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.render.resolution_x = 900
    scene.render.resolution_y = 560
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("review")
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    if background:
        background.inputs[0].default_value = (0.08, 0.085, 0.095, 1.0)
        background.inputs[1].default_value = 1.2
    scene.world = world
    for name, location, energy, size in (("key", (1.4, -1.6, 1.6), 45.0, 2.0),
                                        ("fill", (-1.8, 1.4, 0.6), 18.0, 2.4),
                                        ("rim", (-0.6, 0.4, 2.2), 30.0, 1.2)):
        light = bpy.data.lights.new(name, "AREA")
        light.energy = energy
        light.size = size
        light_object = bpy.data.objects.new(name, light)
        scene.collection.objects.link(light_object)
        light_object.location = location
        light_object.rotation_euler = (Vector((0, 0, 0)) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
    minimum = Vector((1e9, 1e9, 1e9))
    maximum = Vector((-1e9, -1e9, -1e9))
    for vertex in mesh.vertices:
        for axis in range(3):
            minimum[axis] = min(minimum[axis], vertex.co[axis])
            maximum[axis] = max(maximum[axis], vertex.co[axis])
    centre = (minimum + maximum) / 2.0
    length = max(0.2, maximum[0] - minimum[0])
    extent = max(length, maximum[2] - minimum[2], maximum[1] - minimum[1])
    camera_data = bpy.data.cameras.new("review")
    camera = bpy.data.objects.new("review", camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    views = {
        "side": (Vector((centre.x, centre.y - extent * 2.2, centre.z)), "ORTHO", extent * 1.3),
        "three-quarter": (Vector((centre.x + extent * 0.9, centre.y - extent * 4.0, centre.z + extent * 0.7)), "PERSP", None),
    }
    target = Vector((centre.x, centre.y, centre.z))
    review_dir = os.path.join(out_dir, "..", "review")
    if not os.path.isdir(review_dir):
        os.makedirs(review_dir)
    for view, (location, kind, ortho_scale) in views.items():
        camera.location = location
        camera.rotation_euler = (target - Vector(location)).to_track_quat("-Z", "Y").to_euler()
        camera_data.type = kind
        if kind == "ORTHO":
            camera_data.ortho_scale = ortho_scale
        else:
            camera_data.lens = 42.0
        scene.render.filepath = os.path.join(review_dir, spec["id"] + "-" + view + ".png")
        bpy.ops.render.render(write_still=True)
        print("[%s] rendered %s" % (spec["id"], scene.render.filepath))


def main():
    argv = sys.argv
    out_dir = os.path.join(HERE, "..", "..", "..", ".tmp", "weapons", "export")
    blend_root = os.environ.get("VILLA_WEAPON_BLEND_ROOT", "")
    if "--" in argv:
        extra = argv[argv.index("--") + 1:]
        for index, value in enumerate(extra):
            if value == "--out" and index + 1 < len(extra):
                out_dir = extra[index + 1]
            if value == "--blend-root" and index + 1 < len(extra):
                blend_root = extra[index + 1]
            if value == "--review":
                REVIEW[0] = True
    if not blend_root:
        raise RuntimeError("pass --blend-root <dir> (or set VILLA_WEAPON_BLEND_ROOT): the folder holding "
                           "ak47/blend/ak47.blend, mosin-nagant/blend/mosin_nagant.blend and mp5k/blend/mp5k.blend")
    blend_root = os.path.abspath(blend_root)
    out_dir = os.path.abspath(out_dir)
    if not os.path.isdir(out_dir):
        os.makedirs(out_dir)
    manifests = []
    for spec in GUNS:
        manifests.append(build_gun(spec, out_dir, blend_root))
        bpy.ops.wm.read_factory_settings(use_empty=True)
    with open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8") as handle:
        handle.write(json.dumps(manifests, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
