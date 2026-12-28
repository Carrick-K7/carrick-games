"""Extract exterior game meshes from the owner's Blender projects.

Run in a background instance with --disable-autoexec. No source script runs,
no Blender file is saved and no project paths are included in the game.
"""
import bpy
import bmesh
import hashlib
import json
import re
import sys
from pathlib import Path

source, destination, *only = sys.argv[sys.argv.index('--')+1:]
out = Path(destination)
out.mkdir(exist_ok=True, parents=True)
# AK and Mosin use the approved textured deliveries in this directory.
manifest = json.loads(Path(__file__).with_name('originals.json').read_text(encoding='utf-8'))
projects = {int(key): row['project'] for key, row in manifest.items() if 'project' in row}

# Discard the photo studio, cutaway props and hidden internals. Assign
# the remaining visible pieces to the game's existing animation channels.
skip = re.compile(
    'CamPin|Mainspring|BarrelExtension|Backdrop|Target_|Spring|FiringPin|Sear|Recoil|'
    'Follower|BagRound|^Round|^Void_|HammerPin|Piston|GuideRod|Rod_[RL]|^FCG_|'
    'Magazine_Cartridge|^Buffer_Mesh|^Disconnector|^CockingPiece|^LinkRod|'
    '^Hammer_Body|^GasTube|^Trigger_Bar|^PullRod'
)

def channel(key, name):
    if skip.search(name):
        return None
    if name in ('Trigger', 'Trigger.001', 'TriggerBlade', 'Trigger_Mesh', 'Trigger_Blade'):
        return 'trigger'
    if key == 1 and name.startswith('Drum'):
        return 'drum'
    if key == 3 and name.startswith('Floorplate'):
        return 'pack'
    if key == 6 and name == 'ClipLatch':
        return 'pack'
    if key == 20:
        if name.startswith(('TopCover','CoverParts','Rail')):
            return 'lid'
        if name.startswith(('Box','AmmoBag','Bag')):
            return 'pack'
    if name.startswith(('Magazine','MagLip','MagRib','MagFloor','Mag_Front','Turntable')):
        return 'pack'
    if 13 <= key <= 19 and (name.startswith(('ChargingHandle','Cocking_','CockKnob','CockStem','CockRail')) or name in ('Handle','HandleBase')):
        return 'handle'
    if name.startswith(('BoltCarrier','BoltBody','BoltHandle','BoltKnob','Bolt_Mesh','Bolt_Body','BoltHead','OpRod','Carrier_Body')) or name in ('Bolt','Carrier'):
        return 'action'
    if key == 17 and name.startswith(('Sight_Lens','Sight_Reticle')):
        return None
    if name.startswith(('Scope','Lens_')) or key == 17 and name.startswith(('Hood','Sight_','Screw_Hood','Boss_')):
        return 'factoryLens'
    if name.startswith(('FrontSight','RearSight','Pin_FrontSight','CH_','Sight','Aperture','Windage','Elevation','FSB')):
        return 'irons'
    if name.startswith(('Muzzle','FlashHider','FlashCollar','ThreadProtector','Bore')):
        return 'cap'
    if name.startswith(('Foregrip','HandStop')):
        return 'handstop'
    if name.startswith('Bipod'):
        if name.endswith(('_L_Mesh','_L')): return 'footL'
        if name.endswith(('_R_Mesh','_R')): return 'footR'
        return 'support'
    return 'body'

def compact_ratio(key, name, joint, mesh):
    n = len(mesh.loop_triangles)
    if n < 1: return 0
    if re.search('Mark|Text|Stipple|Screw|_Hex|^Pin|Serr|Emblem|Sling|^Slot|Check|Knurl|Rivet|Safety_Rib|BagSnap|BagStrap|ButtPad_Rib|^Rcv|^Rib|Logo|Banner|MagRib|Serial|Lanyard',name):
        return 0
    max_size = max(max(v.co[i] for v in mesh.vertices) - min(v.co[i] for v in mesh.vertices) for i in range(3))
    if max_size < .014 and joint not in ('trigger','action','pack','handle'): return 0
    lower = 32 if max_size > .078 else 12
    bias = .042 if max_size > .085 else .033
    if joint in ('trigger','cap'): lower = 20
    if name in ('Frame','Receiver','Magazine_Mesh','Magazine_Body','Stock_Mesh','Handguard','Upper','Lower','GripStrap','st_body'):
        lower = 118
        bias = max(.09, bias)
    if name in ('TriggerGuard', 'Grip', 'UpperCover','FrontSightHood','LowerHandguard','CH_Housing','Barrel','Magazine'):
        lower = 64
    if key == 3 and name in ('Frame','Receiver','GripStrap'): lower = 420
    if key == 14 and name == 'Barrel': bias = .18
    if key == 14 and name == 'Stock_Mesh': bias = .19
    if name in ('Scope_Body','Scope_Tube','Scope_Eyecup','MuzzleDevice'): lower = 196
    if name == 'EndPlate': return 0
    if name.startswith(('Sight_Frame','Sight_Hood','HeatShield')): bias = .031
    if name in ('FrontSightPost','FrontSight_Post','SightNotch'): return 1
    return min(1, max(lower / n, bias))

