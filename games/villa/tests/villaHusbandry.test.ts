import { describe, it, beforeAll, afterAll, expect } from 'vitest';
import * as THREE from 'three';
import { createVillaHusbandry, advanceGarden, gardenTarget, gardenSpots, gardenView, gardenAction, gardenHud,
  gardenRecord, leaveGarden, restoreGarden, seasonName, setSeason, startGarden } from '../src/villaHusbandry.js';
import { createVillaGarden, VILLA_GARDEN_TREES as trees, VILLA_VEGETABLE_BEDS as beds, VILLA_FRUIT_SPECIES } from '../src/villaGarden.js';
import { villaCollides, villaSupportAt, VILLA_RAILS, VILLA_WALL_COLLIDERS } from '../src/villaWorld.js';
import { VILLA_GLASS_WALKWAY_COLLIDERS } from '../src/villaGlassWalkway.js';
import { VILLA_BADMINTON_COLLIDERS } from '../src/villaBadmintonLayout.js';
import { createVillaPathColliders } from '../src/villaPathLights.js';
import { createVillaPetFeederModel } from '../src/villaPetFeederModel.js';
import { createVillaOutdoorModel } from '../src/villaOutdoorModel.js';
import { createVillaShelterPlanting } from '../src/villaShelterPlanting.js';
import { createVillaEstateModel } from '../src/villaEstateModel.js';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';
const surfaceOf = (meshes: THREE.Mesh[], tint: string) =>
  meshes.find(m => (m.material as THREE.MeshStandardMaterial).color.getHexString() === tint.slice(1))!;

// Read actual skin triangles in either the authoring mesh or the indexed scene.
function skinTriangles(meshes: THREE.Mesh[], id: number, visit: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void) {
  const tree = trees[id], surface = surfaceOf(meshes, VILLA_FRUIT_SPECIES[tree.species].fruit);
  const g = surface.geometry, p = g.getAttribute('position'), index = g.index;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < (index?.count ?? p.count); i += 3) {
    a.fromBufferAttribute(p, index ? index.getX(i) : i);
    if (Math.hypot(a.x - tree.x, a.z - tree.z) > 2.75 * tree.scale) continue;
    b.fromBufferAttribute(p, index ? index.getX(i + 1) : i + 1);
    c.fromBufferAttribute(p, index ? index.getX(i + 2) : i + 2);
    visit(a, b, c);
  }
  return surface;
}

const basket = () => ({ fruit: 0, vegetables: 0, fish: 0, meals: 0 });
const spot = (kind: 'orchard' | 'beds', id: number) => gardenSpots.find(p => p.kind === kind && p.id === id)!;
const dry = { side: 0, forward: 0, rain: false }, rain = { ...dry, rain: true };

