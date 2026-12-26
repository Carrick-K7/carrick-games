import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createVillaHome, advanceVillaHome, setVillaRoomLight, setVillaTimeOfDay } from '../src/villaHome.js';
import { applyVillaHouseLightAction, VILLA_ENTRY_CIRCUIT, type VillaHouseLightAction } from '../src/villaHouseLights.js';
import { createVillaHomeModel } from '../src/villaHomeModel.js';
import { VILLA_ENTRY_BULB, VILLA_HOUSE_BOUNCE_GLSL } from '../src/villaHouseLightOptics.js';
import { bindVillaLinenShade, createVillaLinenShades, villaShadeCircuit } from '../src/villaLinenShades.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';
import { VILLA_CURTAIN_BAYS } from '../src/villaCurtains.js';

const roots: THREE.Scene[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    const materials = new Set<THREE.Material>();
    root.traverse(o => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
      }
    });
    materials.forEach(m => m.dispose());
    root.clear();
  }
});
function lighting() {
  const scene = new THREE.Scene(), lamps = createVillaHomeModel(scene), home = createVillaHome();
  roots.push(scene);
  setVillaTimeOfDay(home, 'night');
  home.darkness = 1;
  scene.updateMatrixWorld(true);
  const lampsRoot = scene.getObjectByName('villa-hidden-uplights')!;
  const meshes = lampsRoot.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
  const lens = (room: string) => meshes.find(m => m.material.name === 'villa-diffuser/' + room)!;
  const command = (action: VillaHouseLightAction) => applyVillaHouseLightAction(home, { fireplace: true, displayLights: true, aquariumOn: true }, action);
  const room = { x: -10.2, y: 1.65, z: 5.5 };
  const show = (eye = room, frames = 120) => {
    for (let i = 0; i < frames; i++) advanceVillaHome(home, 1 / 60, { ...eye, y: 0 });
    lamps.update(2, home, eye);
  };
  const slots = Array.from({ length: 6 }, (_, i) => scene.getObjectByName('villa-home-light-slot-' + i) as THREE.PointLight);
  return { scene, lamps, home, slots, meshes, lens, command, show };
}
function shaderFor(material: THREE.Material) {
  const shader = {
    uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  } as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

describe('Foyer, floor lamps, curtain coves and their actual render path', () => {
  it('seats the sensor light under the canopy, borrows a slot on approach, and leaves the CCTV camera passive', () => {
    const { scene, lamps, home, meshes, slots, lens, show } = lighting();
    const p = VILLA_ENTRY_BULB;
    const eye = { x: 0, y: 1.65, z: 12 };
    const hit = new THREE.Raycaster(new THREE.Vector3(0, 2, p.z), new THREE.Vector3(0, 1, 0)).intersectObjects(meshes, false)[0];
    expect(hit.object).toBe(lens('entry'));
    expect(hit.point.y).toBeCloseTo(p.y, 2);
    const source = () => slots.find(s => s.intensity > 0 && s.userData.fixture === 'canopy');
    lamps.update(0, home, eye);
    expect(source()).toBeUndefined();
    expect(lens('entry').material.emissiveIntensity).toBe(0);
    const before = slots.map(s => s.uuid);
    show(eye);
    expect(source()?.position.toArray()).toEqual([p.x, p.y, p.z]);
    expect(source()?.intensity).toBeGreaterThan(8);
    expect(lens('entry').material.emissiveIntensity).toBeGreaterThan(2);
    const receiver = new THREE.Vector3(0, 0, p.z);
    const incidence = source()!.intensity / p.y ** 2 * (1 - (source()!.position.distanceTo(receiver) / source()!.distance) ** 4) ** 2;
    expect(incidence).toBeGreaterThan(1);
    const hold = home.lighting.entryHold;
    lamps.update(3, home, { x: -19, y: 5.5, z: 4 });
    expect(home.lighting.entryHold).toBe(hold);
    setVillaRoomLight(home, VILLA_ENTRY_CIRCUIT, false);
    show(eye);
    expect(source()).toBeUndefined();
    expect(lens('entry').material.emissiveIntensity).toBe(0);
    const after: string[] = [];
    scene.traverse(o => { if (o instanceof THREE.PointLight) after.push(o.uuid); });
    expect(after).toEqual(before);
  });

  it('dims the ceiling, standing light, shade and hidden wash independently, without changing the chandelier in the next room', () => {
    const { lamps, home, slots, lens, show, command } = lighting();
    lamps.addPractical('living', { x: -10.8, y: 1.56, z: 6.8 }, 'standing');
    const standing = () => slots.find(s => s.userData.fixture === 'standing' && s.intensity > 0);
    const cove = lamps.houseBounce.villaLivingCove.value;
    show();
    const power = standing()!.intensity, bowl = lamps.glow('living').emissiveIntensity;
    const master = lamps.glow('master').emissive.clone(), masterLight = lamps.houseBounce.villaMasterCove.value.clone();
    command({ type: 'tune', room: 'living', setting: 'brightness', value: 40 });
    command({ type: 'tune', room: 'living', setting: 'kelvin', value: 2200 });
    show();
    expect(standing()?.intensity).toBeCloseTo(power * .4);
    expect(lamps.glow('living').emissiveIntensity).toBeCloseTo(bowl * .4);
    expect(cove.x).toBeCloseTo(.4);
    const warm = standing()!.color.b, warmCove = cove.z;
    command({ type: 'tune', room: 'living', setting: 'kelvin', value: 5500 });
    show();
    expect(standing()!.color.b).toBeGreaterThan(warm * 3);
    expect(cove.z).toBeGreaterThan(warmCove * 3);
    expect(lens('living').material.emissive).toEqual(lamps.glow('living').emissive);
    expect(lamps.glow('master').emissive).toEqual(master);
    expect(lamps.houseBounce.villaMasterCove.value).toEqual(masterLight);
    command({ type: 'fixture', fixture: 'ceiling', room: 'living', on: false });
    show();
    expect(standing()?.intensity).toBeCloseTo(power * .4);
    expect(lamps.glow('living').emissiveIntensity).toBe(0);
    expect(slots.some(s => s.userData.room === 'living' && s.userData.kind === 'ceiling' && s.intensity > 0)).toBe(false);
    expect(cove.x).toBeGreaterThan(0);
    command({ type: 'fixture', fixture: 'ceiling', room: 'living', on: true });
    command({ type: 'fixture', fixture: 'practical', room: 'living', on: false });
    show();
    expect(standing()).toBeUndefined();
    expect(cove.x).toBeGreaterThan(0);
    command({ type: 'fixture', fixture: 'indirect', room: 'living', on: false });
    show();
    expect(cove.x + cove.y + cove.z).toBe(0);
    expect(lens('living').material.emissiveIntensity).toBe(0);
    expect(lamps.glow('living').emissiveIntensity).toBeGreaterThan(0);
    expect(home.roomLights.living).toBe(true);
  });

  it('keeps one cloth draw and applies colour only on the circuit of the fitted linen', () => {
    const material = new THREE.MeshStandardMaterial(), cloth = createVillaLinenShades(material), geometry = new THREE.PlaneGeometry();
    cloth.chart(geometry, 'living');
    cloth.chart(geometry, 'master');
    bindVillaLinenShade(material);
    const shader = shaderFor(material);
    const balance = shader.uniforms.villaClothBalance.value as Float32Array;
    const livingBlue = villaShadeCircuit('living') * 3 + 2, masterBlue = villaShadeCircuit('master') * 3 + 2;
    cloth.update(1, () => 1, { living: 2200, master: 5500 });
    expect(balance[livingBlue]).toBeLessThan(.5);
    expect(balance[masterBlue]).toBeGreaterThan(1.5);
    expect(shader.uniforms.villaClothLevels.value[0]).toBe(0);
    cloth.update(1, () => 1, { living: 3200, master: 3200 });
    expect(balance[livingBlue]).toBe(1);
    expect(balance[masterBlue]).toBe(1);
    expect(shader.vertexShader).toContain('villaClothBalance[int(uv1.x)]');
    material.dispose();
    geometry.dispose();
  });

  it.each([true, false])('lights real plaster through the existing physical material, with separate curtain coverage (software=%s)', software => {
    const { scene, home, lamps, meshes, lens, show } = lighting();
    const plaster = new THREE.MeshStandardMaterial();
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(), plaster);
    wall.receiveShadow = true;
    scene.add(wall);
    expect(meshes).toHaveLength(5);
    const triangles = meshes.reduce((sum, m) => sum + m.geometry.attributes.position.count / 3, 0);
    expect(triangles).toBeLessThan(500);
    for (const [id, x0, x1, y, z] of VILLA_CURTAIN_BAYS) {
      const origin = new THREE.Vector3((x0 + x1) / 2, y + 3.29, z - Math.sign(z) * .245);
      const hit = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0), 0, .2).intersectObjects(meshes, false)[0];
      expect(hit.object).toBe(lens(id));
      expect(hit.point.y - y).toBeGreaterThan(3.1);
      expect(hit.point.y - y).toBeLessThan(3.30);
    }
    const sun = addSurveyedSun(scene, undefined, undefined, software, lamps.pathLampLevel, lamps.houseBounce);
    try {
      const shader = shaderFor(plaster);
      show();
      const value = shader.uniforms.villaLivingCove.value as THREE.Vector4;
      const initial = value.clone();
      expect(initial.x).toBeGreaterThan(0);
      expect(initial.w).toBe(0);
      home.curtainShade = { living: .7, master: .4, guest: 1 };
      show();
      expect(shader.uniforms.villaLivingCove).toBe(lamps.houseBounce.villaLivingCove);
      expect(value.toArray()).toEqual([initial.x, initial.y, initial.z, .7]);
      expect(shader.uniforms.villaMasterCove.value.w).toBe(.4);
      expect(shader.uniforms.villaGuestCove.value.w).toBe(1);
      expect(VILLA_HOUSE_BOUNCE_GLSL).not.toMatch(/\b(texture|textureLod|while|for)\s*\(|totalEmissiveRadiance|NaN|undefined/);
      expect(shader.fragmentShader).toContain('villaHouseBounce(vEstateSun, roomLight)');
      expect(shader.fragmentShader).toContain('+PI*houseReturn)*floorLight.r');
      expect(shader.fragmentShader.indexOf('houseReturn =')).toBeLessThan(shader.fragmentShader.indexOf('pointLight = pointLights'));
      expect(shader.fragmentShader).toContain('daylight.r *=');
      expect(shader.fragmentShader).toContain('daylight.g *=');
      setVillaRoomLight(home, 'living', false);
      show();
      expect(value.toArray()).toEqual([0, 0, 0, .7]);
    } finally { sun.dispose(); }
  });
});
