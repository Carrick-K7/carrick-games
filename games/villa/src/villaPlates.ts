import * as THREE from 'three';
import type { SwatchDecodeOutcome } from './villaSwatchLoader.js';

export type Plate = {path:string,w:number,h:number,bytes:number};

/** One atomic delivery per surface. The original texture pair keeps rendering
 * until all of its replacements are decoded. Three uses ImageBitmap directly,
 * including during context restoration. No 2D intermediary or Y flip. */
export function deliverVillaPlates<K extends string>(
  plates:Record<K,Plate>, resolve:(path:string)=>string,
  install:(images:Record<K,ImageBitmap>)=>boolean, redraw:()=>void,
){
  let live=true;
  const cancel=new AbortController(), keys=Object.keys(plates) as K[];
  const decoded:Partial<Record<K,ImageBitmap>>={};
  function close(){
    for(const key of keys){decoded[key]?.close();delete decoded[key];}
  }
  async function read(key:K):Promise<SwatchDecodeOutcome>{
    try{
      const {path,w,h,bytes}=plates[key];
      const response=await fetch(resolve(path),{signal:cancel.signal});
      if(!response.ok)return 'failed';
      const blob=await response.blob();
      if(!live)return 'cancelled';
      if(blob.size!==bytes)return 'failed';
      const image=await createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
      if(!live||image.width!==w||image.height!==h){
        image.close();
        return live?'failed':'cancelled';
      }
      decoded[key]=image;
      return 'decoded';
    }catch{return live?'failed':'cancelled';}
  }
  const ready=Promise.all(keys.map(read)).then(states=>{
    if(live&&states.every(state=>state==='decoded')&&install(decoded as Record<K,ImageBitmap>)) redraw();
    else close();
    return Object.fromEntries(keys.map((key,i)=>[key,states[i]])) as Record<K,SwatchDecodeOutcome>;
  });
  return {ready,dispose(){
    if(!live)return;
    live=false;cancel.abort();close();
    // Active textures are disposed by the normal scene traversal.
  }};
}

export function villaPlate(map:ImageBitmap,name:string,linear:boolean) {
  const t=new THREE.Texture(map);
  t.name=name;t.flipY=false;
  t.colorSpace=linear?THREE.NoColorSpace:THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter;
  t.magFilter=THREE.LinearFilter;
  t.generateMipmaps=true;t.anisotropy=16;
  t.needsUpdate=true;
  return t;
}
