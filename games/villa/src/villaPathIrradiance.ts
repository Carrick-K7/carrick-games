import * as THREE from 'three';
import { VILLA_PATH_LIGHTS, villaPathLobe } from './villaPathLights.js';
import { VILLA_ESTATE_BUILDINGS } from './villaEstateLayout.js';
import { VILLA_BADMINTON } from './villaBadmintonLayout.js';

// 0.50 m texels across the house grounds and brook only. This is incident
// light, not baked colour, an image of the lawn or a new floor/decal mesh.
export const VILLA_PATH_FIELD = { x: -32, z: -60, width: 96, depth: 88, pitch: .5, max: 2.4 } as const;
const receivers = new Set(['living-lawn','rooted-verge-blades','estate-road-asphalt','estate-road-shoulder','estate-road-edge-paint',
  'stream-bridge-timber','stream-bridge-framing','stream-walking-gravel','stream-walking-gravel/loose-stone','garden-workcourt-grit',
  'estate-walking-gravel','estate-walking-gravel/loose-stone','exterior/honed-limestone','exterior/bedded-stone']);
export const receivesVillaPathLight = (m: THREE.Material) => m.userData.villaPathReceiver === true || receivers.has(m.name);

export function createVillaPathField() {
  const f=VILLA_PATH_FIELD, cols=f.width/f.pitch, rows=f.depth/f.pitch, sum = new Float32Array(rows*cols);
  const buildings=[...VILLA_ESTATE_BUILDINGS,VILLA_BADMINTON.bounds];
  for(const s of VILLA_PATH_LIGHTS) {
    if(s.kind==='pier') continue;
    const reach=Math.max(s.run,s.spread), cx=s.bulb.x+s.throw*s.dx, cz=s.bulb.z+s.throw*s.dz;
    const x0=Math.max(0,Math.floor((cx-reach-f.x)/f.pitch)), x1=Math.min(cols-1,Math.floor((cx+reach-f.x)/f.pitch));
    const z0=Math.max(0,Math.floor((cz-reach-f.z)/f.pitch)), z1=Math.min(rows-1,Math.floor((cz+reach-f.z)/f.pitch));
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const x=f.x+(i+.5)*f.pitch,z=f.z+(j+.5)*f.pitch;
      if(!buildings.some(b=>x>=b.minX && x<=b.maxX && z>=b.minZ && z<=b.maxZ)) sum[j*cols+i]+=villaPathLobe(s,x,z);
    }
  }
  const texels=Uint8Array.from(sum,v=>Math.round(Math.min(v/f.max,1)*255));
  const map = new THREE.DataTexture(texels,cols,rows,THREE.RedFormat,THREE.UnsignedByteType);
  map.name='courtyard/shielded-path-irradiance'; map.minFilter=map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=false; map.needsUpdate=true; return map;
}
const f=VILLA_PATH_FIELD;
export const VILLA_PATH_FIELD_GLSL = `
  uniform sampler2D villaPathField;
  uniform float villaPathLevel;
  vec3 villaPathIrradiance(vec3 p,float up) {
    vec2 uv=(p.xz-vec2(${f.x}.0,${f.z}.0))/vec2(${f.width}.0,${f.depth}.0);
    if (villaPathLevel<=0. || p.y>.32 || p.y<-.12 || up<=0. || any(lessThanEqual(uv,vec2(0.))) || any(greaterThanEqual(uv,vec2(1.)))) return vec3(0.);
    return (texture2D(villaPathField,uv).r*${f.max}*up*villaPathLevel)*vec3(1.0,.665,.365);
  }`;
