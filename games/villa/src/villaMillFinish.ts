import * as THREE from 'three';

export type InteriorStock = 'oak' | 'walnut' | 'limestone';
export const TIMBER_METRES = [1.8,.18] as const;
const grainSeed = (n:number) => { const h=Math.imul(n^(n>>>15),0x45d9f3b);return ((h^(h>>>16))>>>0)/4294967296; };
export function insideOccupiedFabric(x:number,y:number,z:number) {
  return y<7.16 && y>=-.015 && ((x>=-24.20 && x<=28.2 && z>=-18.2 && z<=9) || (x>=28.15 && x<=51.05 && z>=-12.05 && z<=2.04 && y<3.43));
}
/** Chart one workpiece before it is turned and set in the room. Opposed sawn
 * cheeks use the same gauge; the thin edge doesn't receive a whole board image.
 * The secondary channel distinguishes end/face grain and indoor/outdoor members
 * sharing a single material batch. It does not reserve a second geometry/pass. */
export function chartMillStock(g:THREE.BufferGeometry, stock:InteriorStock, inside:boolean, part:number, manual=false, teak=false) {
  const p=g.getAttribute('position'), n=g.getAttribute('normal'), uv=g.getAttribute('uv');
  const flags=new Float32Array(2*p.count);
  if(!inside&&!teak){for(let i=0;i<p.count;i++)flags[2*i]=-1;g.setAttribute('uv1',new THREE.BufferAttribute(flags,2));return;}
  g.computeBoundingBox();const box=g.boundingBox!,size=box.getSize(new THREE.Vector3());
  const axis=size.y>size.x&&size.y>size.z?1:size.z>size.x?2:0;
  const phase=grainSeed(part*61+5), across=grainSeed(part*31+1), tint=.85+.15*grainSeed(part*17+7);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
    const end=stock!=='limestone' && (axis===0?nx:axis===1?ny:nz)>.86;
    if(teak){
      // UV0 is also the measured, original terrace joinery chart. Store its
      // new metric coordinates in the two otherwise unused outdoor flags.
      // Along is within ±2 m on the longest member, across within ±1.1 m.
      const along=axis===0?x:axis===1?y:z, a=axis===0?z:x,b=axis===1?z:y;
      flags[2*i]=8+phase+(end?a:along/TIMBER_METRES[0]);
      flags[2*i+1]=across+(end?32+b:(a+b)/TIMBER_METRES[1]);
      continue;
    }
    if(!manual){
      if(stock==='limestone'){uv.setXY(i,(nx>ny&&nx>nz?z:x)+phase,(ny>nx&&ny>nz?z:y)+across);}
      else {const along=axis===0?x:axis===1?y:z, a=axis===0?z:x,b=axis===1?z:y;
        uv.setXY(i,end?a+phase:along/TIMBER_METRES[0]+phase,end?b+across:(a+b)/TIMBER_METRES[1]+across);}
    }
    flags[2*i]=tint;flags[2*i+1]=end&&!manual?1:0;
  }
  g.setAttribute('uv1',new THREE.BufferAttribute(flags,2));
}
export function tagMillMaterial(m:THREE.MeshStandardMaterial,kind:InteriorStock){m.userData.villaMillStock=kind;return m;}

/** Open oak pores return a broader, duller highlight than the waxed walnut.
 * Reuse the already filtered board sample for both stain and micro-roughness:
 * fine pores then fade at the same distance on both software and hardware.
 * The turned end rings are filtered separately. On hardware only, share the
 * oak normal already decoded for the building. Wax fills the finer pores. */
export function bindMillMaterial(m:THREE.MeshStandardMaterial,swatch:THREE.Texture,kind:InteriorStock,relief?:THREE.Texture){
  const prev=m.onBeforeCompile.bind(m), key=m.customProgramCacheKey();
  const wood = kind !== 'limestone';
  const raised = wood && !!relief;
  const continuous = raised && relief.userData.villaRelief === 'oak';
  if(raised){
    m.normalMap=relief;
    const scale=kind==='walnut'?.32:.69;
    m.normalScale.set(scale,scale);
  }
  m.onBeforeCompile=(s,renderer)=>{prev(s,renderer);s.uniforms.villaMillMap={value:swatch};
    s.uniforms.villaMillStain={value:new THREE.Color(kind==='walnut'?0x956d50:kind==='oak'?0xf6e6d0:0xf3eee4)};
    if(wood) s.uniforms.villaMillOil={value:kind==='walnut'?.38:.55};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\nvarying vec4 vMill;')
      .replace('#include <uv_vertex>',`#include <uv_vertex>
        if(uv1.x>4.) {
          float endGrain=step(16.,uv1.y);
          vMill=vec4(uv1-vec2(8.,32.*endGrain),1.92,endGrain);
        } else vMill=vec4(uv,uv1);
        ${continuous?'if(vMill.z>=0. && vMill.w<.5)vMill.y*=.25;':''}
        ${raised?'#ifdef USE_NORMALMAP\n vNormalMapUv=vMill.xy;\n #endif':''}`);
    const timber = `
      if(vMill.w>.5) {
        vec2 q=vMill.xy*vec2(1.,1.12);
        float age=length(q)*310.+.8*sin(q.x*16.);
        float ring=cos(age)*(.7+.3*cos(.47*age));
        face*=.89+.11*ring/(1.+fwidth(age));
      }
      float teak=step(1.5,vMill.z), board=vMill.z-teak;
      // Oiled exposed ends weather first. High summer grain stays honey
      // coloured while a silver-grey cast gathers in the dark open vessels.
      float pore=1.-smoothstep(.20,.50,face.g);
      vec3 stain=mix(villaMillStain,vec3(.84,.69,.52),teak);
      vec3 fibre=face*stain*board;
      fibre=mix(fibre,vec3(.31,.295,.26),teak*(.09+.22*pore+.19*vMill.w));
      diffuseColor.rgb=fibre*(1.08-.18*pore);
      millRoughness=mix(villaMillOil,.53,teak)+.21*pore+.09*vMill.w+.20*(1.-board);`;
    s.fragmentShader=s.fragmentShader.replace('#include <common>',
      '#include <common>\nuniform sampler2D villaMillMap;uniform vec3 villaMillStain;varying vec4 vMill;'+(wood?'\nuniform float villaMillOil;':''))
      .replace('#include <map_fragment>',`
      ${wood?'float millRoughness=roughness;':''}
      if(vMill.z<0.) {
        #include <map_fragment>
      } else {
        vec3 face=texture2D(villaMillMap,vMill.xy).rgb;
        ${wood ? timber : 'diffuseColor.rgb=villaMillStain*face*vMill.z;'}
      }`);
    if(wood)s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n roughnessFactor=millRoughness;');
    // Only sawn faces have corresponding long fibres in the normal swatch.
    // Preserve the turned end rings and the old poolside craft untouched.
    if(raised)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
      if(vMill.z>=0. && vMill.w<.5) {
        #include <normal_fragment_maps>
      }`);
  };m.customProgramCacheKey=()=>key+'|domestic-workpiece-v2-'+(wood?'timber':'stone')+(raised?'-relief':'')+(continuous?'-broad':'');m.needsUpdate=true;
}
