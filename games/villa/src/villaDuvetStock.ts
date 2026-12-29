import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { indexVillaRigidSurfaces } from './villaIndexedSurface.js';
import { dress } from './villaUpholsteryFinish.js';
import { deepMattress } from './villaDeepMattress.js';
import { bedLayer } from './villaBeddingDrape.js';
import { casedPillow } from './villaUpholsterySeats.js';
import type { VillaCloseStock } from './villaCloseStock.js';
import type { VILLA_BEDS } from './villaSeating.js';

/** The ticking and all three layers have the same LOD boundary. Their
 * supporting edges always switch together and keep the two bedrooms
 * independent, including in off-axis draws. Both grids share the original
 * woven relief, day and night response and depth owner. */
export function makeDuvet(root:THREE.Object3D,toggle:VillaCloseStock,material:THREE.Material,
                          frame:THREE.Matrix4,bed:typeof VILLA_BEDS[number]){
  const {width:w,pillowWidth}=bed,guest=bed.id==='bed-guest';
  const cloth=(fine:boolean)=>{
    const cuts=[
      dress(deepMattress(w,guest,fine),'ticking',guest?'#e2e1d2':'#e4decd'),
      dress(bedLayer(w,'quilt',guest,fine),'quilt',guest?'#c0c9b9':'#e4d7bd'),
      dress(bedLayer(w,'throw',guest,fine),'throw',guest?'#7b8790':'#a56f53'),
      dress(bedLayer(w,'facing',guest,fine),'facing',guest?'#e2deca':'#c7bea1'),
      dress(casedPillow(pillowWidth,.73,.245,'bed',!guest),'flax','#ece4d5').translate(0,.926,1.25)
    ];
    const finished=mergeGeometries(cuts,false);
    if(!finished)throw Error('Mismatched bedding charts');
    for(const piece of cuts)piece.dispose();
    finished.applyMatrix4(frame);
    finished.userData.villaRigidBatch=true;
    const model=new THREE.Mesh(finished,material);
    // The far stock can be indexed later by the estate walker. It never sees
    // the unmounted fine stock. Pack both now, preserving every UV seam.
    indexVillaRigidSurfaces(model);
    finished.computeBoundingBox();finished.computeBoundingSphere();
    return model;
  };
  const mesh=cloth(false);
  mesh.name='joinery/'+bed.id+'-linen';
  mesh.castShadow=mesh.receiveShadow=true;
  root.add(mesh);toggle.variant(mesh,cloth(true).geometry);
  return mesh.geometry;
}
