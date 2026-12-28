"""Measure an area-weighted colour and roughness reference on the approved exterior.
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

def pigment(slots):
    # Work on the in-memory node trees. No lighting, exposure or metallic
    # attenuation enters a Base Color sample. Leave mixed transparent
    # inserts to the game glass material.
    opaque = set()
    for label in slots:
        tree = bpy.data.materials[label].node_tree
        output = next(node for node in tree.nodes
                      if node.type == 'OUTPUT_MATERIAL' and node.is_active_output)
        source = output.inputs['Surface'].links[0].from_node
        if source.type != 'BSDF_PRINCIPLED':
            if source.type != 'MIX_SHADER' or label not in {'AUG_Mag_Polymer','P90_Mag_Smoke'}:
                raise ValueError('Unexpected shading path for ' + label)
            continue
        opaque.add(label)
        base = source.inputs['Base Color']
        node = tree.nodes.new('ShaderNodeEmission')
        if base.is_linked:
            tree.links.new(base.links[0].from_socket, node.inputs['Color'])
        else:
            node.inputs['Color'].default_value = base.default_value
        tree.links.new(node.outputs[0], output.inputs['Surface'])
    return opaque


def encode_colour(mesh, sample, slots, rows, key, opaque):
    import numpy as np
    n = len(mesh.loops)
    colour = np.zeros((n,4), np.float32)
    sample.data.foreach_get('color', colour.ravel())
    ids = np.zeros(n, np.int32)
    mesh.loops.foreach_get('vertex_index', ids)
    weights = np.array([p.area for p in mesh.polygons]).repeat(3)
    if len(weights) != n or not np.isfinite(colour).all():
        raise ValueError('Expected valid vertex samples')
    tone = colour[:,:3].clip(0,1).astype(np.float64)
    rgb = np.where(tone < .0031308, tone*12.92, 1.055*np.power(tone, 1/2.4)-.055)
    by_id = np.array([p.material_index for p in mesh.polygons], np.int32).repeat(3)
    result = {}
    for label, index in slots.items():
        if label not in opaque:
            continue
        m = (by_id==index) & (weights>0)
        group = rgb[m]
        mass = weights[m]
        if not mass.size:
            raise ValueError('No surface for ' + label)
        quantiles = []
        for channel in group.T:
            order = channel.argsort()
            rank = mass[order].cumsum()
            quantiles.append([int(round(255*channel[order[np.searchsorted(rank,p*rank[-1])]]))
                              for p in (.1,.5,.9)])
        result[label] = [list(values) for values in zip(*quantiles)]
    # Preserve the correspondence with the mesh exported by studio.py.
    # A point with several corners uses an area-weighted average.
    mean = np.stack([np.bincount(ids, weights*channel, minlength=len(mesh.vertices))
                     for channel in rgb.T], axis=1)
    area = np.bincount(ids, weights, minlength=len(mesh.vertices))
    mean = np.rint(255 * mean / np.maximum(1e-22, area[:,None])).clip(0,255).astype('u1')
    if len(mean) != sum(len(data)//6 for _, _, _, data, _ in rows):
        raise ValueError('Colour samples out of order')
    return result, mean.tobytes()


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
    mesh_bytes = (stage/f'{key}-2.json').read_bytes()
    rows = json.loads(mesh_bytes)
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

    # Copy the base node output into an emission pass only after
    # measuring the complete surface. The source project is never saved.
    opaque = pigment(slots)
    if 'FINISHED' not in bpy.ops.object.bake(type='EMIT', target='VERTEX_COLORS', use_clear=True):
        raise RuntimeError(name)
    colours, samples = encode_colour(mesh, sample, slots, rows, key, opaque)
    report = {
        'source': project['sourceHash'],
        'geometry': hashlib.sha256(mesh_bytes).hexdigest(),
        'samples': hashlib.sha256(samples).hexdigest(),
        'quantiles': colours,
    }
    print('Base', key, len(colours), len(samples), flush=True)
    (stage/f'{key}-base.json').write_text(json.dumps(report, indent=1), encoding='utf8')
    (stage/f'{key}-base.rgb').write_bytes(samples)


for key,project in projects.items():
    if 'project' in project and (not selection or key in selection): measure(key)
