"""Author the Carrick table's refined hard-surface meshes in Blender 4.x.

Run node scripts/export-table-outline.mjs first, then:
  blender -b --python scripts/author-table-blender.py -- --render-samples /tmp/snooker-review
The .blend is the editable source; table-asset.ts is its compact runtime export.
Collision outlines are read-only input. All bevels remove material inward.
"""
import bpy, bmesh, json, math, sys, hashlib
from pathlib import Path
from mathutils import Vector
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/table-source'
DATA = json.loads((OUT / 'collision-outlines.json').read_text())
W, H, R = DATA['W'], DATA['H'], DATA['R']
spec = DATA['table']
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for d in list(bpy.data.materials): bpy.data.materials.remove(d)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
scene.unit_settings.system = 'METRIC'
scene.unit_settings.length_unit = 'METERS'
source = bpy.data.collections.new('CARRICK authored runtime meshes'); scene.collection.children.link(source)
preview = bpy.data.collections.new('Preview only — cloth and studio'); scene.collection.children.link(preview)
materials = {}
for name, rgb, rough, metallic in [
    ('wood', (.286,.169,.122), .32, 0), ('rubber', (.105,.29,.125), .95, 0),
    ('leather', (.22,.12,.075), .64, 0), ('ebony', (.057,.042,.033), .48, 0),
    ('trim', (.31,.25,.15), .4, .45), ('net', (.48,.43,.31), 1, 0),
    ('cloth', (.095,.29,.12), 1, 0), ('liner', (.013,.017,.012), 1, 0)]:
    rgb=tuple(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in rgb)
    m=bpy.data.materials.new(name); m.diffuse_color=(*rgb,1); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metallic
    materials[name]=m

def move_collection(obj, collection):
    for c in list(obj.users_collection): c.objects.unlink(obj)
    collection.objects.link(obj)

def leather_blank(name, points, bottom, top):
    # Blender XY = game XY, Blender Z = height above the baize.
    points=[(p['x']-W/2,p['y']-H/2) for p in points]
    if math.dist(points[0],points[-1]) < 1e-7: points.pop()
    # Ensure consistent outward normals even for mirrored authoritative outlines.
    area=sum(a[0]*points[(i+1)%len(points)][1]-points[(i+1)%len(points)][0]*a[1] for i,a in enumerate(points))
    if area<0: points.reverse()
    n=len(points); verts=[(x,y,z) for z in (bottom,top) for x,y in points]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new(name); mesh.from_pydata(verts,[],faces); mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    source.objects.link(obj)
    mesh.materials.append(materials['leather'])
    obj['runtimeMaterial']='leather'
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    return obj

def rounded_box(name, size, center, material, radius=.004, segments=3):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    obj=bpy.context.object; obj.name=name; obj.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    move_collection(obj,source); obj.data.materials.append(materials[material]); obj['runtimeMaterial']=material
    bevel=obj.modifiers.new('Hand-finished edge radius','BEVEL'); bevel.width=radius; bevel.segments=segments
    for p in obj.data.polygons: p.use_smooth=True
    normal=obj.modifiers.new('Area-weighted highlight normals','WEIGHTED_NORMAL'); normal.keep_sharp=True; normal.weight=40
    return obj

