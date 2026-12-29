import * as THREE from 'three';
import { VILLA_HOME_LIGHTS } from './villaHome.js';
import { tintVillaLamp } from './villaHouseLightOptics.js';

// The first index is never written. Ordinary linen (towels, cushions, curtains)
// always selects zero, even when every room light is on. UV0 stays the weave.
const circuits = new Map(VILLA_HOME_LIGHTS.map((room,i) => [room.id,i+1]));
export const villaShadeCircuit = (room: string) => circuits.get(room) ?? 0;
const pending = new WeakMap<THREE.MeshStandardMaterial, () => void>();

/** Bind after rigid indexing/range selection, before the survey wraps the
 * material. No vertex is moved; the existing diffuse weave is sampled only once. */
export function bindVillaLinenShade(material: THREE.MeshStandardMaterial): boolean {
  const install=pending.get(material); if(!install)return false;
  install(); return true;
}
export function createVillaLinenShades(material: THREE.MeshStandardMaterial) {
  const levels = {value:new Float32Array(circuits.size+1)}, active=new Map<string,number>();
  const tint={value:new THREE.Color('#ffd19c')};
  const balance={value:new Float32Array(3 * levels.value.length).fill(1)}, tone=new THREE.Color();
  let installed=false, retired=false, unhook: (()=>void) | undefined;
  const install=()=>{
    if(installed||retired)return;installed=true;
    material.userData.villaCoveredLamp='cloth';
    const previous=material.onBeforeCompile, previousKey=material.customProgramCacheKey, baseKey=previousKey.call(material);
    const patch: typeof previous = (s,r)=>{
      previous.call(material,s,r); if(retired)return;
      s.uniforms.villaClothLevels=levels;s.uniforms.villaClothTint=tint;s.uniforms.villaClothBalance=balance;
      s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
        #ifndef USE_UV1
        attribute vec2 uv1;
        #endif
        uniform float villaClothLevels[${levels.value.length}];
        uniform vec3 villaClothBalance[${levels.value.length}]; varying vec3 vVillaShadeLevel; varying float vVillaDiffuser;`)
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvVillaDiffuser=step(.5,uv1.x);vVillaShadeLevel=villaClothLevels[int(uv1.x)]*villaClothBalance[int(uv1.x)]*max(0.,1.+uv1.y);');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 villaClothTint; varying vec3 vVillaShadeLevel; varying float vVillaDiffuser;')
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (villaClothTint * vVillaShadeLevel);');
    };
    const key=()=>baseKey+'|villa-linen-shade-v3';material.onBeforeCompile=patch;material.customProgramCacheKey=key;material.needsUpdate=true;
    unhook=()=>{if(material.onBeforeCompile===patch){material.onBeforeCompile=previous;delete material.userData.villaCoveredLamp;}if(material.customProgramCacheKey===key)material.customProgramCacheKey=previousKey;};
  };
  pending.set(material,install);
  material.addEventListener('dispose',function retire(){
    retired=true;levels.value.fill(0);active.clear();pending.delete(material);unhook?.();material.removeEventListener('dispose',retire);
    // Texture, merged geometry and any outer survey hook remain owned by their respective scene systems.
  });
  return {
    chart(g: THREE.BufferGeometry, room?: string) {
      const id=room?villaShadeCircuit(room):0,uv1=new Float32Array(2*g.getAttribute('position').count);
      if(room&&id){
        active.set(room,id);
        const beam:Float32Array|undefined=g.userData.villaShadeFalloff;
        if(beam && beam.length*2!==uv1.length)throw Error('Unmatched lamp cut');
        for(let i=0;i<uv1.length;i+=2){
          uv1[i]=id;
          if(beam)uv1[i+1]=beam[i/2]-1;
        }
      }
      delete g.userData.villaShadeFalloff;
      // A standard static UV attribute is retained by the exact-tuple indexer;
      // even coincident vertices on two circuits may not be welded together.
      g.setAttribute('uv1',new THREE.BufferAttribute(uv1,2));
    },
    update(night: number, level: (room:string)=>number, temperatures?: Readonly<Record<string,number>>) {
      for (const [room,id] of active) {
        levels.value[id]=level(room)*night*(room==='guest'||room==='master'?.21:.36);
        // Apply the dimmer to the tagged fabric in the vertex stage. Ordinary
        // upholstery keeps the untouched, non-emitting zero circuit.
        tintVillaLamp(tone.copy(tint.value), temperatures?.[room] ?? 3200);
        balance.value[id * 3] = tone.r / tint.value.r;
        balance.value[id * 3 + 1] = tone.g / tint.value.g;
        balance.value[id * 3 + 2] = tone.b / tint.value.b;
      }
    },
  };
}
