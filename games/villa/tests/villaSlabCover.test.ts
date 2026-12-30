import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createVillaEnvelope, type VillaSurfaces } from '../src/villaEnvelope.js';
import { VillaCloseStock } from '../src/villaCloseStock.js';
import { VillaStaticView } from '../src/villaStaticView.js';
import { fittedSlabCover, registerSoffits, registerUpperCase } from '../src/villaSlabCover.js';
import { createVillaWardrobe, createVillaWardrobes, VILLA_MASTER_WARDROBE as w } from '../src/villaWardrobe.js';

function viewer() {
  const eye = new THREE.PerspectiveCamera(64, 16 / 9, .065, 1020);
  eye.position.set(-17, 1.65, -1.3);
  eye.lookAt(-13.3, 5, .54);
  return eye;
}

it('requires one continuous opaque slab and the complete opening sweep above it', () => {
  const root = new THREE.Scene(), shell = new THREE.Group(), casework = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial();
  const base = new THREE.Mesh(new THREE.BoxGeometry(10, .2, 12), stone);
  shell.add(base); root.add(shell, casework);
  const eye = viewer();
  const slab = { assembly: 'storey-slab', x: -15, y: 3.5, z: 0, w: 10, h: .2, d: 12, material: 'oak', solid: false } as const;
  const bounds = new THREE.Box3(new THREE.Vector3(-16, 3.6, .1), new THREE.Vector3(-10.6, 6.29, 1.6));
  try {
    registerUpperCase(casework, bounds);
    expect(fittedSlabCover(root)).toBeUndefined();
    registerSoffits(shell, stone, [{ ...slab, x: -17.5, w: 5 }, { ...slab, x: -12.5, w: 5 }]);
    expect(fittedSlabCover(root)).toBeUndefined();
    registerSoffits(shell, stone, [slab]);
    const cover = fittedSlabCover(root)!;
    expect(cover(eye) === casework).toBe(true);
    stone.transparent = true; expect(cover(eye)).toBeUndefined();
    stone.transparent = false; base.visible = false; expect(cover(eye)).toBeUndefined();
    base.visible = true; shell.position.z = .1; expect(cover(eye)).toBeUndefined();
    shell.position.z = 0; casework.position.x = .1; expect(cover(eye)).toBeUndefined();
    casework.position.x = 0; eye.layers.set(2); expect(cover(eye)).toBeUndefined();
    eye.layers.set(0); eye.near = .6; expect(cover(eye)).toBeUndefined();
    eye.near = .065; eye.aspect = 16; eye.updateProjectionMatrix(); expect(cover(eye)).toBeUndefined();
    eye.aspect = 1.6; eye.updateProjectionMatrix(); root.remove(shell); expect(cover(eye)).toBeUndefined();
  } finally { base.geometry.dispose(); stone.dispose(); }
});

it('omits only the wardrobe behind the actual west soffit and restores it for picking and shadow refreshes', () => {
  const rooms = new THREE.Scene(), stock = new VillaCloseStock(), eye = viewer();
  const mats = Object.fromEntries(['oak','stone','plaster','glass','bronze','roof'].map(id =>
    [id, new THREE.MeshStandardMaterial({ transparent: id === 'glass' })])) as VillaSurfaces;
  createVillaEnvelope(rooms, mats);
  const fitted = createVillaWardrobe(rooms, stock), state = createVillaWardrobes();
  const wardrobe = fitted.root, box = new THREE.Box3();
  const view = new VillaStaticView(rooms, false, null, stock);
  let seen = false;
  const renderer = {
    shadowMap: { enabled: true, needsUpdate: false, autoUpdate: false },
    render: () => { seen = wardrobe.visible; }, localClippingEnabled: false,
    getRenderTarget: () => ({ depthBuffer: true }),
  };
  const draw = (slot: 0 | 1 = 0) => {
    view.draw(renderer as unknown as THREE.WebGLRenderer, rooms, eye, slot);
    expect(wardrobe.visible).toBe(true);
    return seen;
  };
  try {
    for (let i = 0; i <= 24; i++) {
      state.wardrobes[w.id].progress = i / 24;
      fitted.update(state);
      for (const fine of [false,true]) {
        const check = () => {
          wardrobe.traverse(o => { if (o instanceof THREE.InstancedMesh) o.computeBoundingBox(); });
          box.setFromObject(wardrobe);
          expect(box.min.x).toBeGreaterThanOrEqual(w.x - w.width/2 - .119);
          expect(box.max.x).toBeLessThanOrEqual(w.x + w.width/2 + .119);
          expect(box.min.z).toBeGreaterThanOrEqual(w.z - w.depth/2 - .001);
          expect(box.max.z).toBeLessThanOrEqual(w.z + .981);
          expect(box.min.y).toBeGreaterThanOrEqual(w.y - .001);
          expect(box.max.y).toBeLessThanOrEqual(w.y + w.height + .001);
        };
        if (fine) stock.withFine(check); else check();
      }
      expect(draw()).toBe(false);
      expect(draw(1)).toBe(true);
    }
    for (const p of [[-13,5.25,2.05],[-13,3.25,2.05],[-24.35,1.6,-1.3],[0,1.6,-1.3],[-17,1.6,9.6]]) {
      eye.position.set(p[0],p[1],p[2]); expect(draw()).toBe(true);
    }
    eye.position.copy(viewer().position);
    renderer.shadowMap.needsUpdate = true; expect(draw()).toBe(true);
    renderer.shadowMap.needsUpdate = false; renderer.localClippingEnabled = true; expect(draw()).toBe(true);
    renderer.localClippingEnabled = false; renderer.getRenderTarget = () => ({depthBuffer:false}); expect(draw()).toBe(true);
    renderer.getRenderTarget = () => ({depthBuffer:true});
    rooms.overrideMaterial = mats.stone; expect(draw()).toBe(true); rooms.overrideMaterial = null;
    renderer.render = () => { expect(wardrobe.visible).toBe(false); throw Error('interrupted draw'); };
    expect(() => draw()).toThrow('interrupted draw');
    expect(wardrobe.visible).toBe(true);
  } finally {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(Object.values(mats));
    rooms.traverse(o => { if (o instanceof THREE.Mesh) {
      geometries.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    } });
    materials.forEach(m => m.dispose()); geometries.forEach(g => g.dispose());
  }
});