# Build one corner and one middle first. Repeated pockets use the exact mirrored
# input polygons, so each remains registered to its own unchanged fall zone.
for i in [0,1,2,3,4,5]:
    obj=leather_blank(f'pocket-leather-{i}',DATA['caps'][i],-.004,spec['railTop'])
    # A flared throat clears the active ball sphere before capture. The base
    # remains registered to the original slate well; only upper leather retreats.
    p=DATA['pockets'][i]
    # Roll the broad outside perimeter before the throat cut. Do not bevel
    # every tiny boolean edge: those produce slivers, not useful detail.
    bm=bmesh.new();bm.from_mesh(obj.data)
    edges=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z)<1e-7 and all(math.hypot(v.co.x-(p['x']-W/2),v.co.y-(p['y']-H/2))>.099 for v in e.verts)]
    bmesh.ops.bevel(bm,geom=edges,offset=.0045,segments=4,affect='EDGES',clamp_overlap=True,miter_outer='SHARP',miter_inner='SHARP')
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free()
    radii=spec[p['kind']]['leather']
    verts=[]; faces=[]; count=72
    for z,radius in radii:
        verts += [(p['x']-W/2+math.cos(k*math.tau/count)*radius,p['y']-H/2+math.sin(k*math.tau/count)*radius,z) for k in range(count)]
    for band in range(len(radii)-1):
        for k in range(count):faces.append((band*count+k,band*count+(k+1)%count,(band+1)*count+(k+1)%count,(band+1)*count+k))
    faces += [tuple(reversed(range(count))),tuple(range((len(radii)-1)*count,len(radii)*count))]
    cutmesh=bpy.data.meshes.new(f'Throat clearance {i}');cutmesh.from_pydata(verts,[],faces);cutmesh.update()
    cutter=bpy.data.objects.new(f'Throat clearance {i}',cutmesh);preview.objects.link(cutter)
    cut=obj.modifiers.new('Ball-safe flared leather throat','BOOLEAN');cut.operation='DIFFERENCE';cut.solver='EXACT';cut.object=cutter
    # Apply before beveling so the saved editable mesh has a clean coherent lip.
    bpy.context.view_layer.objects.active=obj;obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(cutter,do_unlink=True)
    bm=bmesh.new();bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000015)
    bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=.000015)
    bmesh.ops.dissolve_limit(bm,angle_limit=.008,verts=list(bm.verts),edges=list(bm.edges),use_dissolve_boundaries=False)
    # The forward leather returns follow the lowered cloth wrap. Keep the
    # broad exterior and timber junction untouched instead of leaving a 44 mm
    # knife-edge beside a 29 mm shoulder.
    inward=Vector((p['axis']['x'],p['axis']['y'],0))
    center=Vector((p['x']-W/2,p['y']-H/2,0))
    for distance in (.008,.024,.043):
        bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.0000001,plane_co=center+inward*distance,plane_no=inward,clear_outer=False,clear_inner=False)
    for vertex in bm.verts:
        if vertex.co.z<=R: continue
        delta=vertex.co-center; facing=delta.dot(inward)
        q=max(0,min(1,(facing-.008)/.035)); front=q*q*(3-2*q)
        distance=math.hypot(delta.x,delta.y)
        t=max(0,min(1,(distance-p['well']-.012)/.058)); ease=t*t*(3-2*t)
        factor=1-front*(1-(.06+.94*ease))
        vertex.co.z=R+(vertex.co.z-R)*factor
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free()
    for polygon in obj.data.polygons: polygon.use_smooth=True
    normal=obj.modifiers.new('Leather broad-face normals','WEIGHTED_NORMAL');normal.keep_sharp=True;normal.weight=40
    obj['authoringNotes']='Inward 4.5 mm rolled leather edge. Shared well and jaw footprint unchanged.'
