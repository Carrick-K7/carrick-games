import * as THREE from 'three';
import { brookRivenFlags, brookWalkingBed } from './villaBrookWalkStone.js';
import { brookWalkMargin } from './villaBrookWalkMargin.js';

/** Three fixed finishes. Flowers are the sole raised shadow caster; flags sit
 * IN the bed, not on the original lawn or on a second pass of old gravel.
 * They use the unchanged lamp circuit and receive surveyed/live daylight. */
export function createVillaBrookWalk(parent: THREE.Object3D, gravelMap?: THREE.Texture) {
  const root=new THREE.Group();root.name='villa-brook-walk';parent.add(root);
  for(const mesh of [brookWalkingBed(gravelMap),brookRivenFlags(),brookWalkMargin()]) {
    mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();mesh.geometry.userData.villaRigidBatch=true;
    mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;root.add(mesh);
  }
  return root;
}
