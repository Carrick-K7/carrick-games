import * as THREE from 'three';
import { finishTexture } from './villaWeatheredFinish.js';
import { VILLA_SEAT_CONTACTS } from './villaSeatPlate.js';
import { villaPlate, deliverVillaPlates } from './villaPlates.js';
import { installSurfaceFinish } from './villaSurfaceBounds.js';

// Fixed inserts only. The neutral coordinate of all other cuts is (-1,-1).
// Stop the lookup before one mip footprint consumes a 25-texel guard.
// The floor and the room-scale diffuse field keep their own response.
const below=`
  #ifdef USE_AOMAP
    float factor = texture2D(aoMap,vAoMapUv).r;
    float brush = 4096.*max(length(dFdx(vAoMapUv)),length(dFdy(vAoMapUv)));
    float tucked = step(0.,vAoMapUv.x)*(1.-smoothstep(11.,23.,brush));
    float loss = tucked * (1.-factor) * aoMapIntensity;
    // Interreflection between opposing fibres returns some light in
    // deep creases. The cubic remains monotone through full occlusion.
    loss *= 1.-.315*loss*loss;
    reflectedLight.indirectDiffuse *= 1.-.89*loss;
    reflectedLight.indirectSpecular *= 1.-.78*loss;
    reflectedLight.directDiffuse *= 1.-.49*loss;
  #endif`;

export function loadSeatContacts(m:THREE.MeshStandardMaterial,resolve:(path:string)=>string,redraw:()=>void){
  if(m.name!=='interior/sewn-textiles'||m.aoMap)throw Error('Occupied contact channel');
  const name='interior/occupied-seams';
  const neutral=finishTexture(name,1,1,new Uint8Array([255,255,255,255]),false);
  neutral.channel=3;
  m.aoMap=neutral;
  const previous=m.onBeforeCompile.bind(m), key=m.customProgramCacheKey();
  installSurfaceFinish(m,(shader,r)=>{
    previous(shader,r);
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',below);
  });
  m.customProgramCacheKey=()=>key+'|loose-contact-v1';
  return deliverVillaPlates(VILLA_SEAT_CONTACTS,resolve,({shade})=>{
    if(m.aoMap!==neutral)return false;
    const plate=villaPlate(shade,name,true);
    plate.channel=3;
    plate.wrapS=plate.wrapT=THREE.ClampToEdgeWrapping;
    m.aoMap=plate;
    neutral.dispose();
    return true;
  },redraw);
}