# Loft the rubber one station at a time. Blender's global clamp_overlap
# otherwise shrinks even the straight shoulder to the shortest jaw edge.
for i, section in enumerate(DATA['shoulders']):
    xy = [Vector((p['x']-W/2, p['y']-H/2)) for p in section]
    n = len(xy)
    if sum(a.cross(xy[(j+1)%n]) for j,a in enumerate(xy)) < 0:
        xy.reverse()
        section = list(reversed(section))
    offsets = []
    for j, a in enumerate(xy):
        before = (a-xy[j-1]).normalized()
        after = (xy[(j+1)%n]-a).normalized()
        direction = (before+after)/(1+before.dot(after))
        offsets.append(Vector((-direction.y,direction.x))*section[j]['radius'])
    verts = [(a.x,a.y,spec['rubberBottom']) for a in xy]
    faces = [tuple(reversed(range(n)))]
    steps = 8
    for row in range(steps+1):
        angle = math.pi/2 * row/steps
        ring = [a+offset*(1-math.cos(angle)) for a,offset in zip(xy,offsets)]
        for j,a in enumerate(ring):
            k=(j+1)%n
            if (ring[k]-a).dot(xy[k]-xy[j]) <= 0:
                raise ValueError(f'Inverted section on cushion {i} at {j}')
            verts.append((a.x,a.y,R + section[j]['radius']*math.sin(angle)))
            faces.append((row*n+j,row*n+k,(row+1)*n+k,(row+1)*n+j))
    faces.append(tuple(range((steps+1)*n,(steps+2)*n)))
    mesh=bpy.data.meshes.new(f'cushion-{i}')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(mesh.name,mesh)
    source.objects.link(obj)
    mesh.materials.append(materials['rubber'])
    obj['runtimeMaterial']='rubber'
    obj['authoringNotes']='Cloth nose at the ball centre. Graduated shoulder radius to the pocket returns.'
    # Triangulate after adding intermediate cuts so the non-planar cap
    # stays at the full height across the centre of the rail.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    for p in section:
        if p['radius'] < spec['shoulderRadius']-.000001: continue
        co=(p['x']-W/2,p['y']-H/2,0)
        no=(1,0,0) if i<4 else (0,1,0)
        bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=1e-6,plane_co=co,plane_no=no)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    for face in mesh.polygons: face.use_smooth=face.normal.z > -.01

# Six real timber assemblies. Beveled broad flats, a restrained reveal below
# the top board, and a subtle apron moulding replace dense rounded primitives.
board = spec['railWidth'] - .083/2
board_z = spec['railTop'] - .062/2
for side in (-1,1):
    for half in (-1,1):
        tag=f'long-{side}-{half}'; length=W/2-.123; x=half*(W/4+.013); y=side*(H/2+board)
        rounded_box(f'rail-{tag}',(length,.083,.062),(x,y,board_z),'wood',.006,3)
        rounded_box(f'rail-reveal-{tag}',(length-.008,.078,.006),(x,y,-.019),'ebony',.0015,2)
        ax=half*(W/4+.002); ay=side*(H/2+.061); al=W/2-.16
        rounded_box(f'apron-{tag}',(al,.073,.235),(ax,ay,-.205),'wood',.006,3)
        rounded_box(f'apron-moulding-{tag}',(al-.008,.079,.012),(ax,ay,-.114),'wood',.003,2)
        rounded_box(f'apron-inlay-{tag}',(al-.01,.076,.0028),(ax,ay,-.287),'trim',.0007,2)
    tag=f'end-{side}'; x=side*(W/2+board)
    rounded_box(f'rail-{tag}',(.083,H-.12,.062),(x,0,board_z),'wood',.006,3)
    rounded_box(f'rail-reveal-{tag}',(.078,H-.128,.006),(x,0,-.019),'ebony',.0015,2)
    ax=side*(W/2+.061)
    rounded_box(f'apron-{tag}',(.073,H-.14,.235),(ax,0,-.205),'wood',.006,3)
    rounded_box(f'apron-moulding-{tag}',(.079,H-.148,.012),(ax,0,-.114),'wood',.003,2)
    rounded_box(f'apron-inlay-{tag}',(.076,H-.15,.0028),(ax,0,-.287),'trim',.0007,2)

# Real editable curve strands: exported as depth-tested polylines, not thousands
# of nearly invisible tube triangles. Subtle diamond cells, gently belled mouth.
strands=[]
for pocket,p in enumerate(DATA['pockets']):
    cx,cy=p['x']-W/2,p['y']-H/2
    for strand in range(16):
        for handed in (-1,1):
            pts=[]
            for k in range(17):
                t=k/16; a=strand*math.tau/16+handed*t*2.5
                radius=p['well']*(.97-.32*math.sin(t*math.pi/2))
                pts.append((cx+math.cos(a)*radius,cy+math.sin(a)*radius,-.077-.214*t))
            name=f'pocket-net-{pocket}-{strand}-{handed}'
            curve=bpy.data.curves.new(name,'CURVE'); curve.dimensions='3D'; curve.resolution_u=1
            curve.bevel_depth=.00055; curve.bevel_resolution=0
            spline=curve.splines.new('POLY'); spline.points.add(len(pts)-1)
            for point,co in zip(spline.points,pts): point.co=(*co,1)
            obj=bpy.data.objects.new(name,curve); source.objects.link(obj); obj.data.materials.append(materials['net'])
            obj['runtimePolyline']=True; obj['runtimeMaterial']='net'; strands.append(obj)

