import * as THREE from 'three';
import { VILLA_FLOOR_DATA } from './villaFloorData.js';
import { bindVillaRelief } from './villaFinishAtlas.js';
import { finishTexture, sample01 } from './villaWeatheredFinish.js';
import { deliverVillaPlates, villaPlate } from './villaPlates.js';

type Paving = keyof typeof VILLA_FLOOR_DATA;
const names = {wool:'inside/cinema-loop-pile', rubber:'inside/fitness-rubber'};

/** The raw ground never changes its material, UV scale or shader between
 * the provisional swatch and the loom plates. A partly-loaded pair cannot
 * display the wrong normal under a pressure seam. */
export function floorFinish(kind:Paving) {
  const pile = kind === 'wool', n = 128;
  const dye = new Uint8Array(n*n*4), slope = new Uint8Array(n*n*4);
  for (let z=0;z<n;z++) for (let x=0;x<n;x++) {
    const i=z*n+x, t=sample01(i,74);
    const value = pile ? 76 + Math.round((t-.5)*17)
      : t>.91 ? 140 : 79+Math.round(26*(t-.5));
    dye.set([value,value+5,pile?value+3:value-1,255],i*4);
    slope.set([128,128,pile?231:193,255],i*4);
  }
  const name=names[kind];
  const m=new THREE.MeshStandardMaterial({name, vertexColors:true,
    roughness:pile?.91:.75, metalness:0,
    map:finishTexture(name,n,n,dye),
    normalMap:finishTexture(name+'/relief',n,n,slope,false)});
  m.normalMap!.userData.villaRelief=kind;
  m.userData.villaInteriorRelief=pile?.82:1;
  bindVillaRelief(m);
  return m;
}

export function loadFloorFinish(kind:Paving,m:THREE.MeshStandardMaterial,resolve:(p:string)=>string,redraw:()=>void){
  const first=m.map, second=m.normalMap, name=names[kind];
  return deliverVillaPlates(VILLA_FLOOR_DATA[kind],resolve,({grain, relief})=>{
    if (m.map!==first || m.normalMap!==second) return false;
    m.map=villaPlate(grain,name,false);
    m.normalMap=villaPlate(relief,name+'/relief',true);
    m.normalMap.userData.villaRelief=kind;
    first?.dispose(); second?.dispose();
    return true;
  },redraw);
}
