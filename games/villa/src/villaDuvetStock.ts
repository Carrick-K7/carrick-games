import { measureStock, placeStock } from './villaGeometryAssembly.js';
import { cutTufts } from './villaKnottedFringe.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { indexVillaRigidSurfaces } from './villaIndexedSurface.js';
import { dress } from './villaUpholsteryFinish.js';
import { deepMattress } from './villaDeepMattress.js';
import { bedLayer } from './villaBeddingDrape.js';
import { pillowCover,coverCord,tuckedFlap } from './villaPillowCasing.js';
import type { VillaCloseStock } from './villaCloseStock.js';
import type { VILLA_BEDS } from './villaSeating.js';

/**
 * Both rooms preserve the contact pattern of the upper three textiles.
 * Only the ticking, pillowcase, envelope flap and piping change resolution.
 */
export function makeDuvet(root:THREE.Object3D,toggle:VillaCloseStock,material:THREE.Material,
                          frame:THREE.Matrix4,bed:typeof VILLA_BEDS[number]){
  const {width:w,pillowWidth}=bed,guest=bed.id==='bed-guest';
  // The weave, registered folds, applied braid and knots are a single
  // developed pattern. Decimating just one row can shift the warp on
  // every row after it. Store it once in both index streams.
  const fixed=[
    dress(bedLayer(w,'quilt',guest),'quilt',guest?'#c0c9b9':'#e4d7bd'),
    dress(cutTufts(bedLayer(w,'throw',guest)),'throw',guest?'#7b8790':'#a56f53'),
    dress(bedLayer(w,'facing',guest),'facing',guest?'#e2deca':'#c7bea1')
  ];
  const bedding=(fine:boolean)=>{
    const pillow=pillowCover(pillowWidth,guest,fine);
    return [
      dress(deepMattress(w,guest,fine),'ticking',guest?'#e2e1d2':'#e4decd'),
      dress(pillow.piece,'flax',guest?'#e1e4d8':'#ece4d5'),
      dress(tuckedFlap(pillow,pillowWidth),'flax',guest?'#e6e8df':'#f3ecdc'),
      dress(coverCord(pillow,fine),'flax',guest?'#7b8f84':'#ac8969')
    ];
  };
  const regular=bedding(false),close=bedding(true);
  const size=(parts:THREE.BufferGeometry[])=>parts.reduce((n,g)=>n+g.getAttribute('position').count,0);
  const shared=size(fixed),end=shared+size(regular);
  const cuts=[...fixed,...regular,...close];
  const far=mergeGeometries(cuts,false);
  if(!far)throw Error('Mismatched bedding charts');
  for(const piece of cuts)piece.dispose();
  placeStock(far,frame);
  far.userData.villaRigidBatch=true;
  const mesh=new THREE.Mesh(far,material);
  indexVillaRigidSurfaces(mesh);
  if(!far.index)throw Error('Unindexed linen stock');
  const ids=far.index.array;
  const near=new THREE.BufferGeometry();
  // All attributes are immutable after the frame transform. Each LOD
  // addresses only its own mattress and pillow. Retire the pair together.
  for(const [name,attribute] of Object.entries(far.attributes))near.setAttribute(name,attribute);
  const select=new Uint32Array(shared+ids.length-end);
  select.set(ids.subarray(0,shared));
  select.set(ids.subarray(end),shared);
  near.setIndex(new THREE.BufferAttribute(select,1));
  far.setIndex(new THREE.BufferAttribute(ids.slice(0,end),1));
  measureStock(far);
  mesh.name='joinery/'+bed.id+'-linen';
  mesh.castShadow=mesh.receiveShadow=true;
  root.add(mesh);toggle.variant(mesh,near);
  return far;
}
