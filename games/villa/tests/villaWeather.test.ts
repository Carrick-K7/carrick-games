import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createVillaHome } from '../src/villaHome.js';
import { createVillaWeather } from '../src/villaWeather.js';
import { villaDawnMist } from '../src/villaWeatherMist.js';
import { fillVillaRain, villaRainAtWindow } from '../src/villaWeatherRain.js';
import { createVillaEnvelope, type VillaSurfaces } from '../src/villaEnvelope.js';
import { createVillaDrivingCourse } from '../src/villaDrivingCourse.js';
import { VILLA_ESTATE_BUILDINGS, villaTerrainHeight } from '../src/villaEstateLayout.js';
import { VILLA_BADMINTON } from '../src/villaBadmintonLayout.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';

function shader(material: THREE.Material) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const program = { uniforms: {}, vertexShader, fragmentShader } as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(program, {} as THREE.WebGLRenderer);
  return program;
}

function release(scene: THREE.Scene) {
  const materials = new Set<THREE.Material>(), maps = new Set<THREE.Texture>();
  scene.traverse(m => {
    if (!(m instanceof THREE.Mesh)) return;
    m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) materials.add(mat);
  });
  for (const m of materials) {
    for (const v of Object.values(m)) if (v instanceof THREE.Texture) maps.add(v);
    m.dispose();
  }
  maps.forEach(map => map.dispose());
  scene.clear();
}

