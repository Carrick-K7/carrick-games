"""Read the two owner-supplied Blender exports. Executed offline in Blender."""
import bpy, bmesh, sys, json, struct, hashlib
from mathutils import Vector, Matrix
from math import pi
from pathlib import Path

ROOT=Path(__file__).resolve().parent
dest=Path(sys.argv[-1])
approved=json.loads((ROOT/'originals.json').read_text(encoding='utf8'))
write_atlas='--write-atlas' in sys.argv[sys.argv.index('--')+1:-1]
# Keep the original JPEG bytes. Re-encoding an atlas can bleed between UV islands.
def textures(src,tag):
    b=src.read_bytes()
    length=struct.unpack_from('<I',b,12)[0]
    doc=json.loads(b[20:20+length])
    for item in doc['images']:
        assert item['mimeType']=='image/jpeg'
        view=doc['bufferViews'][item['bufferView']]
        k=28+length+view.get('byteOffset',0)
        name={'Normal':'n','BaseColor':'base','ORM':'orm'}[item['name'].split('_')[-1]]
        file=ROOT.parent.parent/'dist'/'art'/f'{tag}-{name}.jpg'
        pixels=b[k:k+view['byteLength']]
        if write_atlas:
            file.write_bytes(pixels)
        elif file.read_bytes()!=pixels:
            raise ValueError('Stale atlas '+file.name)

def seat_cartridge(o):
    # The original stack is vertical in the GLB. Keep one complete, visible
    # cartridge rather than slicing through overlapping hidden components.
    mesh=bmesh.new()
    mesh.from_mesh(o.data)
    bmesh.ops.remove_doubles(mesh,verts=list(mesh.verts),dist=1e-7)
    peak=max(mesh.verts,key=lambda v:v.co.z)
    keep={peak}
    queue=[peak]
    while queue:
        v=queue.pop()
        for e in v.link_edges:
            other=e.other_vert(v)
            if other not in keep:
                keep.add(other)
                queue.append(other)
    assert 30<len(keep)<600
    bmesh.ops.delete(mesh,geom=[v for v in mesh.verts if v not in keep],context='VERTS')
    rot=Matrix.Rotation(pi/2+.058,3,'Y')
    for v in mesh.verts:
        v.co=rot@(v.co-Vector((.17983,0,-.02055)))+Vector((.1823,0,-.0106))
    mesh.to_mesh(o.data)
    mesh.free()
    o.data.update()

def export(o,level):
    # Decimate in object space, then sample per-loop UVs and split normals
    # (a joined Blender vertex can sit on more than one UV island).
    name=o.name.split('_',1)[1]
    reduced=level==1
    if reduced:
        mod=o.modifiers.new('field','DECIMATE')
        n=len(o.data.polygons)
        keep=.064 if n>2000 else .092
        if 'Sight' in name:keep=.23
        if name in ('FrontSight_Post','RearSight_Notch'):keep=1
        mod.ratio=min(1,max(24/max(1,n),keep))
        mod.use_collapse_triangulate=True
    dg=bpy.context.evaluated_depsgraph_get()
    ev=o.evaluated_get(dg)
    mesh=ev.to_mesh()
    M=ev.matrix_world
    N=M.to_3x3().inverted_safe().transposed()
    uvs=mesh.uv_layers.active.data
    normals=mesh.corner_normals
    points=[M@v.co for v in mesh.vertices]
    verts=[];indices=[];cache={}
    mesh.calc_loop_triangles()
    for face in mesh.loop_triangles:
        a,b,c=[points[i] for i in face.vertices]
        if (b-a).cross(c-a).length_squared<4e-26:continue
        for j in face.loops:
            v=points[mesh.loops[j].vertex_index]
            n=(N@normals[j].vector).normalized()
            u=uvs[j].uv
            key=tuple(round(t,7) for t in (*v,*n,*u))
            if key not in cache:
                cache[key]=len(verts)//8
                verts.extend(key)
            indices.append(cache[key])
    ev.to_mesh_clear()
    if reduced:o.modifiers.remove(mod)
    return [name,o.data.materials[0].name,verts,indices]

data={}
for ident,base in [(0,'ak47'),(5,'mosin')]:
    src=ROOT/(base+'_baked.glb')
    record=approved[str(ident)]
    if record['export']!=src.name or hashlib.sha256(src.read_bytes()).hexdigest()!=record['sourceHash']:
        raise ValueError('Unregistered asset '+src.name)
    textures(src,base)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(src),merge_vertices=True)
    objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
    # The five Mosin rounds repeat one shell and one projectile. Keep a
    # single pair in the mesh pack and instance them on the loading timeline.
    objects=[o for o in objects if not ('_Round_' in o.name and '_Round_1' not in o.name)]
    for o in objects:
        if o.name.startswith('AK_Rounds_'):seat_cartridge(o)
    bpy.context.view_layer.update()
    for level in [2,1]:
        data[str(ident)+'_'+str(level)]=[export(o,level) for o in objects]
dest.write_text(json.dumps(data,separators=(',',':')))
