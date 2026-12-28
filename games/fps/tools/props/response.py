"""Measure an area-weighted roughness reference on the approved exterior.
Run offline in Blender after studio.py. Never edits or saves the sources.
"""
import bpy
import hashlib
import json
import math
import sys
from pathlib import Path

library, folder, *selection = sys.argv[sys.argv.index('--')+1:]
manifest = Path(__file__).with_name('originals.json')
stage = Path(folder)
projects = json.loads(manifest.read_text(encoding='utf8'))

def measure(key):
    project = projects[key]
    name = project['project']
    path = Path(library)/name/'blend'/(name.replace('-', '_')+'.blend')
    if hashlib.sha256(path.read_bytes()).hexdigest() != project['sourceHash']:
        raise ValueError('Unexpected original for ' + name)
    extracted = json.loads((stage/f'{key}-source.json').read_text(encoding='utf8'))
    if extracted['sourceHash'] != project['sourceHash']:
        raise ValueError('Mismatched exterior for ' + name)
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    if bpy.data.libraries:
        raise ValueError('A self-contained source is required')
    scene = bpy.context.scene
    for obj in list(scene.objects):
        obj.select_set(False)
        obj.hide_render = True
    rows = json.loads((stage/f'{key}-2.json').read_text(encoding='utf8'))
    # Match studio.py's world-space meshes. Keep shared vertices within each
    # patch and evaluate the actual shader, including dirt in occluded areas.
    # These are reference percentiles, independent of game lights or cameras.
    vertices, faces, materials = [], [], []
    slots = {}
    for _, _, label, data, indices in rows:
        index = slots.setdefault(label, len(slots))
        first = len(vertices)
        vertices.extend(tuple(t/1e6 for t in data[i:i+3]) for i in range(0,len(data),6))
        faces.extend([first+i for i in indices[j:j+3]] for j in range(0,len(indices),3))
        materials.extend([index]*(len(indices)//3))
    mesh = bpy.data.meshes.new('Reference')
    mesh.from_pydata(vertices, [], faces)
    for label in slots:
        mesh.materials.append(bpy.data.materials[label])
    mesh.polygons.foreach_set('material_index',materials)
    sample = mesh.color_attributes.new('Measurement','FLOAT_COLOR','CORNER')
    mesh.color_attributes.active_color = sample
    obj = bpy.data.objects.new('Surface audit', mesh)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.seed = 31
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.render.bake.use_selected_to_active = False
    if 'FINISHED' not in bpy.ops.object.bake(type='ROUGHNESS', target='VERTEX_COLORS', use_clear=True):
        raise RuntimeError(name)
    bins = [[] for label in slots]
    for poly in mesh.polygons:
        if poly.area > 0:
            for i in poly.loop_indices:
                v = sample.data[i].color[0]
                if not math.isfinite(v) or not 0 <= v <= 1: raise ValueError('invalid roughness')
                bins[poly.material_index].append((v, poly.area/3))
    result = {}
    for label,index in slots.items():
        pairs = sorted(bins[index])
        total = sum(w for _,w in pairs)
        def percentile(p):
            cumulative = 0
            for v,w in pairs:
                cumulative += w
                if cumulative >= p*total: return round(v,4)
        if total <= 0: raise ValueError(label)
        result[label] = [percentile(p) for p in (.1,.5,.9)]
    print('Exterior',key,len(result),'materials',flush=True)
    (stage/f'{key}-roughness.json').write_text(json.dumps(result,indent=1), encoding='utf8')

for key,project in projects.items():
    if 'project' in project and (not selection or key in selection): measure(key)