describe('Villa window rain, wet paving and dawn banks', () => {
  it('hears exposed glazing at ear height, excluding the workshop partition and other floors', () => {
    const shade = { living: 1, master: 0, guest: 1 };
    const at = (x: number, y: number, z: number) => villaRainAtWindow({x,y,z},shade);
    expect(at(-8.5,1.7,8.6)).toBeLessThan(at(-19,1.7,8.6));
    expect(at(-19,5.2,8.6)).toBeGreaterThan(at(-19,5.2,-17.7));
    expect(at(-19,1.7,8.6)).toBeGreaterThan(.95);
    expect(at(-8,7.5,8.6)).toBe(0);
    expect(at(28,5.2,-5)).toBe(0);
    expect(at(28,5.2,5)).toBeGreaterThan(.95);
    expect(at(NaN,1,8)).toBe(0);
  });

  it('produces a bounded, non-silent rain bed with individual impacts', () => {
    const samples = new Float32Array(48000);
    fillVillaRain(samples,48000);
    let max = 0, squares = 0, mean = 0;
    for (const s of samples) { max = Math.max(max, Math.abs(s)); squares += s*s; mean += s; }
    const rms = Math.sqrt(squares / samples.length);
    expect(Math.abs(mean / samples.length)).toBeLessThan(.025);
    expect(rms).toBeGreaterThan(.08);
    expect(rms).toBeLessThan(.35);
    expect(max).toBeGreaterThan(rms * 3);
    expect(max).toBeLessThan(1);
  });

  it.each([false, true])('shares the surveyed facade and road lighting without changing geometry (software=%s)', software => {
    const scene = new THREE.Scene();
    const surfaces = Object.fromEntries(['oak','stone','plaster','glass','bronze','roof','exteriorTimber']
      .map(k => [k, new THREE.MeshStandardMaterial({ transparent: k === 'glass' })])) as VillaSurfaces;
    const shell = createVillaEnvelope(scene, surfaces);
    createVillaDrivingCourse(scene);
    const road = scene.getObjectByName('garden-road')!.children.find(o =>
      o instanceof THREE.Mesh && o.material.name === 'estate-road-asphalt') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    const chips = road.material.map;
    const glass = surfaces.glass;
    const sun = addSurveyedSun(scene, undefined, undefined, software, { value: .74 });
    try {
      const before = shader(glass), pavement = shader(road.material);
      const weather = createVillaWeather(scene, software);
      const pane = shader(glass), lane = shader(road.material);
      expect(pane.vertexShader).toBe(before.vertexShader);
      expect(lane.vertexShader).toBe(pavement.vertexShader);
      expect(pane.fragmentShader).toContain('gardenLight');
      expect(pane.fragmentShader).toContain('villaWetGlass(outgoingLight');
      expect(pane.fragmentShader).toContain('vMapUv.x > 2.5 && vMapUv.x < 7.5');
      expect(pane.fragmentShader).not.toContain('gl_FragCoord');
      expect(lane.fragmentShader).toContain('villaPathIrradiance');
      expect(lane.fragmentShader).toContain('estateSolarVisibility');
      expect(lane.fragmentShader).toContain('roughnessFactor = mix');
      expect(lane.fragmentShader.includes('#define VILLA_SHORT_RAIN')).toBe(software);
      expect(lane.uniforms.villaPathField).toBe(pavement.uniforms.villaPathField);
      expect(lane.uniforms.villaWetHorizon.value).toBe(glass.map);
      expect(lane.uniforms.villaWeather).toBe(pane.uniforms.villaWeather);
      expect(road.material.map).toBe(chips);
      expect(shader(surfaces.oak).uniforms.villaWeather).toBeUndefined();

      // Raycast through a living-room bay from each face. The 35 mm air
      // space and separate UV islands are the parallax shader's contract.
      shell.updateMatrixWorld(true);
      const ray = (z: number, direction: number) => new THREE.Raycaster(
        new THREE.Vector3(-18,1.48,z), new THREE.Vector3(0,0,direction), 0, 1.1,
      ).intersectObject(shell,true)[0];
      const a = ray(8,1), b = ray(10,-1);
      expect((a.object as THREE.Mesh).material).toBe(glass);
      expect((b.object as THREE.Mesh).material).toBe(glass);
      expect(Math.floor(a.uv!.x)).toBe(6);
      expect(Math.floor(b.uv!.x)).toBe(3);
      expect(b.point.z - a.point.z).toBeCloseTo(.035,5);

      const state = createVillaHome();
      state.clock.minute = 370; state.rain = .63; state.darkness = .41;
      const original = structuredClone(state), key = road.material.customProgramCacheKey();
      const version = road.material.version, climate = lane.uniforms.villaWeather.value;
      weather.update(305,state);
      expect(climate.toArray()).toEqual([65/240,.63,.41]);
      expect(lane.uniforms.villaRainScreen.value).toBe(false);
      expect(weather.beginRoadPass()).toBe(!software);
      expect(lane.uniforms.villaRainScreen.value).toBe(!software);
      expect(lane.fragmentShader).toContain('gl_FragColor.a=1.');
      expect(pane.fragmentShader).toContain('vec3 inside=refract(');
      expect(pane.fragmentShader).toContain('villaGardenView(outgoingLight');
      weather.endRoadPass();
      expect(lane.uniforms.villaRainScreen.value).toBe(false);
      const mist = scene.getObjectByName('villa-dawn-mist') as THREE.Mesh;
      expect(mist.visible).toBe(true);
      const uniform = mist.material.uniforms.air.value;
      const frozen = uniform.clone();
      for (let i = 0; i < 10; i++) weather.update(305,state);
      expect(state).toEqual(original);
      expect(uniform).toEqual(frozen);
      expect(road.material.version).toBe(version);
      expect(road.material.customProgramCacheKey()).toBe(key);
      state.clock.minute = 850; state.rain = 0;
      weather.update(307,state);
      expect(mist.visible).toBe(false);
      expect(climate.y).toBe(0);
      state.rain = Number.NaN; state.darkness = Infinity;
      weather.update(Infinity,state);
      expect(climate.toArray()).toEqual([0,0,0]);
    } finally { sun.dispose(); release(scene); }
  });

  it('keeps dawn mist grounded outside buildings and out of the global flight fog', () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x777777, 45, 650);
    const before = scene.fog.clone(), weather = createVillaWeather(scene);
    const mesh = scene.getObjectByName('villa-dawn-mist') as THREE.Mesh;
    try {
      expect(villaDawnMist(300,0)).toBe(0);
      expect(villaDawnMist(350,0)).toBeGreaterThan(villaDawnMist(320,0));
      expect(villaDawnMist(370,0)).toBe(1);
      expect(villaDawnMist(370,1)).toBeLessThan(.5);
      for (const minute of [0, 450, 720, 1080, 1320, NaN]) expect(villaDawnMist(minute,0)).toBe(0);
      const state = createVillaHome(); state.clock.minute = 365;
      weather.update(1,state);
      expect(scene.fog).toEqual(before);
      expect(mesh.material.depthTest).toBe(true);
      expect(mesh.material.depthWrite).toBe(false);
      expect(mesh.castShadow).toBe(false);
      const p = mesh.geometry.getAttribute('position');
      expect(p.count).toBeLessThan(600);
      for (let i = 0; i < p.count; i += 2) {
        const x = p.getX(i), z = p.getZ(i);
        expect(p.getY(i)).toBeCloseTo(villaTerrainHeight(x,z) - .6,3);
        expect(p.getY(i+1)).toBeGreaterThan(villaTerrainHeight(x,z));
        for (const b of [...VILLA_ESTATE_BUILDINGS, VILLA_BADMINTON.bounds]) {
          expect(x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ).toBe(false);
        }
      }
    } finally { release(scene); }
  });
});
