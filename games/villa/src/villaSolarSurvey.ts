import { screenNearLamp } from './villaLocalLampLoop.js';
import { filterVillaMetalLight } from './villaMetalOptics.js';
import * as THREE from 'three';
import { createIndoorContacts, createNeutralIndoorContacts, VILLA_RUG_CONTACT_GLSL, VILLA_FLOOR_CONTACT_GLSL } from './villaInteriorContacts.js';
import type { VillaRoomRadiance } from './villaRoomRadiance.js';
import { VILLA_APPLY_RADIANCE, VILLA_ROOM_RADIANCE, VILLA_FACADE_RADIANCE } from './villaRadianceShader.js';
import { VILLA_FINE_BYTES_LENGTH, VILLA_FINE_PATH } from './villaFineContactData.js';
import { VILLA_CONTACT_BYTES_LENGTH, VILLA_CONTACT_PATH } from './villaInteriorContactData.js';
import { createVillaInteriorDaylight, VILLA_INTERIOR_DAYLIGHT_GLSL, VILLA_INTERIOR_DAYLIGHT_VERTEX_GLSL } from './villaInteriorDaylight.js';
import { VILLA_SUN_BYTES_LENGTH, VILLA_SUN_PATH } from './villaSunSurveyData.js';
import { profileBand } from './villaProfileViewport.js';
import { allowVillaWallLighting } from './villaWallVisibility.js';
import { villaLocalLampCount, villaLocalLampLoop } from './villaLocalLampLoop.js';
import { VILLA_HOUSE_BOUNCE_GLSL, type VillaHouseBounce } from './villaHouseLightOptics.js';
import { createVillaPathField, receivesVillaPathLight, VILLA_PATH_FIELD_GLSL } from './villaPathIrradiance.js';

/** The software bridge does not render a live shadow pass. Its outdoor sun uses a baked
 * orthographic depth field of the *actual fixed meshes*, including their cut-out leaves.
 * It is not a painted contact blob, and never freezes vehicles, animals or doors in place.
 * Hardware uses live shadows inside its measured shadow-camera window and blends smoothly
 * into this static field outside that window, never applying the two direct shadows twice. */
export const VILLA_SUN_FIELD = { left: -48, top: -70, width: 128, depth: 256, cols: 1024, rows: 2048, minY: -2, maxY: 16, dx: -24 / 26, dz: 24 / 26 } as const;
export function unpackSurvey(data: Uint8Array, size: number) {
  const out = new Uint8Array(size); let i = 0, n = 0;
  while (i < data.length) {
    const k = data[i++]!, len = (k & 127) + 1;
    if (n + len > size) throw new Error('oversized solar survey record');
    if (k & 128) {
      if (i >= data.length) throw new Error('incomplete solar survey run');
      out.fill(data[i++]!, n, n + len);
    } else {
      if (i + len > data.length) throw new Error('incomplete solar survey literal');
      out.set(data.subarray(i, i + len), n); i += len;
    }
    n += len;
  }
  if (n !== size) throw new Error('incomplete solar survey');
  return out;
}

type SurveyOutcome = 'decoded' | 'failed' | 'cancelled';

function createNeutralSunMap(): THREE.DataTexture {
  const map = new THREE.DataTexture(Uint8Array.of(0), 1, 1, THREE.RedFormat);
  map.name = 'estate/static-sun-heights-fallback';
  map.generateMipmaps = false;
  map.minFilter = map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}

function createSunSurveyTexture(packed: Uint8Array): THREE.DataTexture {
  const f = VILLA_SUN_FIELD;
  const map = new THREE.DataTexture(unpackSurvey(packed, f.rows * f.cols), f.cols, f.rows, THREE.RedFormat);
  map.name = 'estate/static-sun-heights';
  map.generateMipmaps = false;
  map.minFilter = map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}

