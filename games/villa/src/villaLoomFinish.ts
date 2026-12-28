import * as THREE from 'three';
import { VILLA_LOOM_CARDS as plates } from './villaLoomCards.js';
import { deliverVillaPlates, villaPlate } from './villaPlates.js';

/** Rug drawing and fibre families use UV0 and UV1 respectively. */
export function loadVillaLoom(material:THREE.MeshStandardMaterial, resolve:(path:string)=>string, redraw:()=>void){
  const from=material.map, oldPile=material.bumpMap;
  return deliverVillaPlates(plates,resolve,({dye,pile})=>{
    if(material.map!==from||material.bumpMap!==oldPile||material.roughnessMap!==oldPile)return false;
    const paint=villaPlate(dye,'interior/loom-dye',false);
    const relief=villaPlate(pile,'interior/loom-pile',true);
    relief.channel=1;
    relief.wrapT=paint.wrapT=THREE.ClampToEdgeWrapping;
    material.map=paint;
    material.bumpMap=material.roughnessMap=relief;
    from?.dispose();oldPile?.dispose();
    return true;
  },redraw);
}
