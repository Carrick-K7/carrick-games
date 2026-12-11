import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createVillaGarden, VILLA_FLOWER_SPECIES, VILLA_FRUIT_SPECIES, VILLA_GARDEN_TREES,
  VILLA_ROOF_PLANTERS, VILLA_ROOF_POTS, VILLA_VEGETABLE_BEDS, VILLA_VEGETABLE_SPECIES,
} from '../src/villaGarden.js';
import { STAIR_HOLE, VILLA_SPAWN, villaCollides, type VillaCollider } from '../src/villaWorld.js';
import { VILLA_ELEVATOR } from '../src/villaElevator.js';
import { VILLA_EAST_WALL, VILLA_NORTH_WALL, VILLA_SOUTH_WALL, VILLA_WEST_WALL } from '../src/villaEstateLayout';
import { villaDistanceToRoad } from '../src/villaDrivingCourse';
import { fruitOf, percentile, surfaceOf } from './villaOrchardSampling.js';
const WEST = VILLA_WEST_WALL, EAST = VILLA_EAST_WALL, NORTH = VILLA_NORTH_WALL, SOUTH = VILLA_SOUTH_WALL;

const rect = (minX: number, maxX: number, minZ: number, maxZ: number) => ({ minX, maxX, minZ, maxZ });
const overlaps = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>, margin = 0) =>
  a.minX - margin < b.maxX && a.maxX + margin > b.minX && a.minZ - margin < b.maxZ && a.maxZ + margin > b.minZ;
const dispose = (root: THREE.Object3D) => {
  const materials = new Set<THREE.Material>();
  root.traverse(node => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
    }
  });
  const maps = new Set<THREE.Texture>();
  materials.forEach(material => { for (const value of Object.values(material)) if (value instanceof THREE.Texture) maps.add(value); material.dispose(); });
  maps.forEach(t => t.dispose()); root.clear();
};

