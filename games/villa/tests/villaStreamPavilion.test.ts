import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createVillaStreamPavilion, VILLA_STREAM_PAVILION } from '../src/villaStreamPavilion.js';
import { createVillaStreamModel } from '../src/villaStreamModel.js';
import { createVillaPathColliders, VILLA_PATH_LIGHTS } from '../src/villaPathLights.js';
import { VILLA_PINE_GROVES } from '../src/villaAlpineRetreatPines.js';
import { VILLA_GARDEN_TREES } from '../src/villaGarden.js';
import { VILLA_ESTATE_BOUNDS, VILLA_ESTATE_OPEN_STRUCTURES, villaTerrainGroundHeight } from '../src/villaEstateLayout.js';
import { VILLA_STREAM, VILLA_STREAM_BRIDGE, villaStreamContains, villaStreamSectionAt } from '../src/villaStream.js';
import { VILLA_RAILS, VILLA_WALL_COLLIDERS, moveVillaPlayer, villaSupportAt, type VillaCollider, type VillaPosition } from '../src/villaWorld.js';

const root = new THREE.Group();
let pavilion: ReturnType<typeof createVillaStreamPavilion>;
let stream: ReturnType<typeof createVillaStreamModel>;
const meshes = (r: THREE.Object3D) => { const out: THREE.Mesh[] = []; r.traverse(o => { if (o instanceof THREE.Mesh) out.push(o); }); return out; };
const triangles = (r: THREE.Object3D) => meshes(r).reduce((sum, m) => {
  const g = m.geometry, n = g.getAttribute('position').count;
  return sum + (g.index ? g.index.count : n) / 3;
}, 0);

beforeAll(() => {
  stream = createVillaStreamModel(root);
  pavilion = createVillaStreamPavilion(root);
});
afterAll(() => {
  const materials = new Set<THREE.Material>();
  root.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m); } });
  materials.forEach(m => m.dispose());
  root.clear();
});

describe('creek-side pavilion between the meandering brook and the north fence', () => {
  it('stands on flat lawn, clear of the creek bank, the fence, the trail and every existing tree', () => {
    const P = VILLA_STREAM_PAVILION;
    for (let x = P.apron.minX; x <= P.apron.maxX; x += .5)
      for (let z = P.apron.minZ; z <= P.apron.maxZ; z += .5)
        expect(villaTerrainGroundHeight(x, z), `ground ${x},${z}`).toBe(0);
    // The water and its mown bank stay south of the pavilion's apron.
    const section = villaStreamSectionAt(P.centre.x)!;
    const northBank = section.z - section.halfWidth - VILLA_STREAM.bankWidth;
    expect(northBank).toBeGreaterThan(P.apron.maxZ + 2.5);
    expect(villaStreamContains(P.centre.x, P.centre.z, 0)).toBe(false);
    // The north fence stays well north of the apron.
    expect(P.apron.minZ).toBeGreaterThan(VILLA_ESTATE_BOUNDS.minZ + 7);
    // The brook's north trail and the bridge approaches stay clear.
    expect(P.apron.minX).toBeGreaterThan(1.1 + 4);
    expect(P.apron.minX).toBeGreaterThan(VILLA_STREAM_BRIDGE.maxX + 3);
    // No existing tree, light or pine stands in the pavilion's footprint.
    for (const tree of VILLA_GARDEN_TREES)
      expect(Math.hypot(tree.x - P.centre.x, tree.z - P.centre.z)).toBeGreaterThan(8);
    for (const pine of VILLA_PINE_GROVES.flatMap(g => g.trees))
      expect(Math.hypot(pine.x - P.centre.x, pine.z - P.centre.z)).toBeGreaterThan(12);
    for (const light of VILLA_PATH_LIGHTS)
      expect(Math.hypot(light.x - P.centre.x, light.z - P.centre.z)).toBeGreaterThan(2.5);
    // It is listed with the estate's open structures, not with the closed
    // buildings that own a solid rain roof.
    expect(VILLA_ESTATE_OPEN_STRUCTURES.map(s => s.id)).toContain('creek-pavilion');
    expect(VILLA_ESTATE_OPEN_STRUCTURES[0]!.roofTop).toBeCloseTo(VILLA_STREAM_PAVILION.ridgeY, 5);
  });

  it('is a real shelter: four posts, three benches, a tiled roof and its own colliders', () => {
    const P = VILLA_STREAM_PAVILION;
    expect(pavilion.colliders.length).toBe(7);
    for (const collider of pavilion.colliders) {
      expect(collider.maxX).toBeLessThan(P.roof.maxX);
      expect(collider.minX).toBeGreaterThan(P.floor.minX);
      expect(collider.minZ).toBeGreaterThan(P.floor.minZ);
      expect(collider.maxZ).toBeLessThan(P.floor.maxZ);
      expect(collider.maxY).toBeLessThanOrEqual(P.postTop + .01);
    }
    const built = meshes(root.getObjectByName('villa-stream-pavilion')!);
    // Three batches: stone work, timber frame, tile roof.
    expect(built.length).toBe(3);
    const position = built.flatMap(m => { const p = m.geometry.getAttribute('position'); const out: number[] = []; for (let i = 0; i < p.count; i++) out.push(p.getY(i)); return out; });
    expect(Math.max(...position)).toBeGreaterThan(P.ridgeY - .1);
    expect(Math.min(...position)).toBeLessThan(0);
    expect(triangles(root.getObjectByName('villa-stream-pavilion')!)).toBeLessThan(1400);
  });

  it('can actually be walked to from the house\'s north door, over the bridge and along the north trail', () => {
    const colliders: VillaCollider[] = [
      ...VILLA_WALL_COLLIDERS, ...VILLA_RAILS, ...stream.colliders, ...pavilion.colliders, ...createVillaPathColliders(),
    ];
    let p: VillaPosition = { x: 0, y: 0, z: -19.2 };
    expect(villaSupportAt(p.x, p.z, p.y)).not.toBeNull();
    const route: [number, number][] = [[0, -29], [0, -38], [0, -44], [0, -46], [0, -43.4], [9, -43.4], [9, -44.6]];
    for (const [tx, tz] of route) {
      for (let i = 0; i < 600; i++) {
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        if (d < .02) break;
        const step = Math.min(.12, d), before = { ...p };
        p = moveVillaPlayer(p, dx / d * step, dz / d * step, colliders, undefined, 1.75);
        if (Math.hypot(p.x - before.x, p.z - before.z) < 1e-5) break;
      }
      expect(Math.hypot(p.x - tx, p.z - tz), `waypoint ${tx},${tz}`).toBeLessThan(.6);
    }
    // The visitor stands inside the pavilion, on its own paving.
    expect(p.x).toBeGreaterThan(VILLA_STREAM_PAVILION.floor.minX);
    expect(p.x).toBeLessThan(VILLA_STREAM_PAVILION.floor.maxX);
    expect(p.z).toBeGreaterThan(VILLA_STREAM_PAVILION.floor.minZ);
    expect(p.z).toBeLessThan(VILLA_STREAM_PAVILION.floor.maxZ);
    expect(p.y).toBeCloseTo(0, 3);
  });
});