# An honest preview of the same bed and recessed wells, excluded from export.
curve=bpy.data.curves.new('Preview baize with six wells','CURVE');curve.dimensions='2D';curve.fill_mode='BOTH';curve.resolution_u=1
outer=[(-W/2-.145,-H/2-.145),(W/2+.145,-H/2-.145),(W/2+.145,H/2+.145),(-W/2-.145,H/2+.145)]
for points in [outer]+[[(p['x']-W/2+math.cos(-a*math.tau/96)*p['well'],p['y']-H/2+math.sin(-a*math.tau/96)*p['well']) for a in range(96)] for p in DATA['pockets']]:
    sp=curve.splines.new('POLY'); sp.points.add(len(points)-1);sp.use_cyclic_u=True
    for point,(x,y) in zip(sp.points,points):point.co=(x,y,0,1)
obj=bpy.data.objects.new('Preview cloth — runtime retains procedural bed',curve);preview.objects.link(obj);obj.data.materials.append(materials['cloth'])
for i,p in enumerate(DATA['pockets']):
    bpy.ops.mesh.primitive_cone_add(vertices=72,radius1=p['well']*spec[p['kind']]['linerRatio'],radius2=p['well'],depth=spec[p['kind']]['linerDepth'],end_fill_type='NOTHING',location=(p['x']-W/2,p['y']-H/2,-spec[p['kind']]['linerDepth']/2))
    obj=bpy.context.object;obj.name=f'Preview recessed well {i}';move_collection(obj,preview);obj.data.materials.append(materials['liner'])
    bpy.ops.mesh.primitive_cylinder_add(vertices=72,radius=p['well']*.9,depth=.001,location=(p['x']-W/2,p['y']-H/2,.003-spec[p['kind']]['linerDepth']))
    obj=bpy.context.object;obj.name=f'Preview pocket bottom {i}';move_collection(obj,preview);obj.data.materials.append(materials['liner'])

# Export evaluated Blender meshes, preserving authored split normals and UVs.
# A 5-decimal metre coordinate gives 0.01 mm precision; normal UVs use 5 decimals.
bpy.context.view_layer.update()
meshes=[]; total_triangles=0
for obj in source.objects:
    if obj.type!='MESH': continue
    ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get()); mesh=ev.to_mesh();mesh.calc_loop_triangles()
    vertices=[]; normals=[]; uvs=[]; indices=[]; lookup={}
    material=obj['runtimeMaterial']
    for tri in mesh.loop_triangles:
        tri_ids=[]
        for loop_index in tri.loops:
            loop=mesh.loops[loop_index]; point=obj.matrix_world @ mesh.vertices[loop.vertex_index].co
            normal=obj.matrix_world.to_3x3() @ mesh.corner_normals[loop_index].vector
            normal.normalize()
            # Planar grain mapping is stable in metres, with broad longitudinal
            # wood grain. Vertical side faces use height as their cross-grain UV.
            if abs(normal.z)>.6: uv=(point.y/1.4,point.x/.22) if '-end-' in obj.name else (point.x/1.4,point.y/.22)
            elif abs(normal.x)>.6: uv=(point.y/1.4,point.z/.22)
            else: uv=(point.x/1.4,point.z/.22)
            if material in ('leather','rubber'): uv=(point.x,point.y+point.z*.4)
            pos=tuple(round(x,5) for x in (point.x,point.z,point.y));nor=tuple(round(x,5) for x in (normal.x,normal.z,normal.y));uv=tuple(round(x,5) for x in uv)
            key=pos+nor+uv
            if key not in lookup:
                lookup[key]=len(vertices)//3;vertices.extend(pos);normals.extend(nor);uvs.extend(uv)
            tri_ids.append(lookup[key])
        # XY Z-up -> XZ Y-up changes handedness, so reverse winding once.
        a,b,c=(Vector(vertices[k*3:k*3+3]) for k in tri_ids)
        if (b-a).cross(c-a).length>.0000000002: indices.extend([tri_ids[0],tri_ids[2],tri_ids[1]])
    meshes.append(dict(name=obj.name,material=material,position=vertices,normal=normals,uv=uvs,index=indices))
    total_triangles+=len(indices)//3;ev.to_mesh_clear()
