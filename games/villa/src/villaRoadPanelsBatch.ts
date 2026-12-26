import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VillaRoadPanel } from './villaRoadPanels.js';
import type { VillaRoadParts } from './villaRoadPanelsRig.js';

interface Member {
  key: VillaRoadPanel;
  hinge: THREE.Group;
  source: THREE.Mesh<THREE.BufferGeometry>;
}

/** For secondary leaves only, join each stock to the same stock on the
 * stationary coachwork. A rigid cut is transformed from its own original
 * hinge coordinates, never by accumulating a delta. Update just that range
 * of the VBO when the latch moves. No work on vehicle travel or suspension. */
export function batchRoadPanels(parts: VillaRoadParts, ...hosts: THREE.Group[]) {
  const batches = new Map<THREE.Mesh, Member[]>();
  for (const hinge of [...parts.solids.map(s => s.root), ...parts.sliding]) {
    // The pressed pickup gate shares the material batches of the box.
    const order = parts.id === 'pickup' && hinge.userData.panel === 'rear' ? [...hosts].reverse() : hosts;
    hinge.traverse(source => {
      if (!(source instanceof THREE.Mesh) || source.geometry.userData.animated) return;
      for (const host of order) {
        const mesh = host.children.find(n => n instanceof THREE.Mesh && n.material === source.material);
        if (!(mesh instanceof THREE.Mesh)) continue;
        const members = batches.get(mesh) ?? [];
        members.push({ key: hinge.userData.panel, hinge, source });
        batches.set(mesh, members);
        break;
      }
    });
  }
  for (const [mesh, members] of batches) {
    const fixed: THREE.BufferGeometry = mesh.geometry;
    fixed.computeBoundingBox();
    const baseBox = fixed.boundingBox!.clone();
    const geometry = mergeGeometries([fixed, ...members.map(m => m.source.geometry)]);
    const p = geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = geometry.getAttribute('normal') as THREE.BufferAttribute;
    p.setUsage(THREE.DynamicDrawUsage);
    n.setUsage(THREE.DynamicDrawUsage);
    geometry.userData.animated = true;
    const range = (attribute: THREE.BufferAttribute, start: number, count: number) => {
      if (!attribute.updateRanges.some(r => r.start === start && r.count === count)) attribute.addUpdateRange(start, count);
      attribute.needsUpdate = true;
    };
    const boxes: THREE.Box3[] = [];
    const bounds = geometry.boundingBox = baseBox.clone();
    const sphere = geometry.boundingSphere = new THREE.Sphere();
    let first = fixed.getAttribute('position').count;
    for (const { source, hinge, key } of members) {
      // Source and host batches are in the closed shell frame. The source
      // may be nested beneath a translated construction group.
      source.updateWorldMatrix(true, false);
      const local = hinge.matrixWorld.clone().invert().multiply(source.matrixWorld);
      const original = source.geometry;
      original.applyMatrix4(local);
      original.computeBoundingBox();
      const box = new THREE.Box3();
      boxes.push(box);
      const pos = original.getAttribute('position'), normal = original.getAttribute('normal');
      const offset = first;
      first += pos.count;
      const v = new THREE.Vector3();
      const move = () => {
        hinge.updateMatrix();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(hinge.matrix);
          p.setXYZ(offset + i, v.x, v.y, v.z);
          v.fromBufferAttribute(normal, i).transformDirection(hinge.matrix);
          n.setXYZ(offset + i, v.x, v.y, v.z);
        }
        range(p, offset * 3, pos.count * 3);
        range(n, offset * 3, pos.count * 3);
        box.copy(original.boundingBox!).applyMatrix4(hinge.matrix);
        bounds.copy(baseBox);
        for (const b of boxes) bounds.union(b);
        bounds.getBoundingSphere(sphere);
      };
      move();
      const motor = parts.actions[key]!;
      parts.actions[key] = open => { motor(open); move(); };
      source.removeFromParent();
      original.dispose();
    }
    mesh.geometry = geometry;
    fixed.dispose();
  }
}
