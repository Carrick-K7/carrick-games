import { bedsidePair } from './villaBedside.js';
import { bedsideCrystal } from './villaBedsideCrystal.js';
import { makeDuvet } from './villaDuvetStock.js';
import type { VILLA_BEDS } from './villaSeating.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FurnitureKit } from './villaFurnitureForms.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { chartMillStock } from './villaMillFinish.js';
import { chartBrass } from './villaFurnitureFinish.js';
import { bedHalf } from './villaBowerProfile.js';
import { fitBed,type BedFinish,type PieceSink } from './villaBedRail.js';
import { headChannels } from './villaHeadboard.js';

type Cut=THREE.BufferGeometry;
type Pair=[Cut[],Cut[]];

// Metres at one screen pixel. See measure-bedding-lod.mjs.
export const BOWER_DEVIATION=.0042;

/** Keep the bedrooms independent. A look from the main bed must not
 * promote the headboard on the opposite side of the house. */
export function fitBower(root:THREE.Object3D,stock:VillaCloseStock,kit:FurnitureKit['m'],
                         cover:THREE.Material,frame:THREE.Matrix4,bed:typeof VILLA_BEDS[number],crystal:THREE.Material){
  const room=bed.id==='bed-guest'?'guest':'master';
  const finishes={oak:kit.oak,walnut:kit.walnut,brass:kit.brass,felt:kit.dark,cover};
  const w=bedHalf(room)+.76;
  const box=new THREE.Box3(new THREE.Vector3(-w,0,-1.87),new THREE.Vector3(w,1.8,1.95)).applyMatrix4(frame);
  const toggle=new VillaCloseStock([box],BOWER_DEVIATION);
  const parts=new Map<BedFinish,Pair>();
  for(const tier of [0,1] as const){
    let origin=room==='master'?107:529;
    const place:PieceSink=(finish,g,label)=>{
      if(finish==='oak'||finish==='walnut'){
        chartMillStock(g,finish,true,origin++,label==='canopy'||label==='rail'||g.userData.villaFinishCharted===true);
      }
      if(finish==='brass')chartBrass(g);
      g.applyMatrix4(frame);
      if(!parts.has(finish))parts.set(finish,[[],[]]);
      parts.get(finish)![tier].push(g);
    };
    fitBed(room,!!tier,place);
    headChannels(room,!!tier,place);
    bedsidePair(room,!!tier,place);
  }
  const installed:Cut[]=[];
  for(const [tone,pair] of parts){
    const [far,close]=pair.map(items=>{
      // Preserve all shared profile vertices. Only raw sawn stock
      // carrying different end-face charts needs sequential indices.
      if(items.some(g=>g.index))for(const g of items)if(!g.index){
        const count=g.getAttribute('position').count;
        const ids=count>65535?new Uint32Array(count):new Uint16Array(count);
        for(let i=0;i<count;i++)ids[i]=i;
        g.setIndex(new THREE.BufferAttribute(ids,1));
      }
      const merged=mergeGeometries(items,false);
      if(!merged)throw Error('Incompatible bedroom stock '+room+' '+tone);
      merged.userData.villaRigidBatch=true;
      for(const a of items)a.dispose();
      merged.computeBoundingBox();merged.computeBoundingSphere();
      return merged;
    });
    const mesh=new THREE.Mesh(far,finishes[tone]);
    mesh.name='joinery/bed-'+room+'-'+tone;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);toggle.variant(mesh,close);
    installed.push(far);
  }
  installed.push(makeDuvet(root,toggle,cover,frame,bed));
  bedsideCrystal(root,frame,room,toggle,crystal);
  stock.include(toggle);
  return installed;
}
