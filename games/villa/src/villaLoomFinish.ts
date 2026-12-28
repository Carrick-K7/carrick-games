import * as THREE from 'three';
import { VILLA_LOOM_CARDS as plates } from './villaLoomCards.js';
import type { SwatchDecodeOutcome } from './villaSwatchLoader.js';

/** The rug drawing and four fibre families use the original UV0 and UV1.
 * Replace the two small data maps together, after the last successful decode.
 * Keep source bitmaps alive for context restoration until scene disposal. */
export function loadVillaLoom(material:THREE.MeshStandardMaterial, resolve:(path:string)=>string, redraw:()=>void) {
  let live=true;
  const cancel=new AbortController();
  const from=material.map, oldPile=material.bumpMap;
  const keys=['dye','pile'] as const;
  type Key=typeof keys[number];
  const decoded:Partial<Record<Key,ImageBitmap>>={};
  const close=()=>{
    for(const key of keys){decoded[key]?.close();delete decoded[key];}
  };
  async function read(key:Key):Promise<SwatchDecodeOutcome>{
    const {path,bytes,w,h}=plates[key];
    try{
      const response=await fetch(resolve(path),{signal:cancel.signal});
      if(!response.ok)return 'failed';
      const data=await response.blob();
      if(!live)return 'cancelled';
      if(data.size!==bytes)return 'failed';
      const image=await createImageBitmap(data,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
      if(!live||image.width!==w||image.height!==h){
        image.close();
        return live?'failed':'cancelled';
      }
      decoded[key]=image;
      return 'decoded';
    } catch {return live?'failed':'cancelled';}
  }
  function texture(key:Key) {
    const t=new THREE.Texture(decoded[key]!);
    t.name='interior/loom-'+key;
    t.channel=key==='pile'?1:0;
    t.colorSpace=key==='pile'?THREE.NoColorSpace:THREE.SRGBColorSpace;
    t.wrapS=THREE.RepeatWrapping;
    t.wrapT=THREE.ClampToEdgeWrapping;
    t.minFilter=THREE.LinearMipmapLinearFilter;
    t.magFilter=THREE.LinearFilter;
    t.flipY=false;t.generateMipmaps=true;t.anisotropy=16;
    t.needsUpdate=true;
    return t;
  }
  const ready=Promise.all(keys.map(read)).then(([dye,pile])=>{
    if(live && dye==='decoded' && pile==='decoded' &&
      material.map===from && material.bumpMap===oldPile && material.roughnessMap===oldPile) {
      material.map=texture('dye');
      material.bumpMap=material.roughnessMap=texture('pile');
      // Channels and sampler types are identical. No program recompilation.
      from?.dispose();oldPile?.dispose();
      redraw();
    } else close();
    return {dye,pile};
  });
  return {
    ready,
    dispose(){
      if(!live)return;
      live=false;cancel.abort();close();
      // Active textures are owned by the ordinary scene traversal.
    },
  };
}
