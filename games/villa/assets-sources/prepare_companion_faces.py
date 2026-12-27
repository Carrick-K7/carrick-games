"""Build the cheek, orbit and muzzle lofts of Villa's dog and cat in Blender.

blender --background --factory-startup --python prepare_companion_faces.py
The authored measurements below are in millimetres in the head's bind frame.
Local +Z faces the visitor. Keep the centre seam and lips when relaxing the cage.
"""
from pathlib import Path
import bpy
import bmesh
from mathutils.bvhtree import BVHTree

# Half cross sections, from the poll to the stop. Each row follows the crown,
# brow, orbit, cheek and jaw independently. Front courses follow the lips.
def poll(z, top, bottom, width, cheek):
    def node(w, h, dz):
        return (w, bottom + (top-bottom)*h, z+dz)
    return [node(0,1,-4),node(width*.43,.964,-3),node(width*.78,.903,1),
            node(width,.80,5),node(cheek*.875,.654,4),node(cheek,.49,1),
            node(cheek*1.031,.345,-3),node(cheek*.86,.18,-4),node(cheek*.67,.07,-5),
            node(cheek*.4,.02,-6),node(0,0,-6)]

dog = [
    (-169, [(0,-40,-169)]),
    (-139, poll(-139,17,-92,46,60)), (-112, poll(-112,53,-94,65,79)),
    (-77, poll(-77,86,-94,80,94)), (-45, poll(-45,105,-92,87,105)),
    (-9, poll(-9,110,-94,88,105)), (23,poll(23,103,-92,80,101)),
    (47,[(0,91,39),(36,85,45),(62,70,50),(76,53,53),(82,26,50),(92,0,47),
         (97,-22,45),(83,-49,43),(66,-69,40),(39,-83,38),(0,-86,38)]),
    (62,[(0,72,56),(32,67,61),(55,57,66),(69,43,65),(71,26,63),(76,7,65),
         (82,-17,62),(75,-43,61),(61,-65,58),(34,-80,58),(0,-84,58)]),
    (73,[(0,52,72),(23,51,73),(41,48,77),(54,37,75),(55,24,71),(57,9,75),
         (66,-15,80),(66,-42,79),(55,-61,78),(33,-76,73),(0,-80,70)]),
    (88,[(0,25,92),(16,25,89),(29,29,86),(37,32,83),(38,23,81),(41,8,87),
         (56,-13,101),(61,-37,99),(50,-60,97),(29,-72,94),(0,-76,90)]),
    (116,[(0,12,121),(15,12,119),(25,11,115),(32,6,114),(38,0,113),(48,-8,118),
          (59,-23,122),(56,-40,122),(47,-56,118),(28,-65,114),(0,-68,111)]),
    (142,[(0,6,144),(15,5,143),(24,3,141),(32,-1,139),(40,-7,139),(49,-15,140),
          (52,-26,143),(49,-41,144),(39,-51,139),(20,-59,134),(0,-62,132)]),
    (157,[(0,-5,157),(11,-5,158),(20,-6,157),(28,-9,154),(33,-14,154),(38,-22,156),
          (39,-29,158),(34,-40,157),(24,-47,154),(12,-53,150),(0,-54,147)]),
    (165,[(0,-25,165)])]
cat = [
    (-155,[(0,-32,-155)]), (-126,poll(-126,12,-90,37,54)), (-97,poll(-97,55,-92,57,74)),
    (-64,poll(-64,84,-88,73,92)), (-31,poll(-31,100,-88,80,105)),
    (1,poll(1,103,-88,82,109)),
    (28,[(0,99,22),(37,93,27),(65,80,31),(78,54,37),(82,29,35),(99,5,29),
         (106,-18,26),(91,-43,26),(70,-66,23),(41,-80,22),(0,-83,20)]),
    (49,[(0,88,45),(34,82,45),(60,66,48),(74,47,51),(77,24,51),(86,4,52),
         (96,-20,49),(84,-42,48),(66,-63,46),(37,-77,42),(0,-80,41)]),
    (63,[(0,70,63),(29,65,64),(49,56,63),(63,37,64),(66,23,61),(68,7,66),
         (78,-16,70),(72,-39,68),(55,-58,64),(29,-71,62),(0,-74,60)]),
    (75,[(0,54,75),(23,52,74),(37,44,74),(46,34,72),(49,23,68),(51,8,73),
         (61,-15,85),(57,-37,84),(43,-52,82),(23,-66,78),(0,-69,76)]),
    (88,[(0,30,89),(15,30,86),(23,36,83),(29,33,80),(31,21,78),(35,7,82),
         (47,-13,98),(46,-31,98),(37,-45,94),(19,-59,91),(0,-62,89)]),
    (103,[(0,7,106),(12,6,104),(17,3,102),(21,-1,101),(26,-6,102),(33,-12,106),
          (37,-21,110),(34,-34,108),(26,-43,105),(12,-51,101),(0,-53,99)]),
    (114,[(0,-7,113),(9,-8,114),(17,-10,113),(20,-14,112),(23,-18,113),(24,-23,115),
          (24,-27,115),(21,-33,115),(15,-39,113),(10,-43,111),(0,-44,108)]),
    (119,[(0,-22,119)])]