def flat_mesh(o, dg):
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    mesh.transform(o.matrix_world)
    if o.matrix_world.to_3x3().determinant() < 0: mesh.flip_normals()
    mesh.update()
    return mesh

def encode(data, name, joint, mesh):
    mesh.calc_loop_triangles()
    normals = mesh.corner_normals
    vs = mesh.vertices
    buckets = {}
    for f in mesh.loop_triangles:
        m = mesh.materials[f.material_index] if mesh.materials else None
        label = m.name if m else 'Steel_Dark'
        # Ignore labelling and hidden faces assigned to the studio.
        if 'Backdrop' in label: continue
        vertices, indices, cache = buckets.setdefault(label, ([], [], {}))
        for i, j in zip(f.vertices, f.loops):
            pos = vs[i].co
            norm = normals[j].vector
            k = tuple(round(t * 1000000) for t in pos) + tuple(round(t * 127) for t in norm)
            if k not in cache:
                cache[k] = len(vertices)//6
                vertices.extend(k)
            indices.append(cache[k])
    for label,(v,i,_) in buckets.items():
        if i: data.append([name, joint, label, v, i])

def extract(key, folder):
    f = Path(source)/folder/'blend'/(folder.replace('-', '_')+'.blend')
    signature = hashlib.sha256(f.read_bytes()).hexdigest()
    if signature != manifest[str(key)]['sourceHash']:
        raise ValueError('Unregistered Blender project ' + folder)
    bpy.ops.wm.open_mainfile(filepath=str(f), load_ui=False, use_scripts=False)
    if bpy.data.libraries:
        raise ValueError('A self-contained source is required')
    dg = bpy.context.evaluated_depsgraph_get()
    high, low, pending = [], [], []
    for o in list(bpy.context.scene.objects):
        if o.hide_render or o.type not in {'MESH','CURVE','SURFACE','FONT'}: continue
        name = re.sub('^(M1G|QBZ|QBU|QJ|C96|MP5K|P90|AUG|M4)_', '', o.name)
        joint = channel(key, name)
        if not joint: continue
        mesh = flat_mesh(o, dg)
        if not mesh.polygons: continue
        encode(high,name,joint,mesh)
        fraction = compact_ratio(key,name,joint,mesh)
        if fraction: pending.append((name,joint,mesh,fraction))
    scene = bpy.context.scene
    items = []
    for name,joint,mesh,fraction in pending:
        # Join duplicated edges left by split hard normals and UV seams.
        # Preserve the high model's original normals in the portrait.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00008)
        bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=.00005)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj = bpy.data.objects.new('Preview_'+name,mesh)
        scene.collection.objects.link(obj)
        # Blender leaves three-face trim unchanged and warns if the
        # decimator is attached after welding has reduced it this far.
        if fraction < 1 and len(mesh.polygons) > 3:
            mod = obj.modifiers.new('Field LOD','DECIMATE')
            mod.ratio = fraction
            mod.use_collapse_triangulate = True
        items.append((name,joint,obj))
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for name,joint,o in items:
        ev = o.evaluated_get(dg)
        mesh = ev.to_mesh()
        # Re-establish hard edges on decimated panels, avoiding the former
        # studio normals stretching diagonally across a large flat surface.
        mesh.set_sharp_from_angle(angle=.83)
        encode(low,name,joint,mesh)
        ev.to_mesh_clear()
    stats = dict(project=folder, sourceHash=signature,
                 detail=sum(len(q[-1])//3 for q in high), field=sum(len(q[-1])//3 for q in low))
    print('Carrick',key,folder,stats['detail'],stats['field'],flush=True)
    for suffix,data in (('1',low),('2',high),('source',stats)):
        (out/f'{key}-{suffix}.json').write_text(json.dumps(data,separators=(',',':')), encoding='utf-8')

for key, folder in projects.items():
    if not only or str(key) in only: extract(key,folder)
