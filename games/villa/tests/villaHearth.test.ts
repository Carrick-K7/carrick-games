import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createDomesticPrintAtlas, HOUSE_PRINT, inkUV } from '../src/villaDomesticArt.js';
import { bindVillaHearthReflection, createVillaHearth } from '../src/villaHearth.js';
import { VILLA_FIREPLACE_WALL } from '../src/villaLivingLayout.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';

function compileHook(material: THREE.Material) {
  const {vertexShader,fragmentShader} = material instanceof THREE.MeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.standard;
  const data = {uniforms:{},vertexShader,fragmentShader} as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(data, {} as THREE.WebGLRenderer);
  return data;
}

let scene: THREE.Scene;
function fixture() {
  scene = new THREE.Scene();
  const hearth = createVillaHearth(scene, VILLA_FIREPLACE_WALL.x);
  const light = scene.getObjectByName('fireplace/light') as THREE.PointLight;
  const sparks = scene.getObjectByName('fireplace/sparks') as THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>;
  const flames = scene.children.filter(o => o instanceof THREE.Mesh && o !== sparks) as THREE.Mesh[];
  const fire = sparks.material.uniforms.villaFire;
  return { hearth, light, sparks, flames, fire };
}

afterEach(() => {
  vi.unstubAllGlobals();
  const materials = new Set<THREE.Material>();
  scene.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); materials.add(o.material); } });
  materials.forEach(m => { if (m instanceof THREE.MeshStandardMaterial) m.map?.dispose(); m.dispose(); });
  scene.clear();
});

describe('Villa wood fire', () => {
  it('shapes the three logs with one heat source, fixed vertex buffers and bounded sparks', () => {
    const { hearth, light, sparks, flames, fire } = fixture();
    expect(scene.children.filter(o => o instanceof THREE.Light)).toEqual([light]);
    expect(flames).toHaveLength(3);
    expect(new Set(flames.map(f => f.material)).size).toBe(1);
    const roots = new Set<number>();
    for (const f of flames) {
      expect(f.material).toBeInstanceOf(THREE.MeshBasicMaterial);
      const data = compileHook(f.material);
      expect(data.uniforms.villaFire).toBe(fire);
      expect(data.vertexShader).toContain('flameRoot');
      const source = f.geometry.getAttribute('flameRoot');
      for (let i = 0; i < source.count; i++) roots.add(source.getW(i));
    }
    expect(roots.size).toBeGreaterThan(8);
    const paths = sparks.geometry.getAttribute('sparkPath');
    const seed = sparks.geometry.getAttribute('position');
    for (let j = 0; j < seed.count; j++) {
      // Even an ember at its apex remains under the arch.
      const x = Math.abs(seed.getX(j)) + .115;
      const top = .941 + .387 * Math.sqrt(1 - (x/.932)**2);
      expect(seed.getY(j) + paths.getZ(j)).toBeLessThan(top);
    }
    const radiators = [...flames,sparks];
    const versions = () => radiators.map(f => [f.geometry.uuid, f.geometry.getAttribute('position').version, f.material.version]);
    const initial = versions();
    expect(radiators.every(f => !f.castShadow && !f.receiveShadow && !f.material.depthWrite && f.material.depthTest)).toBe(true);
    const energy = [];
    for (let i = 0; i < 240; i++) {
      hearth.update(i/60,true,1);
      energy.push(light.intensity);
    }
    expect(Math.max(...energy)).toBeLessThan(8.4);
    expect(Math.min(...energy)).toBeGreaterThan(6);
    expect(Math.max(...energy) - Math.min(...energy)).toBeGreaterThan(.8);
    expect(versions()).toEqual(initial);
  });

  it('freezes or rewinds every emitter with time and extinguishes the light with its fuel', () => {
    const { hearth, flames, sparks, light, fire } = fixture();
    const snapshot = () => [...light.position.toArray(), ...light.color.toArray(), light.intensity, ...fire.value.toArray()];
    hearth.update(8.75,true,.72);
    const before = snapshot();
    hearth.update(8.75,true,.72);
    expect(snapshot()).toEqual(before);
    hearth.update(55,true,.72);
    expect(snapshot()).not.toEqual(before);
    hearth.update(8.75,true,.72);
    expect(snapshot()).toEqual(before);
    hearth.update(8.75,false,.72);
    expect([...flames,sparks].every(m => !m.visible)).toBe(true);
    expect(light.intensity).toBe(0);
    expect(fire.value.y).toBe(0);
    hearth.update(NaN,true,Infinity);
    expect(snapshot().every(Number.isFinite)).toBe(true);
  });

  it('binds coals to the transformed print islands and firelight to the actual parquet alongside the sun', () => {
    const { hearth, fire } = fixture();
    const paint = new Proxy({}, {get:()=>()=>undefined, set:()=>true});
    vi.stubGlobal('document',{createElement:()=>({getContext:()=>paint})});
    const map = createDomesticPrintAtlas();
    const press = new THREE.MeshStandardMaterial({map});
    const floor = new THREE.MeshStandardMaterial({name:'inside/quartered-oak'});
    const wall = new THREE.MeshStandardMaterial({name:'inside/limed-oak-wall'});
    for (const material of [press,floor,wall]) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(),material);
      mesh.receiveShadow = true; scene.add(mesh);
    }
    const sun = addSurveyedSun(scene);
    try {
      const stock = compileHook(floor);
      bindVillaHearthReflection(scene);
      const bark = compileHook(press), oak = compileHook(floor);
      expect(oak.vertexShader).toBe(stock.vertexShader);
      expect(oak.uniforms.villaSunDepth).toBe(stock.uniforms.villaSunDepth);
      expect(oak.uniforms.villaFire).toBe(fire);
      expect(bark.uniforms.villaFire).toBe(fire);
      expect(compileHook(wall).uniforms.villaFire).toBeUndefined();
      for (const [tile,key] of [[HOUSE_PRINT.char,'villaChar'],[HOUSE_PRINT.ash,'villaAsh']] as const) {
        const a = new THREE.Vector2(...inkUV(tile,0,0)).applyMatrix3(map.matrix);
        const b = new THREE.Vector2(...inkUV(tile,1,1)).applyMatrix3(map.matrix);
        expect(bark.uniforms[key].value.toArray()).toEqual([a.x,a.y,b.x,b.y]);
      }
      hearth.update(50,false,.8);
      expect(oak.uniforms.villaFire.value.y).toBe(0);
      expect(bark.uniforms.villaFire.value.y).toBe(0);
    } finally { sun.dispose(); }
  });
});
