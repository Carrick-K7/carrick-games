import type * as THREE from 'three';

// The two basin feet (.16 × .115 m radii), mixers and walnut tray share a
// shelf. Confine the penumbra to that shelf's top after batching the stone.
const vanityShade = `
  if (vVanity.w > .99 && abs(vVanity.y) < .001) {
    vec2 q = vVanity.xz;
    float off = abs(q.x) - 1.04;
    float bowl = length(vec2(off, (q.y-.008)*1.39));
    float tap = length(vec2(off, q.y+.294));
    float tray = length(max(abs(q-vec2(.03,0.))-vec2(.41,.184),vec2(0.)));
    float contact = min(smoothstep(.128,.348,bowl), smoothstep(.026,.078,tap));
    contact = min(contact,smoothstep(.041,.097,tray));
    diffuseColor.rgb *= mix(.44,1.,contact);
  }`;

/** Use the same filtered grain for colour and gloss, including on software
 * WebGL. In the distance the pores resolve to an even satin reflection. */
export function bindSurfacePolish(m: THREE.MeshStandardMaterial) {
  const floor = m.name === 'inside/quartered-oak' || m.name === 'inside/honed-mineral-floor';
  const stone = m.userData.villaInteriorFinish === 'limestone';
  const wax = !!m.userData.villaCabinetWax;
  const shelf = m.userData.villaVanityTop as THREE.Vector3 | undefined;
  if (!stone && !floor && m.name !== 'Fitted timber') return;

  const key = m.customProgramCacheKey(), prev = m.onBeforeCompile.bind(m);
  const finish = stone ? `
    // Light chips are harder than the fine binder. Keep a soft ivory cast.
    float chip = smoothstep(.40,.70,sampledDiffuseColor.g);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.665,.606,.51), .31);
    float surfaceRoughness = mix(${floor ? '.62,.47' : '.47,.31'},chip);` : `
    float pore = 1.-smoothstep(.22,.48,sampledDiffuseColor.g);
    ${wax ? `
      // A thin, translucent, limed wax fills the darkest pores. Mix
      // before the vertex tint so the inset liner retains its stain.
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse*vec3(.55,.429,.317), .54);
    ` : 'diffuseColor.rgb *= mix(vec3(1.015,.991,.951),vec3(.84,.79,.75),pore);'}
    float surfaceRoughness = mix(${floor ? '.43,.66' : '.34,.58'},pore);`;
  m.onBeforeCompile = (s,renderer) => {
    prev(s,renderer);
    // Choose a slip on the flitch by permanent leaf number, never world
    // coordinates. The pores still meet the relief when the door turns.
    if (wax) s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #if defined(USE_INSTANCING) && defined(USE_MAP)
        vec2 slip = fract(float(gl_InstanceID) * vec2(.381966, .2786));
        vMapUv += slip;
        #ifdef USE_NORMALMAP
          vNormalMapUv += slip;
        #endif
      #endif`);
    if (shelf) {
      s.uniforms.villaShelf = {value:shelf};
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec3 villaShelf; varying vec4 vVanity;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vVanity=vec4(position-villaShelf,normal.y);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vVanity;');
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef USE_MAP
        ${finish}
        ${shelf ? vanityShade : ''}
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef USE_MAP
        roughnessFactor=surfaceRoughness;
        #endif`);
  };
  m.customProgramCacheKey=()=>key+'|villa-satin-'+(stone?'stone':'timber')+(floor?'-floor':shelf?'-shelf':wax?'-cabinet':'');
}
