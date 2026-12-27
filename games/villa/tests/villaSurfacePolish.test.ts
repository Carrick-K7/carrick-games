import * as THREE from 'three';
import { expect, it } from 'vitest';
import { bindRoomSurfaces } from '../src/villaInteriorSurfaces.js';
import { roomFinishes } from '../src/villaRoomLining.js';
import { fittedVeneer } from '../src/villaCabinetDressings.js';
import { createVillaSuiteFittings } from '../src/villaSuiteFittings.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';

it('uses the original three swatches and separates vanity, stone, plank and cabinet finishes', () => {
  const scene = new THREE.Scene();
  createVillaSuiteFittings(scene);
  const fits = roomFinishes();
  const survey = addSurveyedSun(scene);
  const maps = {oak:new THREE.Texture(), limestone:new THREE.Texture(), plaster:new THREE.Texture()};
  const wood = fittedVeneer('#aa805d',0xffefde);
  const samples = [wood,fits.floor.plank,fits.floor.terrazzo];
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), samples));
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>(Object.values(maps));
  let shelf: THREE.MeshStandardMaterial | undefined;
  try {
    bindRoomSurfaces(scene, maps, null);
    for (const surface of [fits.wall, fits.ceiling]) {
      survey.wireReceiver(surface);
      const shader = {...THREE.ShaderLib.standard, uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
      surface.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
      expect(shader.fragmentShader.match(/texture\(villaRoomField,/g)).toHaveLength(1);
      expect(shader.fragmentShader.includes('roomLight.g = mix(')).toBe(surface===fits.ceiling);
    }
    expect(fits.wall.customProgramCacheKey()).not.toBe(fits.ceiling.customProgramCacheKey());
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      geometries.add(o.geometry);
      for (const m of [o.material].flat()) {
        materials.add(m);
        if (m.userData.villaVanityTop) shelf=m;
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
      }
    });
    const centre=scene.getObjectByName('suite/double-vanity')!.position;
    expect(shelf!.userData.villaVanityTop.distanceTo(centre.clone().add(new THREE.Vector3(0,.88,0)))).toBeLessThan(1e-5);
    samples.push(shelf!);
    expect(new Set(samples.map(m=>m.customProgramCacheKey())).size).toBe(4);
    for (const [i,m] of samples.entries()) {
      expect(m.map).toBe(i<2 ? maps.oak : maps.limestone);
      expect(m.normalMap).toBeNull();
      expect(m.roughnessMap).toBeNull();
      const shader = {...THREE.ShaderLib.standard, uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
      m.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
      expect(shader.fragmentShader).toContain('roughnessFactor=surfaceRoughness');
      expect(shader.fragmentShader.includes('vVanity')).toBe(m===shelf);
    }
  } finally {
    survey.dispose();
    for (const m of [...Object.values(fits.floor),...Object.values(fits)]) if(m instanceof THREE.Material) materials.add(m);
    for (const m of materials) {if(m instanceof THREE.MeshStandardMaterial && m.map) textures.add(m.map);m.dispose()}
    for (const g of geometries) g.dispose();
    for (const t of textures) t.dispose();
    scene.clear();
  }
});