export function addSurveyedSun(
  root: THREE.Scene,
  resolveAsset?: (path: string) => string,
  onReady?: () => void,
  softwareSurvey = false,
  pathLampLevel?: THREE.IUniform<number>,
  houseBounce?: VillaHouseBounce,
  fineContacts = false,
  radiance?: VillaRoomRadiance,
) {
  const f = VILLA_SUN_FIELD;
  let sunMap = createNeutralSunMap();
  let contactMap = createNeutralIndoorContacts();
  const sunUniform = { value: sunMap as THREE.DataTexture | null };
  const contactUniform = { value: contactMap as THREE.DataTexture | null };
  const room = createVillaInteriorDaylight();
  const strength = { value: .90 }, seen = new Set<THREE.Material>();
  const pathMap = { value: pathLampLevel ? createVillaPathField() as THREE.DataTexture | null : null };
  const fn = `uniform int villaLocalLightCount; uniform sampler2D villaSunDepth; uniform float villaSunStrength; varying vec3 vEstateSun;
    #ifdef USE_SHADOWMAP
    varying float vEstateRoomFacing;
    #endif
    float villaSunLit(vec2 p,float y){float h=texture2D(villaSunDepth,p).r;return 1.0-smoothstep(.02,.19,(h*${f.maxY - f.minY}.0+(${f.minY}.0))-y);}
    float estateSolarVisibility(){vec3 p=vEstateSun;
      if (p.y<7.16 && ((p.x>-24.25 && p.x<28.25 && p.z>-18.25 && p.z<9.02) || (p.x>28.15 && p.x<51.05 && p.z>-12.05 && p.z<2.04))) return 1.0;
      vec2 u=(p.xz-vec2(${f.dx},${f.dz})*p.y-vec2(${f.left}.0,${f.top}.0))/vec2(${f.width}.0,${f.depth}.0);
      if(any(lessThan(u,vec2(.001)))||any(greaterThan(u,vec2(.999))))return 1.;
      vec2 sz=vec2(${f.cols}.0,${f.rows}.0),px=u*sz-.5,fractXY=fract(px),q=(floor(px)+.5)/sz,stepUV=1./sz;float plane=p.y+.075;
      float sun=mix(mix(villaSunLit(q,plane),villaSunLit(q+vec2(stepUV.x,0.),plane),fractXY.x),mix(villaSunLit(q+vec2(0.,stepUV.y),plane),villaSunLit(q+stepUV,plane),fractXY.x),fractXY.y);
      return mix(1.,sun,villaSunStrength);
    }`;
  // Only replace the SUN term in the physical light loop. Point lights, local
  // screens and fitted LEDs never pass through the room or outdoor shadow field.
  // Smoothly blend the outer 5% of the live shadow frustum into the static survey
  // so camera-following directional shadows never exhibit a hard seam at the edge.
  const stockShadow = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  const liveExpr = stockShadow.slice('directLight.color *= '.length, -1);
  const cove = houseBounce ? 'vec3 houseReturn = villaHouseBounce(vEstateSun, roomLight);\n' : '';
  // A ceiling lamp cannot see through a couch or the plinth of a cabinet.
  // Restrict the contact term to the local points. Sun already has the
  // measured green channel, and glowing fittings must retain their emission.
  const loop = villaLocalLampLoop(THREE.ShaderChunk.lights_fragment_begin, softwareSurvey);
  const local = fineContacts ? loop.split('getPointLightInfo( pointLight, geometryPosition, directLight );').join(
    'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= .19 + .81 * floorLight.r;') : loop;
  const lights = 'vec3 roomLight = villaRoomLight(vEstateSun);vec2 floorLight=villaFixedFloor(vEstateSun,roomLight.b);roomLight.r=min(roomLight.r,mix(1.,floorLight.g,villaRoomClimate.x));\n' + cove + local.replace(stockShadow, `{
    vec3 win=vDirectionalShadowCoord[ i ].xyz/vDirectionalShadowCoord[ i ].w;
    vec3 edge=min(win,vec3(1.)-win);
    float liveBlend=smoothstep(0.0,0.05,min(edge.x,edge.y))*step(0.0,edge.z);
    float liveLight=liveBlend>0.0 ? ${liveExpr} : 1.0;
    if(roomLight.b>.5) directLight.color *= mix(roomLight.r, min(liveLight,roomLight.r), liveBlend);
    else directLight.color *= mix(estateSolarVisibility(), liveLight, liveBlend);
  }
  #else
    directLight.color *= roomLight.b>.5 ? roomLight.r : estateSolarVisibility();`);
  const wireReceiver = (mat: THREE.Material) => {
    if (seen.has(mat) || (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshLambertMaterial) && !(mat instanceof THREE.MeshPhongMaterial))) return;
    seen.add(mat);
    const original = mat.onBeforeCompile, prev = original.bind(mat), key = mat.customProgramCacheKey();
    const band = softwareSurvey ? profileBand(mat) : undefined;
    const hairline = !!mat.userData.villaMilledShadow && !softwareSurvey;
    const pathReceiver = !!pathLampLevel && receivesVillaPathLight(mat);
    const localRadiance = radiance && mat instanceof THREE.MeshStandardMaterial &&
      (mat.roughness < .87 || mat.roughnessMap || mat.normalMap || mat.metalness > 0) ? radiance : null;
    const facade = localRadiance && mat.userData.villaFacadeField === true && mat.name !== 'villa/glass-walkway-canopy';
    const rugs = mat.name === 'interior/sewn-textiles';
    const chalk = mat.name === 'inside/chalk-soffit';
    const shade = mat.userData.villaCoveredLamp;
    const screened = chalk||shade ? screenNearLamp(lights,chalk,shade==='shared',shade==='cloth') : lights;
    mat.onBeforeCompile = (shader, renderer) => {
      prev(shader, renderer);
      if (rugs) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n' + VILLA_RUG_CONTACT_GLSL);
      if(pathReceiver) { shader.uniforms.villaPathLevel = pathLampLevel!; shader.uniforms.villaPathField = pathMap; }
      if (localRadiance) Object.assign(shader.uniforms, localRadiance.uniforms);
      if (houseBounce) Object.assign(shader.uniforms, houseBounce);
      shader.uniforms.villaLocalLightCount = villaLocalLampCount(shader.uniforms.pointLights);
      shader.uniforms.villaSunDepth = sunUniform;
      shader.uniforms.villaFloorContact = contactUniform;
      shader.uniforms.villaSunStrength = strength;
      Object.assign(shader.uniforms, room.uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEstateSun;\n' + VILLA_INTERIOR_DAYLIGHT_VERTEX_GLSL).replace('#include <project_vertex>', `#include <project_vertex>
        vec4 vSunLocal=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          vSunLocal=instanceMatrix*vSunLocal;
        #endif
        vEstateSun=(modelMatrix*vSunLocal).xyz;
        vEstateRoomFacing=0.0;
        #ifdef USE_SHADOWMAP
          vEstateRoomFacing=villaRoomFacing(vEstateSun,transformNormalByInverseViewMatrix(transformedNormal,viewMatrix));
        #endif`);
      // On uninterrupted chalk the lowest two 5-bit return levels read as
      // stains. Ease only their contrast; sealed rooms, sun and lamps retain
      // their own responses. Keep the original single room-field fetch.
      const finishLight = chalk ? screened + `
        roomLight.g = mix(.11 * roomLight.g / (.018 + roomLight.g), roomLight.g, smoothstep(.085,.225,roomLight.g));
      ` : screened;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + fn + VILLA_FLOOR_CONTACT_GLSL + VILLA_INTERIOR_DAYLIGHT_GLSL + (localRadiance ? VILLA_ROOM_RADIANCE : '') + (facade ? VILLA_FACADE_RADIANCE : '') + (houseBounce ? VILLA_HOUSE_BOUNCE_GLSL : '') + (pathReceiver ? VILLA_PATH_FIELD_GLSL : '')).replace('#include <lights_fragment_begin>', finishLight).replace('#include <lights_fragment_end>', `#if defined(RE_IndirectDiffuse)
      if(roomLight.b>.5){float roomNY=dot(geometryNormal,viewMatrix[1].xyz);
        #ifdef USE_SHADOWMAP
        vec3 roomTransfer=villaRoomIrradiance(roomLight,roomNY,vEstateRoomFacing);
        #else
        vec3 roomTransfer=villaRoomIrradiance(roomLight,roomNY);
        #endif
        irradiance=(irradiance*roomTransfer+PI*villaRoomReturn(roomLight,roomNY)${houseBounce?'+PI*houseReturn':''})*floorLight.r;iblIrradiance*=roomTransfer*floorLight.r;}
      ${pathReceiver?'else irradiance+=villaPathIrradiance(vEstateSun,dot(geometryNormal,viewMatrix[1].xyz));':''}
      #endif
      #if defined(RE_IndirectSpecular) && defined(STANDARD)
      if(roomLight.b>.5){float roomReflectionY=dot(reflect(-geometryViewDir,geometryNormal),viewMatrix[1].xyz);
        radiance+=villaRoomReflection(roomLight,roomReflectionY,material.roughness)*floorLight.r;
        ${localRadiance ? VILLA_APPLY_RADIANCE : ''}
      }
      #endif
      #include <lights_fragment_end>`);
      if (band) {
        shader.uniforms.villaClipWidth = band.scale;
        shader.vertexShader = 'uniform float villaClipWidth;\n' + shader.vertexShader.replace(
          '#include <project_vertex>', '#include <project_vertex>\n gl_Position.xy /= villaClipWidth;');
      }
      if(hairline)shader.fragmentShader=filterVillaMetalLight(shader.fragmentShader);
    };
    if (band) band.receiver = mat.onBeforeCompile;
    allowVillaWallLighting(mat, original);
    mat.customProgramCacheKey = () => key + '|estate-sun-and-room-field-v4|local-lamp-loop-v1' + (softwareSurvey?'|unshadowed-visible-v1':'') + (pathReceiver?'|path-irradiance-v1':'') + (houseBounce?'|house-bounce-v1':'') + (localRadiance?'|measured-room-v1':'') + (facade?'|measured-garden-v1':'') + (fineContacts?'|fine-contact-v1':'') + (rugs?'|wool-contact-v1':'') + (chalk?'|chalk-v2':shade==='cloth'?'|cloth-aperture-v1':shade==='shared'?'|baffled-shared-v1':shade?'|baffled-v1':'') + (hairline?'|hairline-v1':'') + (band?'|wide-profile-v1':'');
    mat.needsUpdate = true;
  };
  root.traverse(object => {
    if (object instanceof THREE.Mesh && object.receiveShadow) {
      for (const mat of Array.isArray(object.material) ? object.material : [object.material]) wireReceiver(mat);
    }
  });

  const abort = new AbortController();
  let disposed = false;
  const fetchBinary = async (path: string, expectedBytes: number): Promise<Uint8Array | null> => {
    if (disposed || abort.signal.aborted || !resolveAsset || typeof fetch !== 'function') return null;
    try {
      const response = await fetch(resolveAsset(path), { signal: abort.signal });
      if (!response.ok) return null;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (abort.signal.aborted || disposed || bytes.byteLength !== expectedBytes) return null;
      return bytes;
    } catch { return null; }
  };

  const ready: Promise<{ sun: SurveyOutcome; contact: SurveyOutcome }> = (async () => {
    if (!resolveAsset || typeof fetch !== 'function') return { sun: 'failed', contact: 'failed' };
    const [sunBytes, contactBytes] = await Promise.all([
      fetchBinary(VILLA_SUN_PATH, VILLA_SUN_BYTES_LENGTH),
      fineContacts ? fetchBinary(VILLA_FINE_PATH, VILLA_FINE_BYTES_LENGTH) : fetchBinary(VILLA_CONTACT_PATH, VILLA_CONTACT_BYTES_LENGTH),
    ]);
    if (disposed || abort.signal.aborted) return { sun: 'cancelled', contact: 'cancelled' };
    let sunOutcome: SurveyOutcome = 'failed', contactOutcome: SurveyOutcome = 'failed';
    if (sunBytes) {
      try {
        const decoded = createSunSurveyTexture(sunBytes);
        const previous = sunMap; sunMap = decoded; sunUniform.value = decoded; previous.dispose();
        sunOutcome = 'decoded';
      } catch { sunOutcome = 'failed'; }
    }
    if (contactBytes) {
      try {
        const decoded = createIndoorContacts(unpackSurvey, contactBytes, fineContacts);
        const previous = contactMap; contactMap = decoded; contactUniform.value = decoded; previous.dispose();
        contactOutcome = 'decoded';
      } catch { contactOutcome = 'failed'; }
    }
    if (sunOutcome === 'decoded' || contactOutcome === 'decoded') onReady?.();
    return { sun: sunOutcome, contact: contactOutcome };
  })();

  return {
    get map() { return sunMap; },
    get contact() { return contactMap; },
    ready,
    strength,
    room,
    wireReceiver,
    dispose() {
      if (disposed) return;
      disposed = true;
      abort.abort();
      seen.clear();
      sunUniform.value = null;
      contactUniform.value = null;
      sunMap.dispose();
      pathMap.value?.dispose(); pathMap.value=null;
      contactMap.dispose();
      room.dispose();
    },
  };
}
