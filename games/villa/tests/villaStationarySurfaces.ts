import * as THREE from 'three';

// The subject must remain stationary during the scan. Bake the skinned position
// once per vertex, retaining every face (including any accidental cover).
// Float64 preserves Three's ray-intersection coordinates without a second
// rounding. Live steering, deformation and clearance tests use the car itself.
export function stationarySurfaces(root: THREE.Object3D, sources?: Map<THREE.Object3D, THREE.Mesh>) {
  const surfaces = new THREE.Group(), p = new THREE.Vector3();
  root.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    let geometry = part.geometry;
    if (part instanceof THREE.SkinnedMesh || part.morphTargetInfluences?.length) {
      const count = geometry.getAttribute('position').count;
      const position = new THREE.BufferAttribute(new Float64Array(count * 3), 3);
      for (let i = 0; i < count; i++) {
        part.getVertexPosition(i, p);
        position.setXYZ(i, p.x, p.y, p.z);
      }
      geometry = geometry.clone();
      geometry.morphAttributes = {};
      geometry.setAttribute('position', position);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
    const mesh = new THREE.Mesh(geometry, part.material);
    mesh.name = part.name;
    mesh.visible = part.visible;
    sources?.set(mesh, part);
    mesh.matrixWorld.copy(part.matrixWorld);
    mesh.layers.mask = part.layers.mask;
    surfaces.add(mesh);
  });
  return surfaces;
}
