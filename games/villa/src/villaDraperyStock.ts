import * as THREE from 'three';
import { VILLA_FLAX } from './villaFlaxData.js';
import { bindVillaRelief, coverCastEdges } from './villaFinishAtlas.js';
import { finishTexture } from './villaWeatheredFinish.js';
import { villaPlate, deliverVillaPlates } from './villaPlates.js';

const pitch=.256;
const yarn='curtains/dressed-flax', nap='curtains/linen-relief';

export function draperyStock(weave:THREE.Texture|null=null,withNap=false,
  brush?:(m:THREE.MeshStandardMaterial,depth:number)=>void){
  const linen = new THREE.MeshStandardMaterial({name:yarn,map:weave,vertexColors:true,
    side:THREE.DoubleSide,roughness:.91});
  const bronze = new THREE.MeshStandardMaterial({name:'curtains/drawn-rail',color:0xa8855b,
    metalness:.76,roughness:.356,vertexColors:true});
  bronze.userData.villaMilledShadow=true;
  brush?.(bronze,.47);
  if(!bronze.normalMap)coverCastEdges(bronze);
  if(withNap&&weave){
    const neutral=finishTexture(nap,1,1,new Uint8Array([128,128,222,255]),false);
    neutral.userData.villaRelief='flax';
    neutral.repeat.setScalar(1/pitch);
    linen.normalMap=neutral;
    linen.userData.villaInteriorRelief=.68;
    bindVillaRelief(linen);
  }else coverCastEdges(linen);
  return {linen,bronze};
}

/** The shared initial colour map belongs to the furniture. Only the
 * temporary normal plate has a single owner here. */
export function loadFlax(material:THREE.MeshStandardMaterial,resolve:(p:string)=>string,redraw:()=>void){
  const shared=material.map,neutral=material.normalMap;
  if(!shared||!neutral)throw Error('Drapery swatches are missing');
  return deliverVillaPlates(VILLA_FLAX,resolve,({grain,relief})=>{
    if(material.map!==shared||material.normalMap!==neutral)return false;
    material.map=villaPlate(grain,yarn,false);
    material.normalMap=villaPlate(relief,nap,true);
    material.normalMap.userData.villaRelief='flax';
    for(const t of [material.map,material.normalMap])t.repeat.setScalar(1/pitch);
    neutral.dispose();
    return true;
  },redraw);
}
