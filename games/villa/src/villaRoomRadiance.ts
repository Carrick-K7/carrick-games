import * as THREE from 'three';
import { villaAtmosphere, type VillaHomeState } from './villaHome.js';
import { VILLA_LIGHT_GROUPS } from './villaHouseLights.js';
import { VILLA_RADIANCE_SITES as sites } from './villaRadianceSites.js';
import { VILLA_RADIANCE_MAPS } from './villaRadianceData.js';
import type { SwatchDecodeOutcome } from './villaSwatchLoader.js';

const phases = ['day','night','lit','garden'] as const;
const width = 680, height = 456, columns = 6, rows = 4;
type Phase = typeof phases[number];
type Layers = Record<Phase, SwatchDecodeOutcome>;

/** Each tile carries six GGX bands, with a two-pixel guard on all sides.
 * The on-disk sheets are lossless colourless data. Only copy whole tiles,
 * with no axis reversal, transfer function or filtering between rooms. */
export function scatterVillaRadiance(ctx: CanvasRenderingContext2D, bytes: Uint8Array, phase: number, scale: 1 | 4 = 1) {
  const w=width/scale, h=height/scale;
  const top=scale===1 ? 0 : phase*h*rows;
  for(let i=0;i<sites.length;i++){
    const x=i%columns, y=Math.floor(i/columns);
    const tile=ctx.getImageData(w*x,top+h*y,w,h);
    bytes.set(tile.data, (phase*sites.length+i)*w*h*4);
  }
}

export function loadVillaRoomRadiance(resolve:(file:string)=>string, onReady:()=>void) {
  const ambient = new THREE.Vector4(0,0,0,0);
  const lights = sites.map(()=>new THREE.Vector4());
  const map = { value: null as THREE.DataArrayTexture | null };
  const uniforms = {
    villaRoomAtlas: map, villaLocalClimate: { value: ambient }, villaLocalSources: { value:lights },
  };
  let released=false, suspended=false;
  const failures:Partial<Record<Phase,string>>={};
  const abort=new AbortController();
  async function read(phase:Phase, pixels:Uint8Array):Promise<SwatchDecodeOutcome>{
    const file=VILLA_RADIANCE_MAPS[phase];
    try {
      const response=await fetch(resolve(file.path),{signal:abort.signal});
      if(!response.ok)throw Error('HTTP '+response.status);
      const blob=await response.blob();
      if(released)return 'cancelled';
      if(blob.size!==file.bytes)throw Error('Sheet length '+blob.size);
      const bitmap=await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
      try {
        if(released)return 'cancelled';
        if(bitmap.width!==width*columns||bitmap.height!==height*rows)throw Error('Sheet size '+bitmap.width+'x'+bitmap.height);
        const plane=document.createElement('canvas');
        plane.width=bitmap.width;
        plane.height=bitmap.height;
        try {
          const ctx=plane.getContext('2d',{willReadFrequently:true})!;
          ctx.drawImage(bitmap,0,0);
          scatterVillaRadiance(ctx,pixels,phases.indexOf(phase));
        } finally {plane.width=plane.height=1;}
        return 'decoded';
      } finally {bitmap.close();}
    } catch(error) {
      if(released)return 'cancelled';
      failures[phase]=String(error);
      return 'failed';
    }
  }
  function install(pixels:Uint8Array<ArrayBuffer>, scale:1|4) {
    const texture=new THREE.DataArrayTexture(pixels,width/scale,height/scale,sites.length*phases.length);
    texture.name=scale===1?'residence/linear-radiance':'residence/opening-radiance';
    texture.colorSpace=THREE.NoColorSpace;
    texture.minFilter=texture.magFilter=THREE.LinearFilter;
    texture.generateMipmaps=false;
    texture.flipY=false;
    texture.needsUpdate=true;
    const old=map.value;
    map.value=texture;
    old?.dispose();
    onReady();
  }
  const needsField=()=>!released&&!suspended&&!map.value;
  function seed(ctx:CanvasRenderingContext2D) {
    if(!needsField())return;
    const pixels=new Uint8Array(width/4*height/4*4*sites.length*phases.length);
    for(let i=0;i<phases.length;i++)scatterVillaRadiance(ctx,pixels,i,4);
    install(pixels,4);
  }
  const ready:Promise<Layers>=(async()=>{
    const pixels=new Uint8Array(width*height*4*sites.length*phases.length);
    const outcomes=await Promise.all(phases.map(phase=>read(phase,pixels)));
    if(!released&&outcomes.every(o=>o==='decoded')){
      install(pixels,1);
    }
    return Object.fromEntries(phases.map((phase,i)=>[phase,outcomes[i]])) as Layers;
  })();

  function update(home:VillaHomeState) {
    if(!map.value||released||suspended)return;
    const a=villaAtmosphere(home);
    ambient.set(a.darkness,a.rain,a.twilight,1);
    for(const [i,[room]] of sites.entries()) {
      const {lighting,lightLevels}=home;
      const ceiling=lighting.ceilingLevels[room]??1;
      const practical=lighting.practicalLevels[room]??1;
      const indirect=lighting.indirectLevels[room]??1;
      const groups=VILLA_LIGHT_GROUPS[room];
      const strength=groups?.length===3 ? .58*ceiling+.26*practical+.16*indirect
        : groups?.length===2 ? .70*ceiling+.30*practical : ceiling;
      const level=(lightLevels[room]??0)*strength;
      const k=lighting.temperatures[room]??3200;
      const t=(k-3200)/(k<3200?1000:2300);
      const curtain=(room==='living'||room==='guest'||room==='master') ? home.curtainShade?.[room]??0 : 0;
      lights[i]!.set(level*(1-.15*t),level*(1+.19*t),level*(1+.49*t),curtain);
    }
  }
  return {
    uniforms,ready,update,failures,needsField,seed,
    suspendForBake(){suspended=true;ambient.w=0;},
    dispose(){
      if(released)return;
      released=true;
      abort.abort(); ambient.w=0;
      map.value?.dispose();
      map.value=null;
    },
  };
}

export type VillaRoomRadiance = ReturnType<typeof loadVillaRoomRadiance>;
