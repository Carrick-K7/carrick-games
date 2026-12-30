import * as THREE from 'three';
import type { VillaBlock } from './villaWorld.js';

// Bind the actual opaque soffit batch and the complete swept case, never an
// inferred room, a collision box or an object that merely shares their name.
type Ceiling = { material: THREE.MeshStandardMaterial; slabs: readonly VillaBlock[] };
const soffits = new WeakMap<THREE.Object3D, Ceiling>();
const cases = new WeakMap<THREE.Object3D, THREE.Box3>();

export function registerSoffits(shell: THREE.Group, material: THREE.MeshStandardMaterial, blocks: readonly VillaBlock[]) {
  const mesh = shell.children.find(node => node instanceof THREE.Mesh && node.material === material);
  if (mesh) soffits.set(mesh, { material, slabs: blocks.filter(b => b.assembly === 'storey-slab') });
}

export function registerUpperCase(group: THREE.Group, sweep: THREE.Box3) {
  cases.set(group, sweep);
}

const identity = new THREE.Matrix4();
function attached(node: THREE.Object3D, scene: THREE.Object3D) {
  for (let p: THREE.Object3D | null = node; p !== scene; p = p.parent) {
    if (!p?.visible) return false;
  }
  node.updateWorldMatrix(true, false);
  return node.matrixWorld.equals(identity);
}

/** A segment between points inside one convex rectangle stays inside it.
 * Require BOTH the eye and the entire moving assembly over the same slab.
 * No union across an opening, and no decision based on a centre point. */
export function fittedSlabCover(scene: THREE.Object3D) {
  const ceilings: THREE.Mesh[] = [], upper: THREE.Group[] = [];
  scene.traverse(node => {
    if (node instanceof THREE.Mesh && soffits.has(node)) ceilings.push(node);
    if (node instanceof THREE.Group && cases.has(node)) upper.push(node);
  });
  if (ceilings.length !== 1 || upper.length !== 1) return;
  const ceiling = ceilings[0], cabinet = upper[0];
  const { material, slabs } = soffits.get(ceiling)!;
  const { min, max } = cases.get(cabinet)!;
  const slab = slabs.find(b => Math.abs(b.y + b.h / 2 - min.y) < .001 &&
    min.x > b.x - b.w / 2 + .5 && max.x < b.x + b.w / 2 - .5 &&
    min.z > b.z - b.d / 2 + .5 && max.z < b.z + b.d / 2 - .5);
  if (!slab) return;
  const underside = slab.y - slab.h / 2;
  return (camera: THREE.PerspectiveCamera) => {
    if (camera.parent || camera.view?.enabled || camera.filmOffset || !camera.layers.test(ceiling.layers) ||
        camera.scale.x !== 1 || camera.scale.y !== 1 || camera.scale.z !== 1) return;
    const { x, y, z } = camera.position;
    if (y > underside - .5 || Math.abs(x - slab.x) > slab.w / 2 - .5 || Math.abs(z - slab.z) > slab.d / 2 - .5) return;
    // The complete near plane must stay under the ceiling, even at wide aspect.
    const p = camera.projectionMatrix.elements;
    if (!(camera.near * Math.hypot(1, 1 / p[0], 1 / p[5]) < .45)) return;
    if (ceiling.material !== material || !material.visible || material.transparent || !material.depthWrite ||
        !material.depthTest || !material.colorWrite || material.alphaTest || material.wireframe || material.side === THREE.BackSide ||
        material.displacementMap || material.clippingPlanes?.length || material.stencilWrite) return;
    if (attached(ceiling, scene) && attached(cabinet, scene)) return cabinet;
  };
}