# Pet cut. A full rounded topknot flows into two fuller cheek pads. The
# stop comes up sharply behind a short muzzle. Do not uniformly shorten
# the collie's cage; the eye boxes, nose and canthus have their own depth.
teddy = [
    (-163,[(0,-20,-163)]),(-139,poll(-139,54,-87,61,68)),
    (-111,poll(-111,106,-98,90,99)),(-79,poll(-79,133,-99,110,119)),
    (-42,poll(-42,149,-102,120,126)),(-3,poll(-3,146,-104,122,127)),
    (29,[(0,136,24),(48,126,26),(86,103,29),(103,71,35),(101,26,35),(117,3,33),
         (116,-32,30),(97,-66,30),(79,-87,25),(41,-99,22),(0,-102,20)]),
    (49,[(0,119,42),(44,111,43),(77,90,46),(92,63,51),(85,27,51),(97,6,56),
         (101,-29,57),(91,-58,52),(67,-80,49),(31,-93,47),(0,-95,44)]),
    (66,[(0,99,62),(33,97,64),(56,83,68),(76,59,69),(71,23,65),(76,8,73),
         (88,-18,79),(82,-46,77),(68,-67,72),(37,-86,71),(0,-88,67)]),
    (78,[(0,82,77),(24,80,79),(43,68,81),(58,48,80),(54,24,74),(61,7,82),
         (78,-16,95),(77,-42,95),(67,-65,91),(34,-83,88),(0,-84,82)]),
    (88,[(0,51,91),(17,47,91),(31,43,88),(40,34,84),(37,21,82),(46,10,94),
         (67,-9,109),(69,-33,112),(55,-61,108),(28,-75,106),(0,-79,99)]),
    (105,[(0,20,103),(11,19,103),(22,17,103),(29,14,103),(37,9,109),(49,5,114),
          (58,-8,119),(57,-36,121),(40,-56,118),(24,-66,115),(0,-69,112)]),
    (120,[(0,-2,123),(12,-2,124),(22,-3,125),(28,-5,124),(37,-8,124),(42,-14,126),
          (45,-26,128),(40,-40,126),(30,-51,125),(15,-56,122),(0,-57,120)]),
    (134,[(0,-24,134)])]

def build(name, profile):
    mesh = bpy.data.meshes.new(name)
    bm=bmesh.new()
    loops=[]
    for station, half in profile:
        points=[(-x,y,z) for x,y,z in half]+list(reversed(half[1:-1]))
        ring=[bm.verts.new((x, -z, y)) for x,y,z in points]
        loops.append(ring)
        if len(loops)==1:
            continue
        prev=loops[-2]
        for j in range(20):
            k=(j+1)%20
            if len(prev)>1:
                bm.faces.new([prev[j],prev[k],ring[j%len(ring)]])
            if len(ring)>1:
                bm.faces.new([prev[k%len(prev)],ring[k],ring[j]])
    assert all(e.is_manifold for e in bm.edges)
    # Bilateral relaxation of the occiput and the outer cheek. Lock the lip
    # coordinates and orbit to keep the expression and feeder contacts stable.
    for _ in range(2):
        free=[v for i,L in enumerate(loops[1:-2]) for j,v in enumerate(L)
              if j not in (0,10) and (i<5 or j in (6,7,8,9,11,12,13,14))]
        bmesh.ops.smooth_vert(bm,verts=free,factor=.28,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    for ring in loops[1:-1]:
        for j in range(1,10):
            left,right=ring[j].co,ring[-j].co
            right.x=-left.x
            right.y=left.y
            right.z=left.z
    bm.normal_update()
    assert bm.calc_volume(signed=True)>0
    ray=BVHTree.FromBMesh(bm)
    # Silhouette intersections with the eye box must face forward.
    for x in (36,50,68):
        for y in (11,22,33):
            hit,normal,_,_=ray.ray_cast((x,-200,y),(0,1,0))
            assert hit and normal.y<-.42, (x,y,hit,normal)
    def mm(v):
        return [round(f*10) for f in (-v.co.x,v.co.z,-v.co.y)]
    rows=[[station,*[x for v in ring[:11] for x in mm(v)]] for (station,_),ring in zip(profile,loops)]
    bm.to_mesh(mesh)
    bm.free()
    ob=bpy.data.objects.new(name,mesh)
    ob.scale=(.001,)*3
    bpy.context.scene.collection.objects.link(ob)
    return 'export const '+name+': readonly number[][] = [\n'+''.join('  '+str(row)+',\n' for row in rows)+'];\n'

out=Path(__file__).resolve().parents[1]/'src'/'villaCompanionFaces.ts'
out.write_text('// Blender lofts from assets-sources/prepare_companion_faces.py.\n'
               '// Coarse Z station in mm followed by the half-ring XYZ points in tenths of a mm.\n'
               +build('dogFace',dog)+'\n'+build('teddyFace',teddy)+'\n'+build('catFace',cat),encoding='utf-8',newline='\n')
print('Made',out)
