import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createVillaEstateTreeRing, VILLA_ESTATE_TREE_RING, VILLA_ESTATE_TREE_RING_RULES, VILLA_ESTATE_TREE_SPECIES } from '../src/villaEstateTreeRing.js';
import { VILLA_ESTATE_BOUNDS, VILLA_ESTATE_FIELDS, VILLA_ESTATE_HEDGE_SITES, VILLA_ESTATE_VIEWPOINT, VILLA_GARAGE_EXTENT, POOL, VILLA_POND_BOUNDS, villaTerrainGroundHeight } from '../src/villaEstateLayout.js';
import { VILLA_PINE_GROVES } from '../src/villaAlpineRetreatPines.js';
import { VILLA_GARDEN_TREES } from '../src/villaGarden.js';
import { VILLA_PATH_LIGHTS } from '../src/villaPathLights.js';
import { VILLA_BADMINTON } from '../src/villaBadmintonLayout.js';
import { VILLA_GARAGE_APRON, villaDistanceToRoad } from '../src/villaDrivingCourse.js';
import { VILLA_SOUTH_GATE } from '../src/villaSouthGateLayout.js';
import { VILLA_STREAM_BRIDGE, villaStreamContains } from '../src/villaStream.js';
import { VILLA_STREAM_PAVILION } from '../src/villaStreamPavilion.js';
import { moveVillaPlayer, villaSupportAt, type VillaPosition } from '../src/villaWorld.js';

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({ minX, maxX, minZ, maxZ });
const grow = (r: Rect, m: number): Rect => rect(r.minX - m, r.maxX + m, r.minZ - m, r.maxZ + m);
/** Signed distance to a rectangle: negative inside, positive outside. */
const sd = (x: number, z: number, r: Rect) => {
  if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ)
    return -Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);
  return Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
};
const FENCE = {
  west: VILLA_ESTATE_BOUNDS.minX - .3, east: VILLA_ESTATE_BOUNDS.maxX + .3,
  north: VILLA_ESTATE_BOUNDS.minZ - .3, south: VILLA_ESTATE_BOUNDS.maxZ + .3,
};
const root = new THREE.Group();
let ring: ReturnType<typeof createVillaEstateTreeRing>;
const meshes = (r: THREE.Object3D) => { const out: THREE.Mesh[] = []; r.traverse(o => { if (o instanceof THREE.Mesh) out.push(o); }); return out; };
const triangles = (r: THREE.Object3D) => meshes(r).reduce((sum, m) => {
  const g = m.geometry, n = g.getAttribute('position').count;
  return sum + (g.index ? g.index.count : n) / 3;
}, 0);

beforeAll(() => { ring = createVillaEstateTreeRing(root); });
afterAll(() => {
  const materials = new Set<THREE.Material>();
  root.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m); } });
  materials.forEach(m => { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); });
  root.clear();
});

