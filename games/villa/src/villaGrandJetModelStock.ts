import * as THREE from 'three';
import { JetStock, mix, clamp, ease, J, type Pigment } from './villaExecutiveJetModelStock.js';
import type { P3 } from './villaVehicleSections.js';

/** The Grand Jet reuses the shared Skylark stock writers unchanged. Only the
 * rig is duplicated, because a bone name is global to a skeleton: the
 * Skylark names its bones 'skylark-', and this aircraft must never share or
 * shadow them, so it owns a 'grandjet-' namespace of its own. */
export { JetStock, mix, clamp, ease, J };
export type { Pigment, P3 };

export class GrandJetRig {
  readonly moving = new JetStock(true); readonly bones: THREE.Bone[] = []; readonly roots: THREE.Bone[] = [];
  private readonly pivots = new Map<THREE.Bone, P3>();
  hinge(name: string, pivot: P3, parent?: THREE.Bone) {
    const b = new THREE.Bone(); b.name = `grandjet-${name}`;
    const p = parent ? this.pivots.get(parent)! : [0, 0, 0];
    b.position.set(pivot[0] - p[0], pivot[1] - p[1], pivot[2] - p[2]);
    if (parent) parent.add(b); else this.roots.push(b);
    this.bones.push(b); this.pivots.set(b, pivot); return b;
  }
  stock(b: THREE.Bone) { this.moving.joint = this.bones.indexOf(b); return this.moving; }
}
