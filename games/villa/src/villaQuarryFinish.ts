import * as THREE from 'three';
import { VILLA_QUARRY } from './villaQuarry.js';
import { deliverVillaPlates, villaPlate } from './villaPlates.js';
import { bindVillaRelief } from './villaFinishAtlas.js';
import { finishTexture, sample01 } from './villaWeatheredFinish.js';

const name='facade/vein-cut-limestone';

/** Immediate dry stone and neutral slopes also serve the direct renderer.
 * Cut geometry and UV coordinates are identical for both tiers. */
export function villaQuarryStone(){
  const w=256,h=128,grain=new Uint8Array(w*h*4),relief=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x),t=2*Math.PI*x/w;
    const k=Math.round(9*sample01(x,y)+5*sample01(83,y)+3*Math.sin(.736*y+.53*Math.sin(t))-7);
    grain.set([212+k,199+k,177+k,255],i);
    relief.set([128,128,159,255],i);
  }
  const m=new THREE.MeshStandardMaterial({
    map:finishTexture(name+'/bedding',w,h,grain),
    normalMap:finishTexture(name+'/pores',w,h,relief,false),
    roughness:.62,vertexColors:true,
  });
  m.name=name;
  m.normalMap!.userData.villaRelief='quarry';
  m.userData.villaInteriorRelief=1;
  bindVillaRelief(m);
  return m;
}

/** Horizontal stone is a separate receiver for furniture and path lighting.
 * Share both plates with the wall, never the entry-lantern or contact hooks. */
export function villaBeddedStone(m:THREE.MeshStandardMaterial) {
  const bed=m.clone();
  bed.name='exterior/bedded-stone';
  bindVillaRelief(bed);
  return bed;
}

export function loadVillaQuarry(m:THREE.MeshStandardMaterial,resolve:(path:string)=>string,redraw:()=>void,
  bed?:THREE.MeshStandardMaterial) {
  const grainMap=m.map,reliefMap=m.normalMap;
  return deliverVillaPlates(VILLA_QUARRY,resolve,({grain,relief})=>{
    if(m.map!==grainMap||m.normalMap!==reliefMap)return false;
    if(bed&&(bed.map!==grainMap||bed.normalMap!==reliefMap))return false;
    m.map=villaPlate(grain,name+'/bedding',false);
    m.normalMap=villaPlate(relief,name+'/pores',true);
    m.normalMap.userData.villaRelief='quarry';
    if(bed){bed.map=m.map;bed.normalMap=m.normalMap;}
    grainMap?.dispose();reliefMap?.dispose();
    return true;
  },redraw);
}
