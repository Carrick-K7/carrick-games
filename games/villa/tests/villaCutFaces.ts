import * as THREE from 'three';

/** Test-only broad phase for dense unindexed cloth in room coordinates.
 * Every original triangle goes into exactly one leaf with its winding and
 * full float positions. Query the finite edge in either direction, then use
 * Three's own raycaster for hit points, normals, sorting and end conditions.
 */
export function indexCloth(meshes: THREE.Mesh[]) {
  const scratch = new THREE.Vector3(), end = new THREE.Vector3(), segment = new THREE.Box3();
  const candidates: THREE.Mesh[] = [], leaves: THREE.BufferGeometry[] = [];
  type Visit = () => void;
  const roots = new Map<THREE.Mesh, Visit>();
  const source = new Map<THREE.Object3D, {mesh: THREE.Mesh, faces: number[]}>();
  for (const mesh of meshes) {
    const p = mesh.geometry.getAttribute('position');
    if (mesh.geometry.index || p.count % 3 || !mesh.matrixWorld.equals(new THREE.Matrix4())) {
      throw Error('Expected an unindexed cut in room coordinates');
    }
    const divide = (faces: number[]): Visit => {
      const box = new THREE.Box3();
      for (const i of faces) for (let j=i; j<i+3; j++) box.expandByPoint(scratch.fromBufferAttribute(p,j));
      // Only the broad phase is padded. No tolerance in the actual raycast.
      box.expandByScalar(1e-7);
      if (faces.length <= 24) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', p);
        geometry.setIndex(faces.flatMap(i => [i,i+1,i+2]));
        geometry.boundingBox = box;
        geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        const leaf = new THREE.Mesh(geometry, mesh.material);
        source.set(leaf,{mesh,faces});
        leaves.push(geometry);
        return () => { if (segment.intersectsBox(box)) candidates.push(leaf); };
      }
      const span = box.getSize(scratch);
      const axis = span.x >= Math.max(span.y,span.z) ? 0 : span.y >= span.z ? 1 : 2;
      const center = (i: number) => p.getComponent(i,axis)+p.getComponent(i+1,axis)+p.getComponent(i+2,axis);
      faces.sort((i,j) => center(i)-center(j));
      const mid = faces.length >>> 1;
      const left = divide(faces.slice(0,mid)), right = divide(faces.slice(mid));
      return () => { if (segment.intersectsBox(box)) { left(); right(); } };
    };
    roots.set(mesh, divide(Array.from({length:p.count/3},(_,i) => i*3)));
  }
  return {
    trace(ray: THREE.Raycaster, target: THREE.Mesh[]) {
      if (!Number.isFinite(ray.far)) throw Error('Finite fabric segment required');
      segment.makeEmpty().expandByPoint(ray.ray.origin).expandByPoint(ray.ray.at(ray.far,end));
      candidates.length = 0;
      for (const m of target) roots.get(m)!();
      // Equal distances on a seam must follow the original mesh and face
      // order too (opposite seam normals may be distinct).
      const hits = ray.intersectObjects(candidates,false);
      for (const hit of hits) {
        const {mesh,faces} = source.get(hit.object)!;
        hit.object = mesh;
        hit.faceIndex = faces[hit.faceIndex!] / 3;
      }
      return hits.sort((a,b) => a.distance-b.distance || target.indexOf(a.object)-target.indexOf(b.object)
        || a.faceIndex!-b.faceIndex!);
    },
    dispose() { for (const g of leaves) g.dispose(); },
  };
}
