import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildGolfGrove } from '../src/villaGolfGrove.js';
import { GOLF_GROVES } from '../src/villaGolfGroveLayout.js';
import { golfLocal, golfOutside, golfSolid } from '../src/villaGolfCourse.js';
import { golfCartClear } from '../src/villaGolfRoute.js';
import { southRoadMargin } from '../src/villaSouthRoads.js';
import { VILLA_GOLF, southHeight } from '../src/villaSouth.js';
import { woodlandMaterial } from '../src/villaWoodlandAtlas.js';

describe('the wooded rough beside the returning nines', () => {
  const root = new THREE.Group(), foliage = woodlandMaterial();
  let trees: THREE.Mesh[], banks: THREE.Mesh[];
  beforeAll(() => {
    buildGolfGrove(root, foliage);
    const meshes = root.children.filter((m): m is THREE.Mesh => m instanceof THREE.Mesh);
    trees = meshes.filter(m => m.material === foliage);
    banks = meshes.filter(m => m.material !== foliage);
  });
  afterAll(() => {
    for (const m of [...trees, ...banks]) m.geometry.dispose();
    for (const material of new Set(banks.map(b => b.material as THREE.Material))) material.dispose();
    foliage.map?.dispose(); foliage.dispose(); root.clear();
  });

  it('keeps even the perimeter of every planted island outside all 18 playable rectangles, the approach and the circuits', () => {
    for (const o of GOLF_GROVES) {
      expect(golfCartClear(o)).toBe(false);
      expect(golfSolid(o, .31, .74, 1.4)).toBe(true);
      for (let j = 0; j < 72; j++) {
        const a = Math.PI * j / 36, p = { x: o.x + o.rx * Math.cos(a), z: o.z + o.rz * Math.sin(a) };
        if (!southRoadMargin(p) || VILLA_GOLF.some(h => !golfOutside(h, p))) throw Error('Occupied ground ' + JSON.stringify(p));
      }
    }
  });

  it('constrains the actual vertices to protected rough with no geometry extending into free cart space', () => {
    const p = new THREE.Vector3();
    for (const m of [...trees, ...banks]) {
      const positions = m.geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        p.fromBufferAttribute(positions, i);
        if (!Number.isFinite(p.y) || !GOLF_GROVES.some(o => ((p.x - o.x) / o.rx) ** 2 + ((p.z - o.z) / o.rz) ** 2 < 1.00001)) {
          throw Error('Unprotected vertex on ' + m.name + ' at ' + p.toArray().join(','));
        }
      }
    }
  });

  it('shows layers of crowns on the open side of both starts and outside return holes in clear weather', () => {
    for (const id of [1, 8, 10, 17]) {
      const hole = VILLA_GOLF[id - 1], sign = id === 1 || id === 8 ? -1 : 1;
      const p = new THREE.Vector3(), depths = new Set<number>();
      for (const mesh of trees) {
        const positions = mesh.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) {
          p.fromBufferAttribute(positions, i);
          if (p.y < southHeight(p.x, p.z) + 8) continue;
          const local = golfLocal(hole, p), side = local.x * sign;
          if (side > 0 && side < local.z * .77 && local.z < 410) depths.add(Math.floor(local.z / 55));
        }
      }
      expect(depths.size, 'hole ' + id).toBeGreaterThanOrEqual(2);
    }
  });

  it('puts new silhouettes within the clear-day horizontal field of view from every tee', () => {
    const point = new THREE.Vector3();
    for (const h of VILLA_GOLF) {
      const bins = new Set<number>();
      for (const m of trees) {
        const positions = m.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i);
          if (point.y < southHeight(point.x, point.z) + 8) continue;
          const local = golfLocal(h, point);
          // 52° vertical FOV at 16:10. Restrict this to the near 350m
          // of the 480m clear-day fog so the tips have usable contrast.
          if (local.z > 0 && local.z < 350 && Math.abs(local.x) < local.z * .77) bins.add(Math.floor(15 * local.x / local.z));
        }
      }
      expect(bins.size, 'hole ' + h.number).toBeGreaterThanOrEqual(3);
    }
  });

  it('shares the original bark and five sprays, with shaded grass, indexed geometry and two batches per sector', () => {
    expect(trees.length).toBeGreaterThan(1);
    expect(banks.length).toBe(trees.length);
    expect(root.children.length).toBeLessThanOrEqual(18);
    const tiles = new Set<number>();
    let triangles = 0;
    for (const m of [...trees, ...banks]) {
      expect(m.receiveShadow).toBe(true);
      expect(m.geometry.userData.villaRigidBatch).toBe(true);
      triangles += m.geometry.index!.count / 3;
      const rgb = m.geometry.getAttribute('color');
      expect(rgb.count).toBe(m.geometry.getAttribute('position').count);
      if (m.material === foliage) {
        expect(m.castShadow).toBe(true);
        const uv = m.geometry.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) tiles.add(Math.floor(uv.getX(i) * 3) + 3 * Math.floor(uv.getY(i) * 2));
      } else {
        let min = Infinity, max = 0;
        for (let i = 0; i < rgb.count; i++) { min = Math.min(min, rgb.getY(i)); max = Math.max(max, rgb.getY(i)); }
        expect(max / min).toBeGreaterThan(1.6);
        const normals = m.geometry.getAttribute('normal');
        for (let i = 0; i < normals.count; i++) if (!(normals.getY(i) > .5)) throw Error('Inverted or steep bank');
      }
    }
    expect(tiles.size).toBe(6);
    expect(triangles).toBeLessThan(80000);
  });
});