describe('tending the estate garden', () => {
  it('picks each of the 15 trees and four beds separately, with a bilingual action and a protected full basket', () => {
    const s = createVillaHusbandry(), b = basket();
    expect(gardenView(s)).toBeNull();
    expect(gardenAction(s, 'primary', b)).toBe(false);
    expect(startGarden(s, { ...gardenSpots[0], kind: 'golf' })).toBe(false);
    expect(gardenSpots).toHaveLength(trees.length + beds.length);
    for (const place of gardenSpots) {
      expect(startGarden(s, place)).toBe(true);
      expect(gardenHud(s, true, b).primary).toBe('采收');
      expect(gardenHud(s, false, b).primary).toBe('Harvest');
      expect(gardenAction(s, 'primary', b)).toBe(true);
      expect(gardenHud(s, true, b).primary).toBe(place.kind === 'beds' ? '播种' : '浇水');
      leaveGarden(s);
    }
    expect(b).toEqual({ fruit: 15, vegetables: 4, fish: 0, meals: 0 });
    expect(advanceGarden(s, 55, rain)).toBe(true);
    expect(s.orchard.every(t => t.progress === 1)).toBe(true);
    expect(s.beds.every(t => t.progress === -1)).toBe(true);
    startGarden(s, spot('orchard', 1));
    b.fruit = 99;
    expect(gardenAction(s, 'primary', b)).toBe(false);
    expect(gardenHud(s, true, b).note).toContain('篮子满了');
    expect(s.orchard[1].progress).toBe(1);
    b.fruit--;
    expect(gardenAction(s, 'primary', b)).toBe(true);
    expect(b.fruit).toBe(99);
  });

  it('requires seed and water, continues while the player is elsewhere and never auto-harvests', () => {
    const s = createVillaHusbandry(), b = basket();
    startGarden(s, spot('beds', 0));
    gardenAction(s, 'primary', b);
    expect(advanceGarden(s, 100, rain)).toBe(false);
    expect(s.beds[0].progress).toBe(-1);
    expect(gardenAction(s, 'primary', b)).toBe(true);
    expect(advanceGarden(s, 100, dry)).toBe(false);
    expect(gardenHud(s, false, b).primary).toBe('Water');
    expect(gardenAction(s, 'primary', b)).toBe(true);
    expect(gardenAction(s, 'primary', b)).toBe(false);
    expect(gardenHud(s, false, b).detail).toContain('35s');
    leaveGarden(s);
    expect(advanceGarden(s, 4, dry)).toBe(false);
    expect(advanceGarden(s, 1, dry)).toBe(true);
    expect(s.beds[0].progress).toBeCloseTo(5 / 35);
    expect(advanceGarden(s, 30, dry)).toBe(true);
    expect(s.beds[0]).toEqual({ progress: 1, watered: false });
    expect(advanceGarden(s, 3600, rain)).toBe(false);
    expect(b.vegetables).toBe(1);
  });

  it('keeps partial growth and manual seasons across a restore without counting elapsed wall time', () => {
    const s = createVillaHusbandry(), b = basket();
    startGarden(s, spot('orchard', 2));
    gardenAction(s, 'primary', b);
    gardenAction(s, 'secondary', b);
    expect(gardenAction(s, 'prev', b)).toBe(true);
    expect(seasonName(s, true)).toBe('春');
    expect(gardenAction(s, 'prev', b)).toBe(true);
    expect(seasonName(s, false)).toBe('Winter');
    for (const dt of [NaN, 0, -1, Infinity]) expect(advanceGarden(s, dt, rain)).toBe(false);
    expect(s.orchard[2]).toEqual({ progress: 0, watered: false });
    expect(advanceGarden(s, 10, rain)).toBe(true);
    expect(s.orchard[2].progress).toBeCloseTo(.54 * 10 / 55);
    const record = gardenRecord(s), restored = createVillaHusbandry();
    restoreGarden(restored, { ...JSON.parse(JSON.stringify(record)), lastWateredAt: 1 });
    expect(gardenRecord(restored)).toEqual(record);
    expect(gardenView(restored)).toBeNull();
    expect(restored.close).toBe(false);
    startGarden(restored, spot('orchard', 2));
    gardenAction(restored, 'next', b);
    expect(restored.season).toBe(0);
    setSeason(restored, 1);
    advanceGarden(restored, 49.6, dry);
    expect(restored.orchard[2].progress).toBe(1);
    expect(s.orchard[2].progress).toBeLessThan(.1);
  });

  it('isolates malformed fields, impossible bare trees and non-finite progress', () => {
    const s = createVillaHusbandry();
    restoreGarden(s, null);
    restoreGarden(s, { season: 19, beds: [null, { progress: -1, watered: true }, { progress: -2 }, { progress: Infinity }],
      orchard: [{ progress: -1 }, { progress: .3, watered: true }, { progress: '1', watered: true }] });
    expect(s.season).toBe(1);
    expect(s.beds.map(t => t.progress)).toEqual([1, -1, 1, 1]);
    expect(s.beds[1].watered).toBe(false);
    expect(s.orchard.map(t => t.progress)).toEqual(trees.map((_, i) => i === 1 ? .3 : 1));
  });
});

function dispose(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>(), maps = new Set<THREE.Texture>();
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) materials.add(m);
  });
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) maps.add(value);
    m.dispose();
  }
  for (const tex of maps) tex.dispose();
  root.clear();
}

