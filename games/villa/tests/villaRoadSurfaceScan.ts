import * as THREE from 'three';

type Node = { box: THREE.Box3; children?: Node[]; buckets?: THREE.Mesh[] };
type Entry = {
  mesh: THREE.Mesh;
  positions: THREE.BufferAttribute;
  version: number;
  inverse: THREE.Matrix4;
  node: Node;
  pose?: () => void;
};

function partition(buckets: THREE.Mesh[]): Node {
  const box = new THREE.Box3();
  for (const b of buckets) box.union(b.geometry.boundingBox!);
  if (buckets.length <= 4) return { box, buckets };
  const size = box.getSize(new THREE.Vector3());
  const axis = size.x > size.y ? (size.x > size.z ? 'x' : 'z') : (size.y > size.z ? 'y' : 'z');
  buckets.sort((a,b) => a.geometry.boundingSphere!.center[axis] - b.geometry.boundingSphere!.center[axis]);
  const cut = buckets.length >> 1;
  return { box, children: [partition(buckets.slice(0,cut)), partition(buckets.slice(cut))] };
}

/** Ray probes of actual road meshes. Keep Three's raycast, winding and exact
 * vertices. The coarse rejection only removes batches outside a ray. Call
 * update() after updating the world matrices, before probing another pose. */
export function roadSurfaceScan(roadMeshes: THREE.Mesh[]) {
  const direct: THREE.Mesh[] = [], trees: Entry[] = [];
  const order = new Map<THREE.Object3D, number>(roadMeshes.map((m,i)=>[m,i]));
  const source = new Map<THREE.Object3D, THREE.Mesh>();
  const point = new THREE.Vector3();
  for (const m of roadMeshes) {
    const g = m.geometry, p = g.getAttribute('position');
    const skin = m instanceof THREE.SkinnedMesh ? m : undefined;
    if (!(skin || g.userData.villaRigidBatch || g.userData.animated) ||
        !(p instanceof THREE.BufferAttribute) || Array.isArray(m.material) || g.index ||
        p.count < 432 || (!skin && g.morphAttributes.position) || g.drawRange.start || g.drawRange.count !== Infinity) {
      direct.push(m);
      continue;
    }
    // A large rigid batch can span many metres. Bin whole triangles by
    // centroid; the rejection bounds enclose all three corners, not the cell.
    // On wheels, group by the first vertex's bone and re-fit actual positions
    // on each step, even for triangles with mixed weights. SkinnedMesh's
    // getVertexPosition includes tyre contact morphs before skinning. Keep
    // unskinned morphs on Three's direct path as they have no pose update.
    const cells = new Map<string | number, number[]>();
    const bone = g.getAttribute('skinIndex');
    for (let i = 0; i < p.count; i += 3) {
      const key = skin ? bone.getX(i) : [0,1,2].map(axis => Math.floor(
        (p.getComponent(i,axis)+p.getComponent(i+1,axis)+p.getComponent(i+2,axis))/.66)).join(':');
      let bin = cells.get(key);
      if (!bin) cells.set(key, bin = []);
      bin.push(i,i+1,i+2);
    }
    const pos = skin ? new THREE.BufferAttribute(new Float64Array(p.count*3),3) : p;
    const buckets: THREE.Mesh[] = [];
    for (const indices of cells.values()) {
      const part = new THREE.BufferGeometry();
      part.setAttribute('position', pos);
      part.setIndex(indices);
      part.boundingBox = new THREE.Box3();
      part.boundingSphere = new THREE.Sphere();
      const bucket = new THREE.Mesh(part, m.material);
      bucket.matrixWorld = m.matrixWorld;
      bucket.layers.mask = m.layers.mask;
      buckets.push(bucket);
      source.set(bucket,m);
    }
    function fit() {
      if (skin) for (let i = 0; i < pos.count; i++) {
        skin.getVertexPosition(i,point);
        pos.setXYZ(i,point.x,point.y,point.z);
      }
      for (const {geometry:part} of buckets) {
        const box = part.boundingBox!.makeEmpty(), ix = part.index!;
        for (let j = 0; j < ix.count; j++) box.expandByPoint(point.fromBufferAttribute(pos,ix.getX(j)));
        box.getBoundingSphere(part.boundingSphere!);
      }
      return partition(buckets);
    }
    const row: Entry = { mesh:m, inverse:m.matrixWorld.clone().invert(), node:fit(), positions:p, version:p.version };
    if (skin) row.pose = () => { row.node = fit(); };
    trees.push(row);
  }

  const ray = new THREE.Raycaster(), localRay = new THREE.Ray(), candidates: THREE.Mesh[] = [];
  function gather(node: Node) {
    if (!localRay.intersectsBox(node.box)) return;
    if (node.children) for (const child of node.children) gather(child);
    else for (const m of node.buckets!) if (localRay.intersectsBox(m.geometry.boundingBox!)) candidates.push(m);
  }
  function cast(from: THREE.Vector3, unit: THREE.Vector3, far = 6, near = .001) {
    ray.set(from,unit); ray.near=near; ray.far=far;
    candidates.length = 0;
    candidates.push(...direct);
    for (const row of trees) {
      const g = row.mesh.geometry;
      if (row.positions.version !== row.version || row.positions !== g.getAttribute('position') ||
          g.index || g.drawRange.start || g.drawRange.count !== Infinity) {
        candidates.push(row.mesh);
        continue;
      }
      localRay.copy(ray.ray).applyMatrix4(row.inverse);
      gather(row.node);
    }
    const hits = ray.intersectObjects(candidates,false);
    for (const hit of hits) {
      const original = source.get(hit.object);
      if (!original) continue;
      if (hit.faceIndex != null) hit.faceIndex = (hit.object as THREE.Mesh).geometry.index!.getX(hit.faceIndex * 3)/3;
      hit.object = original;
    }
    // At a shared edge two faces can intersect at the identical numeric
    // distance. Reconstruct the stable object and triangle traversal order.
    if (hits.some((h,i) => i > 0 && h.distance === hits[i-1].distance)) {
      hits.sort((a,b) => a.distance-b.distance || order.get(a.object)!-order.get(b.object)!
        || (a.faceIndex ?? 0)-(b.faceIndex ?? 0));
    }
    return hits;
  }
  return {
    cast,
    update() {
      for (const row of trees) {
        row.inverse.copy(row.mesh.matrixWorld).invert();
        row.pose?.();
      }
    },
    dispose() {
      for (const mesh of source.keys()) (mesh as THREE.Mesh).geometry.dispose();
      source.clear();
    },
  };
}