describe('authored villa garden', () => {
  const parent = new THREE.Group();
  let colliders: VillaCollider[], root: THREE.Object3D, meshes: THREE.Mesh[];
  beforeAll(() => {
    ({ colliders } = createVillaGarden(parent)); root = parent.children[0];
    meshes = []; root.traverse(node => { if (node instanceof THREE.Mesh) meshes.push(node); });
  });
  afterAll(() => dispose(parent));

  it('keeps ten trunks with real collision dimensions, all clear of the house', () => {
    const original = VILLA_GARDEN_TREES.map(t => [t.x, t.z, t.scale]);
    // No trunk may stand inside the enlarged house: the ground floor is solid there.
    for (const [x, z] of original) {
      expect(x < WEST.outer || x > EAST.outer || z < NORTH.outer || z > SOUTH.outer, `tree at ${x},${z} is outside the house`).toBe(true);
    }
    expect(VILLA_GARDEN_TREES.map(t => [t.x, t.z, t.scale])).toEqual(original);
    original.forEach(([x, z, s], i) => {
      const collider = colliders[i];
      expect(collider.minX).toBeCloseTo(x - 0.25 * s); expect(collider.maxX).toBeCloseTo(x + 0.25 * s);
      expect(collider.minZ).toBeCloseTo(z - 0.25 * s); expect(collider.maxZ).toBeCloseTo(z + 0.25 * s);
      expect(collider.minY).toBe(0); expect(collider.maxY).toBeCloseTo(2.9 * s);
    });
    expect(colliders).toHaveLength(VILLA_GARDEN_TREES.length + VILLA_ROOF_PLANTERS.length + VILLA_VEGETABLE_BEDS.length);
  });

  it('has six botanical fruit species with distinct leaf, fruit and silhouette specifications', () => {
    const species = ['cherry', 'orange', 'mango', 'apple', 'pear', 'lemon'];
    expect(Object.keys(VILLA_FRUIT_SPECIES)).toEqual(species);
    expect(new Set(VILLA_GARDEN_TREES.map(t => t.species))).toEqual(new Set(species));
    for (const field of ['shape', 'leafShape', 'silhouette', 'fruit', 'leaf'] as const) {
      expect(new Set(Object.values(VILLA_FRUIT_SPECIES).map(s => s[field])).size).toBe(6);
    }
    const trees = root.children.filter(n => n.userData.kind === 'fruit-tree');
    expect(trees).toHaveLength(VILLA_GARDEN_TREES.length);
    for (const tree of trees) {
      // A cluster counts a bearing spur, not one fixed pair per 30° sector.
      expect(tree.userData.fruitClusters).toBeGreaterThanOrEqual(12);
      expect(tree.userData.fruitClusters).toBeLessThanOrEqual(26);
      expect(tree.userData.fruitHeight[0]).toBeGreaterThan(1.6);
      expect(tree.userData.fruitHeight[1]).toBeLessThan(3.5);
      expect(tree.name).toContain(tree.userData.species);
    }
    expect(root.getObjectByName('Garden/fruit-tree/cherry')?.userData.shape).toBe('paired-cherries');
    expect(root.getObjectByName('Garden/fruit-tree/mango')?.userData.shape).toBe('elongated-mango');
  });

  it('measures actual fruit inside the crown at different depths and heights, not pairs on an east-facing hoop', () => {
    for (const tree of VILLA_GARDEN_TREES) {
      const marker = root.children.find(n => n.userData.kind === 'fruit-tree' && n.position.x === tree.x && n.position.z === tree.z)!;
      const parts = fruitOf(meshes, tree), centers = parts.map(p => p.box.getCenter(new THREE.Vector3()));
      expect(parts.length).toBeGreaterThanOrEqual(marker.userData.fruitClusters); // some spurs carry more than one fruit
      const depths = centers.map(c => Math.hypot(c.x - tree.x, c.z - tree.z) / tree.scale);
      expect(percentile(depths, .9) - percentile(depths, .1), tree.species).toBeGreaterThan(.36);
      expect(new Set(centers.map(p => Math.round(p.y / .095))).size, tree.species).toBeGreaterThanOrEqual(7);
      expect(marker.userData.fruitHeight[0]).toBeCloseTo(Math.min(...parts.map(p => p.box.min.y)) - marker.position.y, 4);
      expect(marker.userData.fruitHeight[1]).toBeCloseTo(Math.max(...parts.map(p => p.box.max.y)) - marker.position.y, 4);
    }
  });

  it('keeps bearing fruit separated, within ripe cultivar dimensions independent of trunk scale', () => {
    // [minimum, maximum] height in metres, from blossom end to shoulder.
    const heights = { cherry: [.018, .031], orange: [.063, .091], apple: [.058, .083], pear: [.084, .120], lemon: [.073, .104], mango: [.138, .190] };
    for (const tree of VILLA_GARDEN_TREES) {
      const fruit = fruitOf(meshes, tree), boxes = fruit.map(f => ({ c: f.box.getCenter(new THREE.Vector3()), d: f.box.getSize(new THREE.Vector3()) }));
      for (const [i, { c, d }] of boxes.entries()) {
        expect(d.y, tree.species).toBeGreaterThan(heights[tree.species][0]); expect(d.y).toBeLessThan(heights[tree.species][1]);
        if (tree.species === 'cherry') expect(Math.max(d.x, d.z)).toBeLessThan(.032);
        if (tree.species === 'mango') expect(d.y).toBeGreaterThan(1.48 * Math.max(d.x, d.z));
        for (const prior of boxes.slice(0, i)) {
          const clearance = Math.hypot(2 * (c.x - prior.c.x) / (d.x + prior.d.x), 2 * (c.y - prior.c.y) / (d.y + prior.d.y), 2 * (c.z - prior.c.z) / (d.z + prior.d.z));
          expect(clearance, `${tree.species} fruit ellipsoids overlap`).toBeGreaterThan(1);
        }
      }
      if (tree.species === 'cherry') expect(boxes.filter(a => boxes.some(b => b !== a && a.c.distanceTo(b.c) < .063)).length).toBeGreaterThan(boxes.length * .86);
    }
  });

  it('renders every mango as one watertight curved skin with pigment variation across the cheek', () => {
    const mesh = surfaceOf(meshes, VILLA_FRUIT_SPECIES.mango.fruit), p = mesh.geometry.getAttribute('position'), rgb = mesh.geometry.getAttribute('color');
    expect((mesh.material as THREE.MeshStandardMaterial).vertexColors).toBe(true); expect(rgb.count).toBe(p.count);
    const blush = new Set<number>(); for (let i = 0; i < rgb.count; i++) blush.add(Math.round(rgb.getX(i) / rgb.getY(i) * 100));
    expect(blush.size).toBeGreaterThan(13); // hue across the same skin, not a second blush mesh or simply a brightness gradient
    for (const t of VILLA_GARDEN_TREES.filter(t => t.species === 'mango')) {
      for (const fruit of fruitOf(meshes, t)) { expect(fruit.manifold).toBe(true); expect(fruit.points.length).toBeGreaterThan(56); }
    }
  });

  it('gives the six tree species different geometric crown proportions, not only different colors', () => {
    const proportions: string[] = [];
    for (const [species, spec] of Object.entries(VILLA_FRUIT_SPECIES)) {
      const tree = VILLA_GARDEN_TREES.find(t => t.species === species)!;
      const mesh = meshes.find(m => (m.material as THREE.MeshStandardMaterial).color.getHexString() === spec.leaf.slice(1))!;
      const p = mesh.geometry.getAttribute('position'), bounds = new THREE.Box3();
      for (let i = 0; i < p.count; i++) {
        const point = new THREE.Vector3().fromBufferAttribute(p, i);
        if (Math.abs(point.x - tree.x) < 3 * tree.scale && Math.abs(point.z - tree.z) < 3 * tree.scale) bounds.expandByPoint(point);
      }
      const size = bounds.getSize(new THREE.Vector3());
      proportions.push((size.x / size.y).toFixed(2));
      expect(size.y).toBeGreaterThan(tree.scale);
    }
    expect(new Set(proportions).size).toBe(6);
  });

  it('adds six different flowering edge planters on the roof without blocking existing roof features', () => {
    expect(VILLA_ROOF_PLANTERS.map(p => p.species)).toEqual(VILLA_FLOWER_SPECIES);
    const markers = root.children.filter(n => n.userData.kind === 'flower-planter');
    expect(markers).toHaveLength(6);
    const keepClear = [STAIR_HOLE, rect(VILLA_ELEVATOR.minX, VILLA_ELEVATOR.maxX, VILLA_ELEVATOR.minZ, VILLA_ELEVATOR.maxZ), rect(1.7, 6.7, -7.5, 1.5),
      rect(-9.9, -4.1, 2.1, 6.5), // Seating, rug and old tea hotspot.
      rect(-7.7, -4.3, -6.2, -2.8), rect(7.15, 9.85, -6.5, -5.5), // Dining and BBQ.
      ...[-10.3, -3.1].flatMap(x => [1.3, 7].map(z => rect(x - 0.08, x + 0.08, z - 0.08, z + 0.08))),
      ...[[-10.8, 7.9], [-3, 7.9], [10.7, 7.9], [10.7, -8], [-10.6, -7.9], [-3, -7.9]].map(([x, z]) => rect(x - 0.4, x + 0.4, z - 0.4, z + 0.4))];
    // The planter colliders are the roof-level ones; tree and bed counts change.
    const roofColliders = colliders.filter(c => c.minY > 6);
    VILLA_ROOF_PLANTERS.forEach((p, i) => {
      expect(markers[i].position.y).toBe(7.2);
      const c = roofColliders[i];
      expect(c.minY).toBe(7.2); expect(c.maxY).toBeCloseTo(7.63);
      // The planter beds now hug the outer parapets (expanded outward).
      expect(c.minX).toBeGreaterThan(-21.5); expect(c.maxX).toBeLessThan(24.5);
      expect(c.minZ).toBeGreaterThan(-8.9); expect(c.maxZ).toBeLessThan(8.9);
      expect(Math.abs(p.x) > 10 || Math.abs(p.z) > 7.7).toBe(true);
      keepClear.forEach(r => expect(overlaps(c, r, 0.23)).toBe(false));
    });
  });

  it('keeps four framed two-row crops inside the dedicated vegetable patch with wide cross aisles', () => {
    expect(VILLA_VEGETABLE_BEDS.map(p => p.species)).toEqual(VILLA_VEGETABLE_SPECIES);
    const markers = root.children.filter(n => n.userData.kind === 'vegetable-bed');
    expect(markers).toHaveLength(4);
    markers.forEach(n => { expect(n.userData.rows).toBe(2); expect(n.userData.plants).toBe(10); });
    const beds = colliders.filter(c => c.minY === 0 && c.minZ >= 16.5 && c.maxZ <= 22.5 && c.minX >= -12.5 && c.maxX <= -3.5);
    beds.forEach(c => {
      expect(c.minX).toBeGreaterThanOrEqual(-11.6); expect(c.maxX).toBeLessThanOrEqual(-4.1);
      expect(c.minZ).toBeGreaterThanOrEqual(17); expect(c.maxZ).toBeLessThanOrEqual(22);
      expect(c.minY).toBe(0); expect(c.maxY).toBeGreaterThanOrEqual(0.28);
    });
    expect(beds[0].maxY).toBe(1.65); // A real tomato trellis, protected from pets too.
    expect(beds[1].minX - beds[0].maxX).toBeCloseTo(1.6);
    expect(beds[2].minZ - beds[0].maxZ).toBeCloseTo(1.45);
    for (const p of [{ x: -7.9, y: 0, z: 18 }, { x: -10, y: 0, z: 19.5 }, { x: -7.9, y: 0, z: 21 }]) expect(villaCollides(p, colliders)).toBe(false);
    for (const bed of VILLA_VEGETABLE_BEDS) expect(villaCollides({ x: bed.x, y: 0, z: bed.z }, colliders)).toBe(true);
  });

  it('preserves spawn, entrance path, driveway and driving course', () => {
    expect(villaCollides(VILLA_SPAWN, colliders)).toBe(false);
    const keepClear = [rect(-2.3, 2.3, 11, 21), rect(13, 19, 2, 26)];
    colliders.filter(c => c.minY < 1).forEach(c => keepClear.forEach(r => expect(overlaps(c, r, 0.23)).toBe(false)));
    // Roadside fruit trees are wanted; they must simply never stand on the road.
    for (const t of VILLA_GARDEN_TREES) expect(villaDistanceToRoad(t.x, t.z), `tree ${t.species} at ${t.x},${t.z}`).toBeGreaterThan(4.4);
  });

  it('batches shared, scene-owned materials into at most 28 draw calls without lights, text or animation nodes', () => {
    expect(parent.children).toHaveLength(1); expect(root.name).toBe('Villa garden');
    expect(meshes.length).toBeGreaterThan(15); expect(meshes.length).toBeLessThanOrEqual(28);
    expect(new Set(meshes.map(m => m.material)).size).toBe(meshes.length);
    expect(root.children.filter(n => !(n instanceof THREE.Mesh))).toHaveLength(VILLA_GARDEN_TREES.length + VILLA_ROOF_PLANTERS.length + VILLA_ROOF_POTS.length + VILLA_VEGETABLE_BEDS.length);
    let vertices = 0;
    const charts = new Map<string, THREE.Texture>();
    const sizes = new Map<string, [number, number]>([
      ['orchard/bark', [768, 256]], ['kitchen-garden/leaf-lamina', [256, 256]], ['kitchen-garden/stock-and-loam', [512, 256]],
      ...Object.keys(VILLA_FRUIT_SPECIES).map((s): [string, [number, number]] => [`orchard/${s}-sprigs`, [256, 256]]),
      ...Object.keys(VILLA_FRUIT_SPECIES).map((s): [string, [number, number]] => [`orchard/${s}-lamina-normals`, [128, 128]]),
    ]);
    for (const mesh of meshes) {
      const p = mesh.geometry.getAttribute('position'); vertices += p.count;
      expect(p.count).toBeGreaterThan(0); expect(mesh.geometry.getAttribute('normal').count).toBe(p.count);
      expect(mesh.geometry.getAttribute('uv').count).toBe(p.count);
      expect(Array.from(p.array).every(Number.isFinite)).toBe(true);
      expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
      for (const map of Object.values(mesh.material).filter((v): v is THREE.Texture => v instanceof THREE.Texture)) {
        expect(map).toBeInstanceOf(THREE.DataTexture); expect(sizes.get(map.name)).toEqual([map.image.width, map.image.height]);
        expect(map.image.data.byteLength).toBeLessThanOrEqual(map.image.width * map.image.height * 4);
        if (charts.has(map.name)) expect(map === charts.get(map.name)).toBe(true); else charts.set(map.name, map);
      }
    }
    expect(vertices).toBeLessThan(600_000);
    expect(root.children.some(n => n instanceof THREE.Light || n instanceof THREE.Sprite)).toBe(false);
  });

  it('creates deterministic geometry and independent material ownership on repeated construction', () => {
    const second = new THREE.Group(); const other = createVillaGarden(second);
    try {
      expect(other.colliders).toEqual(colliders);
      const secondMeshes: THREE.Mesh[] = []; second.traverse(n => { if (n instanceof THREE.Mesh) secondMeshes.push(n); });
      expect(secondMeshes.length).toBe(meshes.length);
      meshes.forEach((mesh, index) => {
        const otherMesh = secondMeshes[index];
        // Test identity directly: a deep equality diagnostic on several MiB of
        // typed pixels costs far more than reconstructing the actual garden.
        expect(otherMesh.material !== mesh.material).toBe(true);
        for (const slot of ['map', 'normalMap'] as const) {
          const map = (mesh.material as THREE.MeshStandardMaterial)[slot], otherMap = (otherMesh.material as THREE.MeshStandardMaterial)[slot];
          if (!map) continue; expect(Boolean(otherMap && otherMap !== map)).toBe(true);
          const pixels = map.image.data, otherPixels = otherMap!.image.data; expect(otherPixels !== pixels).toBe(true);
          expect(otherPixels.length).toBe(pixels.length); expect(otherPixels.every((v: number, i: number) => v === pixels[i])).toBe(true);
        }
        const a = mesh.geometry.getAttribute('position').array, b = otherMesh.geometry.getAttribute('position').array;
        expect(a.length).toBe(b.length);
        expect(a.every((value, i) => value === b[i])).toBe(true);
      });
    } finally { dispose(second); }
  });
});