describe('perimeter tree belt around the estate', () => {
  it('keeps sealed changes of trunk section and flared toes without cracking the bark chart', () => {
    const wood = meshes(root).find(m => (m.material as THREE.Material).name === 'woodland/fluted-trunks')!;
    const mat = wood.material as THREE.MeshStandardMaterial;
    expect(mat.map).toBe(mat.bumpMap);
    expect(mat.map!.image.width * mat.map!.image.height).toBeLessThanOrEqual(256 * 768);
    const canopy = meshes(root).find(m => m !== wood)!;
    const leaves = canopy.material as THREE.MeshStandardMaterial;
    expect(leaves.map!.name).toBe('woodland/branch-sprays-and-bark');
    const normal = canopy.geometry.getAttribute('normal');
    let error = 0;
    for (let i = 0; i < normal.count; i++) error = Math.max(error, Math.abs(1 - new THREE.Vector3().fromBufferAttribute(normal, i).length()));
    expect(error).toBeLessThan(.00001);
    const p = wood.geometry.getAttribute('position'), count = wood.geometry.index?.count ?? p.count;
    const point = (i: number) => new THREE.Vector3().fromBufferAttribute(p, wood.geometry.index?.getX(i) ?? i);
    let minimum = Infinity;
    const sides = new Map<string, number>();
    const feet = VILLA_ESTATE_TREE_RING.map(s => ({ ...s, ground: villaTerrainGroundHeight(s.x, s.z), toe: 0, shoulder: 0 }));
    for (let i = 0; i < count; i += 3) {
      const a = point(i), b = point(i + 1), c = point(i + 2);
      minimum = Math.min(minimum, new THREE.Triangle(a, b, c).getArea());
      for (const [v, w] of [[a, b], [b, c], [c, a]]) {
        const foot = feet.find(t => Math.abs(t.x - v.x) < .90 && Math.abs(t.z - v.z) < .90);
        if (!foot || Math.max(v.y, w.y) > foot.ground + 1.45) continue;
        const section = v.y < foot.ground ? 'toe' : 'shoulder';
        foot[section] = Math.max(foot[section], Math.hypot(v.x - foot.x, v.z - foot.z));
        if (Math.max(v.y, w.y) < foot.ground) continue;
        const key = [v.toArray().join(','), w.toArray().join(',')].sort().join('/');
        sides.set(key, (sides.get(key) ?? 0) + 1);
      }
    }
    expect(minimum).toBeGreaterThan(.000001);
    for (const { toe, shoulder } of feet) {
      expect(shoulder).toBeGreaterThan(.12);
      expect(toe).toBeGreaterThan(shoulder);
    }
    expect(sides.size).toBeGreaterThan(VILLA_ESTATE_TREE_RING.length * 10);
    expect([...sides.values()].every(n => n === 2)).toBe(true);
  });
  it('carries at least four distinguishable species along all four sides', () => {
    expect(VILLA_ESTATE_TREE_RING.length).toBeGreaterThanOrEqual(50);
    const species = new Set(VILLA_ESTATE_TREE_RING.map(t => t.species));
    expect(species.size).toBeGreaterThanOrEqual(4);
    for (const id of species) {
      const count = VILLA_ESTATE_TREE_RING.filter(t => t.species === id).length;
      expect(count, id).toBeGreaterThanOrEqual(6);
    }
    // Distinct crown shape, size and colour: no two species read the same.
    const crowns = [...species].map(id => VILLA_ESTATE_TREE_SPECIES[id].crown);
    expect(Math.max(...crowns) - Math.min(...crowns)).toBeGreaterThan(1);
    const ids = [...species];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = VILLA_ESTATE_TREE_SPECIES[ids[i]!], b = VILLA_ESTATE_TREE_SPECIES[ids[j]!];
      expect(a.form).not.toBe(b.form);
      expect(a.leaf).not.toBe(b.leaf);
    }
    // The belt runs along all four edges of the estate.
    const sides = { north: 0, south: 0, west: 0, east: 0 };
    for (const t of VILLA_ESTATE_TREE_RING) {
      if (t.z < FENCE.north + 4) sides.north++;
      else if (t.z > FENCE.south - 4) sides.south++;
      else if (t.x < FENCE.west + 4) sides.west++;
      else if (t.x > FENCE.east - 4) sides.east++;
    }
    for (const [side, count] of Object.entries(sides)) expect(count, side).toBeGreaterThanOrEqual(6);
  });

  it('keeps every trunk and every crown inside the fence and off its neighbours', () => {
    for (const t of VILLA_ESTATE_TREE_RING) {
      const s = VILLA_ESTATE_TREE_SPECIES[t.species];
      expect(t.x - s.crown).toBeGreaterThan(FENCE.west - VILLA_ESTATE_TREE_RING_RULES.crownClearance);
      expect(t.x + s.crown).toBeLessThan(FENCE.east + VILLA_ESTATE_TREE_RING_RULES.crownClearance);
      expect(t.z - s.crown).toBeGreaterThan(FENCE.north - VILLA_ESTATE_TREE_RING_RULES.crownClearance);
      expect(t.z + s.crown).toBeLessThan(FENCE.south + VILLA_ESTATE_TREE_RING_RULES.crownClearance);
      expect(t.x).toBeGreaterThan(VILLA_ESTATE_BOUNDS.minX);
      expect(t.x).toBeLessThan(VILLA_ESTATE_BOUNDS.maxX);
      expect(t.z).toBeGreaterThan(VILLA_ESTATE_BOUNDS.minZ);
      expect(t.z).toBeLessThan(VILLA_ESTATE_BOUNDS.maxZ);
    }
    for (let i = 0; i < VILLA_ESTATE_TREE_RING.length; i++) for (let j = i + 1; j < VILLA_ESTATE_TREE_RING.length; j++) {
      const a = VILLA_ESTATE_TREE_RING[i]!, b = VILLA_ESTATE_TREE_RING[j]!;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      expect(d, `${a.species} ${a.x},${a.z} vs ${b.species} ${b.x},${b.z}`).toBeGreaterThan(VILLA_ESTATE_TREE_RING_RULES.minSpacing - 1e-6);
    }
  });

  it('stands in nothing that already belongs to the estate', () => {
    const hall = VILLA_BADMINTON.bounds;
    const house = rect(-24.2, 28.2, -18.2, 9);
    const gate = rect(VILLA_SOUTH_GATE.x - VILLA_SOUTH_GATE.fenceHalf - 3, VILLA_SOUTH_GATE.x + VILLA_SOUTH_GATE.fenceHalf + 3, FENCE.south - 14, FENCE.south + 6);
    const pavilion = rect(VILLA_STREAM_PAVILION.apron.minX, VILLA_STREAM_PAVILION.apron.maxX, VILLA_STREAM_PAVILION.apron.minZ, VILLA_STREAM_PAVILION.apron.maxZ);
    const bridge = rect(VILLA_STREAM_BRIDGE.minX, VILLA_STREAM_BRIDGE.maxX, VILLA_STREAM_BRIDGE.minZ, VILLA_STREAM_BRIDGE.maxZ);
    const pines = VILLA_PINE_GROVES.flatMap(g => g.trees);
    for (const t of VILLA_ESTATE_TREE_RING) {
      const where = `${t.species} ${t.x},${t.z}`;
      expect(villaStreamContains(t.x, t.z, 4), where).toBe(false);
      expect(sd(t.x, t.z, bridge), where).toBeGreaterThan(5);
      expect(sd(t.x, t.z, grow(hall, 6)), where).toBeGreaterThan(0);
      expect(sd(t.x, t.z, grow(house, 6)), where).toBeGreaterThan(0);
      expect(sd(t.x, t.z, grow(VILLA_GARAGE_EXTENT, 6)), where).toBeGreaterThan(0);
      expect(sd(t.x, t.z, grow(VILLA_GARAGE_APRON, 5)), where).toBeGreaterThan(0);
      expect(sd(t.x, t.z, grow(POOL, 5)), where).toBeGreaterThan(0);
      expect(sd(t.x, t.z, grow(VILLA_POND_BOUNDS, 6)), where).toBeGreaterThan(0);
      expect(sd(t.x, t.z, gate), where).toBeGreaterThan(0);
      expect(sd(t.x, t.z, grow(pavilion, 6)), where).toBeGreaterThan(0);
      expect(sd(t.x, t.z, grow(rect(VILLA_ESTATE_VIEWPOINT.x - 6, VILLA_ESTATE_VIEWPOINT.x + 6, VILLA_ESTATE_VIEWPOINT.z - 6, VILLA_ESTATE_VIEWPOINT.z + 6), 6)), where).toBeGreaterThan(0);
      for (const field of VILLA_ESTATE_FIELDS) expect(sd(t.x, t.z, grow(field, 4)), where).toBeGreaterThan(0);
      for (const pine of pines) expect(Math.hypot(pine.x - t.x, pine.z - t.z), where).toBeGreaterThan(4);
      for (const tree of VILLA_GARDEN_TREES) expect(Math.hypot(tree.x - t.x, tree.z - t.z), where).toBeGreaterThan(4);
      for (const light of VILLA_PATH_LIGHTS) expect(Math.hypot(light.x - t.x, light.z - t.z), where).toBeGreaterThan(3);
      for (const hedge of VILLA_ESTATE_HEDGE_SITES) expect(Math.hypot(hedge.x - t.x, hedge.z - t.z), where).toBeGreaterThan(1.5);
      expect(villaDistanceToRoad(t.x, t.z), where).toBeGreaterThan(7);
    }
  });

  it('does not close the walk from the house to the creek-side pavilion', () => {
    const route: [number, number][] = [[0, -46], [9, -46], [9, -44.6]];
    for (const [x, z] of route)
      for (const t of VILLA_ESTATE_TREE_RING)
        expect(Math.hypot(t.x - x, t.z - z)).toBeGreaterThan(3);
    // And the walker still has ground under the whole approach.
    for (let x = 0; x <= 9; x += 1) expect(villaSupportAt(x, -46, 0)).not.toBeNull();
  });

  it('is one slim bole per tree, with a cheap merged crown', () => {
    expect(ring.colliders.length).toBe(VILLA_ESTATE_TREE_RING.length);
    for (const collider of ring.colliders) {
      expect(collider.maxY - collider.minY).toBeLessThanOrEqual(3.7);
      expect(collider.maxY - collider.minY).toBeGreaterThan(2.5);
      expect(collider.maxX - collider.minX).toBeLessThan(1);
    }
    const built = meshes(root.getObjectByName('villa-estate-tree-ring')!);
    // One bark batch and one leaf batch for the whole belt.
    expect(built.length).toBe(2);
    // Every crown piece rides on its own trunk: no foliage sinks into the lawn.
    let lowestCrown = Infinity, highestCrown = -Infinity;
    const foliage = built.reduce((a, b) => a.geometry.getAttribute('position').count > b.geometry.getAttribute('position').count ? a : b);
    {
      const p = foliage.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) { lowestCrown = Math.min(lowestCrown, p.getY(i)); highestCrown = Math.max(highestCrown, p.getY(i)); }
    }
    // A weeping willow's lowest branch may hang close to the grass, but no
    // foliage may sink into the lawn itself.
    expect(lowestCrown).toBeGreaterThan(1);
    expect(highestCrown).toBeGreaterThan(9.5);
    expect(highestCrown).toBeLessThan(14);
    expect(triangles(root.getObjectByName('villa-estate-tree-ring')!)).toBeLessThan(9000);
  });
});
