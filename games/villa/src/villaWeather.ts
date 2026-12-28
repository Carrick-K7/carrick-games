import * as THREE from 'three';
import type { VillaHomeState } from './villaHome.js';
import { SOUTH_ROADS } from './villaSouthRoads.js';
import { createVillaDawnMist } from './villaWeatherMist.js';
import { villaWetGlassFinish, villaWetGlassGLSL } from './villaWeatherGlass.js';
import { villaWetRoadGLSL, villaWetRoadReflection, villaWetRoadSurface } from './villaWeatherRoad.js';

const seed = `
  uniform vec3 villaWeather; // simulation phase, rain, darkness
  vec3 villaRainSeed(vec2 cell) {
    vec3 p = fract(cell.xyx * vec3(.1031,.1030,.0973));
    p += dot(p,p.yxz+33.33);
    return fract((p.xxy+p.yxx)*p.zyx);
  }`;

type Weather = Pick<VillaHomeState, 'rain' | 'darkness' | 'clock'>;
const finish = new Map([
  ['estate-road-asphalt', 1], ['estate-road-edge-paint', .93], ['estate-road-shoulder', .4],
  ['exterior/honed-limestone', .71], ['brook-walk/weathered-warm-grey-gritstone', .51],
]);
const southRoads = new Set(SOUTH_ROADS.map(r => r.name));
const saturate = (n: number) => Number.isFinite(n) ? THREE.MathUtils.clamp(n, 0, 1) : 0;

/** Install after the light survey and before sealing the static view. These
 * hooks preserve all vertex work, shadow receivers and the reflection map
 * already owned by the facade. The only new draw is the dawn mist. */
export function createVillaWeather(scene: THREE.Scene, software = false) {
  const climate = { value: new THREE.Vector3() };
  const mist = createVillaDawnMist(scene);
  const road = new Map<THREE.MeshStandardMaterial, number>();
  let glass: THREE.MeshStandardMaterial | undefined;
  let south: THREE.MeshStandardMaterial | undefined;
  scene.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
    const m = mesh.material;
    if (mesh.parent?.name === 'villa-fabric-and-joinery' && m.transparent && m.map?.name === 'exterior/sky-ridge-coppice') glass = m;
    const wetness = finish.get(m.name);
    if (wetness) road.set(m, wetness);
    if (mesh.parent?.name === 'estate / east drive') road.set(m, 1);
    if (mesh.parent?.name === 'south-park' && southRoads.has(mesh.name)) {
      // All road sectors already share a dedicated finish. Keep its grain
      // hook when attaching the wet film, without touching the shared turf.
      south ??= m;
      road.set(south, 1);
    }
  });

  const wetPass={value:false};
  function bind(material: THREE.MeshStandardMaterial, horizon: THREE.Texture, wetness?: number) {
    const previous = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey();
    const pane = wetness === undefined;
    const header = (software ? '#define VILLA_SHORT_RAIN\n' : '') + seed;
    const prefix = pane ? villaWetGlassGLSL :
      (material === south ? '\n#define VILLA_MIXED_VERGE\n' : '') + `
        const float villaPaving = ${wetness.toFixed(2)};
        ${villaWetRoadGLSL}`;
    material.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      shader.uniforms.villaWeather = climate;
      if (!pane){
        shader.uniforms.villaWetHorizon={value:horizon};
        shader.uniforms.villaRainScreen=wetPass;
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${header}\n${prefix}\n`)
        .replace('#include <opaque_fragment>', pane ? villaWetGlassFinish : villaWetRoadReflection);
      if (!pane) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', villaWetRoadSurface);
    };
    material.customProgramCacheKey = () => `${key}|weather-v2/${software}/${wetness ?? 'pane'}/${material === south}`;
    material.needsUpdate = true;
  }

  if (glass?.map) {
    bind(glass, glass.map);
    for (const [m, wetness] of road) bind(m, glass.map, wetness);
  }

  return {
    beginRoadPass(){return wetPass.value=!software && climate.value.y>.001;},
    endRoadPass(){wetPass.value=false;},
    update(time: number, home: Weather) {
      const seconds = Number.isFinite(time) ? Math.max(0, time) : 0;
      const rain = saturate(home.rain), dark = saturate(home.darkness);
      climate.value.set((seconds % 240) / 240, rain, dark);
      mist(seconds, home.clock.minute, rain, dark);
    },
  };
}