it('repeats a complete harvest on the unindexed model without drifting, invalidating whole batches or accumulating uploads', () => {
  const root = new THREE.Group(), garden = createVillaGarden(root), s = createVillaHusbandry(), b = basket();
  try {
    const attrs = root.children[0].children
      .filter((m): m is THREE.Mesh => m instanceof THREE.Mesh)
      .flatMap(m => [m.geometry.getAttribute('position'), m.geometry.getAttribute('color')])
      .filter((attr): attr is THREE.BufferAttribute => attr instanceof THREE.BufferAttribute);
    const baseline = attrs.map(attr => attr.array.slice());
    for (let i = 0; i < 3; i++) {
      for (const p of gardenSpots) {
        startGarden(s, p); gardenAction(s, 'primary', b);
        if (p.kind === 'beds') gardenAction(s, 'primary', b);
      }
      leaveGarden(s);
      expect(garden.update(s)).toBe(true);
      advanceGarden(s, 20, rain); expect(garden.update(s)).toBe(true);
      advanceGarden(s, 35, dry); expect(garden.update(s)).toBe(true);
      expect(attrs.every((attr, j) => attr.array.every((n, k) => n === baseline[j][k]))).toBe(true);
      expect(attrs.every(attr => attr.updateRanges.length <= 1)).toBe(true);
      expect(attrs.some(attr => attr.updateRanges[0]?.count < attr.count)).toBe(true);
    }
    expect(b).toEqual({ fruit: 45, vegetables: 12, fish: 0, meals: 0 });
  } finally { dispose(root); }
});

