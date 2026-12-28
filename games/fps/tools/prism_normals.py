"""Blender 5.2 offline normal pass. No scene, materials or rig imported."""
from pathlib import Path
import json
import math
import sys

import bmesh
import bpy
from mathutils import Vector


def generate(part, detail):
    name, points, faces = part
    grid = (8192 if detail else 4096) / 1000
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    editor = bmesh.new()
    editor.from_mesh(mesh)
    bmesh.ops.remove_doubles(editor, verts=list(editor.verts), dist=.0001)
    bmesh.ops.recalc_face_normals(editor, faces=list(editor.faces))
    editor.normal_update()
    # The CAD tessellator can fan a flat cap from a tiny arc. Join only
    # coplanar edges and re-triangulate after snapping to the display grid.
    bmesh.ops.dissolve_limit(editor, angle_limit=.0007,
                             edges=list(editor.edges), verts=list(editor.verts))
    editor.normal_update()
    original = [(f, f.normal.copy()) for f in editor.faces]
    for vertex in editor.verts:
        vertex.co = Vector([math.floor(x * grid + .5) / grid for x in vertex.co])
    editor.normal_update()
    if any(f.calc_area() <= 1e-8 or normal.dot(f.normal) <= 0 for f, normal in original):
        raise ValueError(f"Fold on {name} at LOD {detail + 1}")
    bmesh.ops.remove_doubles(editor, verts=list(editor.verts), dist=.0001)
    bmesh.ops.triangulate(editor, faces=list(editor.faces),
                          quad_method='BEAUTY', ngon_method='BEAUTY')
    editor.normal_update()
    # Straight boundary runs keep their original side-wall vertices.
    # Flip the longest diagonal of any zero-area triangulation on a run.
    for _ in range(32):
        flat = next((f for f in editor.faces if f.calc_area() <= 1e-8), None)
        if flat is None:
            break
        diagonal = max(flat.edges, key=lambda e: e.calc_length())
        if not bmesh.utils.edge_rotate(diagonal, False):
            break
        editor.normal_update()
    if any(f.calc_area() <= 1e-8 for f in editor.faces):
        raise ValueError(f"Degenerate cap on {name}")
    for edge in editor.edges:
        edge.smooth = edge.is_manifold and edge.calc_face_angle() < math.radians(38)
    for face in editor.faces:
        face.smooth = True
    if not all(edge.is_manifold for edge in editor.edges):
        raise ValueError("Unsealed decorative mesh " + name)
    editor.to_mesh(mesh)
    editor.free()
    mesh.update()
    vertices, normals, triangles, keys = [], [], [], {}
    for poly in mesh.polygons:
        out = []
        for index in poly.loop_indices:
            loop = mesh.loops[index]
            normal = mesh.corner_normals[index].vector
            assert abs(normal.length - 1) < .001
            normal_key = tuple(round(u, 5) for u in normal)
            key = (loop.vertex_index, normal_key)
            if key not in keys:
                keys[key] = len(vertices)
                vertices.append(list(mesh.vertices[loop.vertex_index].co))
                normals.append(normal_key)
            out.append(keys[key])
        assert len(out) == 3
        triangles.append(out)
    bpy.data.meshes.remove(mesh)
    return name, vertices, triangles, normals


source, dest = [Path(s) for s in sys.argv[sys.argv.index("--") + 1:]]
raw = json.loads(source.read_text(encoding="utf-8"))
result = [[generate(part, index) for part in level] for index, level in enumerate(raw)]
for level in result:
    print(source.stem, sum(len(part[1]) for part in level), "verts",
          sum(len(part[2]) for part in level), "tris")
dest.write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