lines=[]
for obj in strands:
    lines.append([round(c,5) for point in obj.data.splines[0].points for c in (point.co.x,point.co.z,point.co.y)])
result=dict(meshes=meshes,nets=lines)
header='// Generated from assets/table-source/carrick-table.blend by scripts/author-table-blender.py.\n// Units: metres. Authoritative engine footprints are never modified. Do not hand-edit.\n'
types='export type AuthoredTableMesh = { name: string; material: string; position: number[]; normal: number[]; uv: number[]; index: number[] };\n'
(ROOT/'src/table-asset.ts').write_text(header+types+'export const TABLE_ASSET: { meshes: AuthoredTableMesh[]; nets: number[][] } = '+json.dumps(result,separators=(',',':'))+';\n')
manifest=dict(source='carrick-table.blend',blender=bpy.app.version_string,inputHashes=DATA['hashes'],meshCount=len(meshes),triangles=total_triangles,netStrands=len(lines),netVertices=sum(len(x)//3 for x in lines),contactHeight=R,geometryPrecisionMetres=.00001)

# Neutral product-review studio for inspectable saved samples.
world=bpy.data.worlds.new('Neutral review studio');scene.world=world;world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(.18,.20,.21,1);world.node_tree.nodes['Background'].inputs[1].default_value=.5
for name, loc, power, size in [('Key',(0,0,3),450,4),('Fill',(-3,-3,2),180,3)]:
    light=bpy.data.lights.new(name,'AREA');light.energy=power;light.shape='DISK';light.size=size
    obj=bpy.data.objects.new(name,light);preview.objects.link(obj);obj.location=loc
    obj.rotation_euler=(Vector((0,0,0))-obj.location).to_track_quat('-Z','Y').to_euler()
camera=bpy.data.cameras.new('Pocket sample camera');obj=bpy.data.objects.new('Pocket sample camera',camera);preview.objects.link(obj);scene.camera=obj
scene.render.engine='CYCLES';scene.cycles.samples=32;scene.cycles.use_denoising=False
scene.render.resolution_x=1000;scene.render.resolution_y=800;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG'

def camera_to(target,offset,scale):
    obj.location=Vector(target)+Vector(offset);obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler();camera.type='ORTHO';camera.ortho_scale=scale
camera_to((-W/2-.01,-H/2-.01,-.005),(-.35,-.5,.62),.54)
scene['sourceFootprints']=json.dumps(DATA['hashes']);scene['runtimeExport']='src/table-asset.ts'
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'carrick-table.blend'))
manifest['runtimeExportSha256']=hashlib.sha256((ROOT/'src/table-asset.ts').read_bytes()).hexdigest()
manifest['sourceBlendSha256']=hashlib.sha256((OUT/'carrick-table.blend').read_bytes()).hexdigest()
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('CARRICK_TABLE_EXPORT',json.dumps(manifest))
if '--render-samples' in sys.argv:
    samples=Path(sys.argv[sys.argv.index('--render-samples') + 1])
    samples.mkdir(exist_ok=True,parents=True)
    for name,target,offset,scale in [('sample-corner',(-W/2-.01,-H/2-.01,-.005),(-.35,-.5,.62),.54),('sample-middle',(0,-H/2-.06,-.02),(-.16,-.5,.6),.53)]:
        camera_to(target,offset,scale);scene.render.filepath=str(samples/(name+'.png'));bpy.ops.render.render(write_still=True)
