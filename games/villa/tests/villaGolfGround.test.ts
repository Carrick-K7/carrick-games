import * as THREE from 'three';
import { expect, it } from 'vitest';
import { GOLF_FIELDS, GOLF_TREES, golfHeight } from '../src/villaGolfCourse.js';
import { golfFinishes } from '../src/villaGolfFinish.js';
import { createGolfGround } from '../src/villaGolfGround.js';

it('keeps the four survey finishes in metres and shares one mipmapped grass tile', () => {
  const materials = golfFinishes();
  expect(new Set(Object.values(materials).map(m => m.customProgramCacheKey())).size).toBe(4);
  expect(materials.rough.map).toBe(materials.cut.map);
  expect(materials.sand.map).toBe(materials.cut.map);
  expect(materials.water.map).not.toBe(materials.cut.map);
  for (const m of Object.values(materials)) {
    const tile = m.map as THREE.DataTexture;
    expect(tile.generateMipmaps).toBe(true);
    expect(tile.wrapS).toBe(THREE.RepeatWrapping);
    expect(tile.wrapT).toBe(THREE.RepeatWrapping);
    const shader = { ...THREE.ShaderLib.standard };
    m.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0], {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('vMapUv = position.xz');
    expect(shader.fragmentShader).toContain('texture2D(map,');
    expect(shader.fragmentShader).not.toContain('#include <map_fragment>');
  }
  const data = (materials.cut.map as THREE.DataTexture).image.data as Uint8Array;
  expect(data.byteLength).toBeLessThanOrEqual(256*1024);
  for (let c=0; c<4; c++) {
    let lo=255, hi=0;
    for (let i=c; i<data.length; i+=4) { lo=Math.min(lo,data[i]); hi=Math.max(hi,data[i]); }
    expect(hi-lo).toBeGreaterThan(128);
  }
});

it('keeps the original 210 trees grounded in one shadow pass and all playable sand and water on the survey', () => {
  const site = new THREE.Group(), materials = golfFinishes();
  createGolfGround(site, new THREE.MeshStandardMaterial({ vertexColors:true, side:THREE.DoubleSide }), materials);
  site.updateMatrixWorld(true);
  const shadows = site.getObjectByName('golf/tree-shadows') as THREE.InstancedMesh;
  const trees = GOLF_TREES.flat();
  expect(shadows.count).toBe(trees.length);
  const m = new THREE.Matrix4();
  for (const [i,t] of trees.entries()) {
    shadows.getMatrixAt(i,m);
    const base = new THREE.Vector3(-.35,0,0).applyMatrix4(m);
    expect(base.x).toBeCloseTo(t.x,3);
    expect(base.z).toBeCloseTo(t.z,3);
    expect(base.y).toBeGreaterThan(golfHeight(t));
  }
  const surfaces = site.getObjectByName('south / golf')!;
  let batches = 0;
  surfaces.traverse(o => { if (o instanceof THREE.Mesh) batches++; });
  expect(batches).toBeLessThanOrEqual(4);
  for (const f of GOLF_FIELDS) for (const p of [...f.sand, f.water]) {
    if (!p) continue;
    const ray = new THREE.Raycaster(new THREE.Vector3(p.x,40,p.z),new THREE.Vector3(0,-1,0));
    const hit = ray.intersectObject(surfaces,true)[0];
    expect(hit.point.y).toBeCloseTo(golfHeight(p),4);
    expect((hit.object as THREE.Mesh).material).toBe(p===f.water?materials.water:materials.sand);
  }
});
