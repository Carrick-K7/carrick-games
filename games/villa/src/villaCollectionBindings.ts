import type * as THREE from 'three';
import type { MotorTyre } from './villaMotorFinish.js';

/** Keep the actual stocks used by the body, doors, roof and seats together.
 * No named material lookups on animated pieces, no model objects in saves. */
export interface VillaFinishStocks {
  paint: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshStandardMaterial;
  insert: THREE.MeshStandardMaterial;
  tyres: readonly MotorTyre[];
  /** On the pickup, the spokes and turned rim already share an alloy. */
  spokes?: THREE.MeshStandardMaterial;
  light?: THREE.MeshStandardMaterial;
}

const stocks = new WeakMap<THREE.Object3D, VillaFinishStocks>();

export function registerVillaFinish(root: THREE.Object3D, materials: VillaFinishStocks) {
  stocks.set(root, materials);
}

export function villaFinishStocks(root: THREE.Object3D) {
  return stocks.get(root);
}