describe('live garden art on the indexed Villa scene', () => {
  const root = new THREE.Group();
  let garden: ReturnType<typeof createVillaGarden>, surfaces: THREE.Mesh[];
  beforeAll(() => {
    garden = createVillaGarden(root);
    surfaces = root.children[0].children.filter((m): m is THREE.Mesh => m instanceof THREE.Mesh);
    indexVillaRigidSurfaces(root);
  });
  afterAll(() => dispose(root));

  it('reaches every approach on dry ground clear of nearby architecture, equipment and planting', () => {
    const site = new THREE.Group();
    try {
      const obstacles = [...garden.colliders, ...VILLA_WALL_COLLIDERS, ...VILLA_RAILS, ...VILLA_BADMINTON_COLLIDERS, ...VILLA_GLASS_WALKWAY_COLLIDERS,
        ...createVillaPathColliders(), ...createVillaOutdoorModel(site).colliders, ...createVillaShelterPlanting(site).colliders,
        ...createVillaPetFeederModel(site).colliders, ...createVillaEstateModel(site).colliders];
      for (const p of gardenSpots) {
        expect(villaSupportAt(p.x, p.z, p.y)).toBeCloseTo(p.y);
        expect(villaCollides(p, obstacles), p.kind + p.id).toBe(false);
        expect(gardenTarget(p)).toBe(p);
        expect(gardenTarget({ ...p, y: p.y + 3.6 })).toBeNull();
      }
    } finally { dispose(site); }
  });

  it('aims every close view at nearby fruit with an unobstructed line from the eye to the skin', () => {
    const s = createVillaHusbandry();
    for (const [id, tree] of trees.entries()) {
      startGarden(s, spot('orchard', id));
      const wide = gardenView(s)!;
      gardenAction(s, 'secondary', basket());
      const v = gardenView(s)!, eye = new THREE.Vector3(v.x, v.y + v.eyeHeight!, v.z);
      const look = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(v.pitch, v.yaw, 0, 'YXZ'));
      expect(v.fov).toBeLessThan(wide.fov!);
      const ray = new THREE.Vector3(), center = new THREE.Vector3();
      let angle = .1;
      const surface = skinTriangles(surfaces, id, (a, b, c) => {
        center.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(eye);
        const offset = center.angleTo(look);
        if (offset < angle && center.length() < 2) { angle = offset; ray.copy(center); }
      });
      const first = new THREE.Raycaster(eye, ray.normalize(), .01, 2).intersectObjects(surfaces, false)[0];
      expect(first?.object === surface, tree.species + ' #' + id).toBe(true);
    }
  });

  it('changes orchard sprigs and terrace petals without allocating new meshes or replacing summer textures', () => {
    const s = createVillaHusbandry(), original = surfaces.length;
    const leaf = surfaceOf(surfaces, VILLA_FRUIT_SPECIES.cherry.leaf).material as THREE.MeshStandardMaterial;
    const petal = surfaceOf(surfaces, '#bf6578').material as THREE.MeshStandardMaterial;
    const map = leaf.map as THREE.DataTexture, summer = map.image.data;
    const cover = () => {
      let n = 0;
      const pixels = map.image.data!;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 90) n++;
      return n;
    };
    const coverage = cover();
    expect(garden.update(s)).toBe(false);
    setSeason(s, 0); expect(garden.update(s)).toBe(true);
    expect(map.image.data).not.toBe(summer);
    expect(petal.color.getHex()).not.toBe(0xbf6578);
    expect(cover()).toBeGreaterThan(coverage);
    setSeason(s, 2); garden.update(s);
    expect(leaf.color.r).toBeGreaterThan(leaf.color.g);
    setSeason(s, 3); garden.update(s);
    expect(cover()).toBeLessThan(.4 * coverage);
    setSeason(s, 1); garden.update(s);
    expect(leaf.map).toBe(map);
    expect(map.image.data).toBe(summer);
    expect(leaf.color.getHexString()).toBe('52734b');
    expect(petal.color.getHex()).toBe(0xbf6578);
    expect(root.children[0].children.filter(m => m instanceof THREE.Mesh)).toHaveLength(original);
  });

  it('removes only picked produce, dampens loam, then restores exact ripe geometry and pigments', () => {
    const s = createVillaHusbandry(), b = basket();
    garden.update(s);
    const initial = surfaces.flatMap(m => ['position', 'color'].map(name => m.geometry.getAttribute(name)).filter(Boolean))
      .map(attr => ({ attr, bytes: attr.array.slice() }));
    const fruitSize = (id: number) => {
      let longest = 0;
      skinTriangles(surfaces, id, (a, b, c) => { longest = Math.max(longest, a.distanceTo(b), a.distanceTo(c)); });
      return longest;
    };
    const skins = surfaces.find(m => !Array.isArray(m.material) && m.material.name === 'garden/fruit-skins')!.geometry.getAttribute('position');
    const compost = surfaces.find(m => !Array.isArray(m.material) && m.material.name === 'garden/boards-compost-and-terracotta')!.geometry.getAttribute('color');
    const tomatoes = () => {
      let high = 0;
      for (let i = 0; i < skins.count; i++) if (Math.abs(skins.getX(i) + 10) < 1.3 && Math.abs(skins.getZ(i) - 18) < .78) high = Math.max(high, skins.getY(i));
      return high;
    };
    const cherry = fruitSize(2), neighbor = fruitSize(9), ripe = tomatoes();
    for (const p of [spot('orchard', 2), spot('beds', 0)]) { startGarden(s, p); gardenAction(s, 'primary', b); }
    expect(garden.update(s)).toBe(true);
    expect(fruitSize(2)).toBe(0);
    expect(fruitSize(9)).toBe(neighbor);
    expect(tomatoes()).toBeLessThan(.3);
    gardenAction(s, 'primary', b); garden.update(s);
    const seedling = tomatoes(), drySoil = compost.array.slice();
    expect(seedling).toBeGreaterThan(.3);
    advanceGarden(s, .1, rain); garden.update(s);
    expect(compost.array.some((v, i) => v < drySoil[i])).toBe(true);
    expect(garden.update(s)).toBe(false);
    advanceGarden(s, 18, dry); garden.update(s);
    expect(tomatoes()).toBeGreaterThan(seedling);
    expect(tomatoes()).toBeLessThan(ripe);
    expect(fruitSize(2)).toBeGreaterThan(0);
    expect(fruitSize(2)).toBeLessThan(cherry);
    advanceGarden(s, 40, dry); garden.update(s);
    for (const { attr, bytes } of initial) expect(attr.array.every((n, i) => n === bytes[i])).toBe(true);
  });
});
