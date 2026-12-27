import { afterAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createGongfuLargePot, createGongfuWare, GONGFU_CUP_SIDES, GONGFU_LARGE as L, GONGFU_WARE as W } from '../src/villaGongfuWare.js';

const table = new THREE.Group();
const { pot, lid, kettle, stove, cups } = createGongfuWare(table);
const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
function hit(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  return new THREE.Raycaster(a, b.clone().sub(a).normalize(), 0, a.distanceTo(b)).intersectObject(o)[0];
}
const step = (o: THREE.Object3D, x: number, z: number, from: number, to: number) =>
  hit(o, v(x, from, z), v(x, to, z))?.point.y;
const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
table.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o); });
afterAll(() => {
  for (const g of new Set(meshes.map(m => m.geometry))) g.dispose();
  for (const m of new Set(meshes.map(m => m.material))) m.dispose();
});

// Integrate the rendered cavity away from the spout. Cross-check the other
// axis through the grip to catch an attachment driven into the reservoir.
function ml(body: THREE.Object3D, floor: number, level: number, sides: number) {
  let area = 0, difference = 0;
  const dy = (level - floor) / 96;
  for (let i = 0; i < 96; i++) {
    const y = floor + dy * (i + .5), a = v(0, y);
    const r = hit(body, a, v(-.12, y))!.distance, q = hit(body, a, v(0, y, .12))!.distance;
    difference = Math.max(difference, Math.abs(r - q));
    area += r * r * sides / 2 * Math.sin(2 * Math.PI / sides);
  }
  expect(difference).toBeLessThan(.00025);
  return area * dy * 1e6;
}

describe('the Chaozhou stove, kettle, red clay pot and three porcelain cups', () => {
  it('keeps seven table-local pivots, sharing the three cup shells and glaze within one service', () => {
    expect(table.children).toHaveLength(7);
    for (const piece of [pot, lid, kettle, stove, ...cups]) {
      expect(piece.parent).toBe(table);
      expect(piece.position.length()).toBe(0);
      expect(new THREE.Box3().setFromObject(piece).min.y).toBeCloseTo(0, 6);
    }
    expect(cups).toHaveLength(3);
    expect(new Set(cups.map(c => c.geometry)).size).toBe(1);
    expect(new Set(cups.map(c => c.material)).size).toBe(1);
    expect(meshes.length).toBeLessThanOrEqual(12);
    expect(meshes.reduce((sum, m) => sum + m.geometry.index!.count / 3, 0)).toBeLessThanOrEqual(20000);
    expect(meshes.every(m => !m.material.map && !m.castShadow)).toBe(true);
  });

  it('supports the kettle foot at all three lugs and cuts a real arch through the stove wall', () => {
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3, x = Math.cos(a) * .035, z = Math.sin(a) * .035;
      expect(step(stove, x, z, .24, .145)).toBeCloseTo(W.stoveHeight, 5);
      expect(step(kettle, x, z, -.01, .025)).toBeCloseTo(0, 5);
    }
    const vent = (y: number, offset: number) => {
      const a = Math.PI / 3 + offset;
      return hit(stove, v(.1 * Math.cos(a), y, .1 * Math.sin(a)), v(0, y));
    };
    expect(vent(.055, 0)).toBeUndefined();
    expect(vent(.080, 0)).toBeUndefined();
    expect(vent(.080, .37)).toBeDefined();
    expect(vent(.055, .53)).toBeDefined();
    expect(vent(.085, 0)).toBeDefined();
    expect(hit(kettle, v(-.05, .128), v(.05, .128))).toBeUndefined();
    expect(step(kettle, 0, 0, .2, .135)).toBeGreaterThan(.168);
  });

  it('places the spout, lip and handle on one plane and fits a vented lid over the mouth', () => {
    const heights = [0, 0, 0];
    const p = (pot.children[0] as THREE.Mesh).geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), j = x > .055 ? 0 : x < -.038 ? 2 : 1;
      heights[j] = Math.max(heights[j], p.getY(i));
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(.002);
    expect(heights[1]).toBeCloseTo(W.potMouth, 5);
    expect(hit(pot, v(-.046, .028, .03), v(-.046, .028, -.03))).toBeUndefined();
    expect(step(pot, .004, .001, .08, 0)).toBeCloseTo(.004, 5);
    expect(step(pot, .019, .001, .08, 0)).toBeCloseTo(W.potMouth, 5);
    const bearing = step(lid, .019, .001, -.01, .04)!;
    expect(bearing + W.lidHeight).toBeCloseTo(W.potMouth, 5);
    expect(step(lid, .0164, 0, -.01, .04)).toBeCloseTo(0, 5);
    expect(step(lid, 0, 0, .04, -.01)).toBeUndefined();
    expect(step(lid, .002, 0, .04, -.01)).toBeGreaterThan(.020);
    expect(hit(pot, v(0, .044), v(.03, .044))!.distance).toBeCloseTo(W.potRadius, 5);
  });

  it('keeps the two bores open all the way from the belly through each stream origin', () => {
    const paths: [THREE.Object3D, THREE.Vector3[], number][] = [
      [pot, [v(0, .017), v(.037, .017), v(.046, .022), v(.054, .034), v(.059, .0394),
        v(.0646, .0427), v(...W.potTip), v(.085, .044)], .0007],
      [kettle, [v(0, .029), v(.056, .029), v(.069, .039), v(.078, .061), v(.083, .069),
        v(.089, .074), v(...W.kettleTip), v(.112, .081)], .0014],
    ];
    for (const [o, path, radius] of paths) {
      for (let i = 1; i < path.length; i++) for (const z of [-radius, radius]) {
        const a = path[i - 1].clone().setZ(z), b = path[i].clone().setZ(z);
        expect(hit(o, a, b)).toBeUndefined();
        expect(hit(o, b, a)).toBeUndefined();
      }
      const tip = path[path.length - 2], a = tip.clone().add(v(-.001, 0)), b = a.clone().setZ(.015);
      expect(hit(o, b, a)!.point.z - hit(o, a, b)!.point.z).toBeGreaterThan(.001);
    }
  });

  it('fits the visible cup liquid to the inner wall and keeps all four vessel sizes at tea scale', () => {
    const cup = cups[0];
    for (const [y, r] of W.cupProfile.slice(1, -1))
      expect(hit(cup, v(0, y), v(-.04, y))!.distance).toBeCloseTo(r, 5);
    expect(step(cup, .002, .001, .05, -.01)).toBeCloseTo(W.cupFloor, 5);
    expect(hit(cup, v(0, W.cupFill), v(.04, W.cupFill))!.distance).toBeCloseTo(W.cupWetRadius, 5);
    const full = ml(cup, W.cupFloor, W.cupHeight, GONGFU_CUP_SIDES);
    expect(full).toBeGreaterThan(30); expect(full).toBeLessThan(32);
    const dose = ml(cup, W.cupFloor, W.cupFill, GONGFU_CUP_SIDES);
    expect(dose).toBeGreaterThan(25); expect(dose).toBeLessThan(26);
    const capacity = ml(pot, .004, W.potMouth, 40);
    expect(capacity).toBeGreaterThan(105); expect(capacity).toBeLessThan(110);
    expect(capacity - 3 * dose).toBeGreaterThan(28); // Room for the expanded leaves.
    const water = ml(kettle, .005, .078, 36);
    expect(water).toBeGreaterThan(450); expect(water).toBeLessThan(470);
  });
});

describe('the wide Chaozhou pot with a lifting bridge', () => {
  const tray = new THREE.Group();
  const { pot: wide, lid: cover } = createGongfuLargePot(tray);
  const body = wide.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const lidMesh = cover.children[0] as typeof body;
  afterAll(() => {
    body.geometry.dispose(); lidMesh.geometry.dispose(); body.material.dispose();
  });

  it('adds two independent batches and enough working capacity for two rounds of three', () => {
    expect(tray.children.map(o => o.name)).toEqual(['gongfu/large-pot', 'gongfu/large-lid']);
    expect(wide.children).toHaveLength(1);
    expect(cover.children).toHaveLength(1);
    expect(body.material).toBe(lidMesh.material);
    expect(body.material.customProgramCacheKey()).toBe('gongfu-zhuni');
    expect(body.castShadow || lidMesh.castShadow).toBe(false);
    expect((body.geometry.index!.count + lidMesh.geometry.index!.count) / 3).toBeLessThan(6400);
    const base = step(wide, 0, 0, .09, 0)!;
    expect(base).toBeCloseTo(.004, 5);
    const volume = ml(wide, base, L.potMouth, 40);
    expect(volume).toBeGreaterThan(155);
    expect(volume).toBeLessThan(159);
    expect(volume).toBeGreaterThan(6 * ml(cups[0], W.cupFloor, W.cupFill, GONGFU_CUP_SIDES));
    expect(new THREE.Box3().setFromObject(wide).max.z).toBeGreaterThan(.043);
    expect(L.potMouth).toBeLessThan(W.potMouth);
    expect(step(wide, .023, 0, -.01, .02)).toBeCloseTo(0, 6);
  });

  it('keeps the three heights level and the entire curved spout hollow', () => {
    const heights = [0, 0, 0], p = body.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), j = x > .05 ? 0 : x < -.045 ? 2 : 1;
      heights[j] = Math.max(heights[j], p.getY(i));
    }
    expect(heights[1]).toBeCloseTo(L.potMouth, 5);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(.002);
    expect(hit(wide, v(-.058, .024, .03), v(-.058, .024, -.03))).toBeUndefined();
    const path = [v(0, .017), v(.046, .017), v(.052, .0189), v(.066, .0276),
      v(.079, .0352), v(.082, .037), v(.0835, .0391), v(...L.potTip), v(.085, .046)];
    for (let i = 1; i < path.length; i++) for (const z of [-.001, .001]) {
      const a = path[i - 1].clone().setZ(z), b = path[i].clone().setZ(z);
      expect(hit(wide, a, b)).toBeUndefined();
      expect(hit(wide, b, a)).toBeUndefined();
    }
    const a = v(.0835, .0391), b = a.clone().setZ(.012);
    expect(hit(wide, b, a)!.point.z - hit(wide, a, b)!.point.z).toBeGreaterThan(.001);
  });

  it('seats the vented cover on its flange and lifts clear for the tea scoop', () => {
    expect(hit(wide, v(0, .04), v(.04, .04))!.distance).toBeCloseTo(L.potRadius, 5);
    expect(step(wide, .025, 0, .08, 0)).toBeCloseTo(L.potMouth, 5);
    expect(step(cover, .025, 0, -.01, .04)! + L.lidHeight).toBeCloseTo(L.potMouth, 5);
    expect(step(cover, .022, 0, -.01, .04)).toBeCloseTo(0, 5);
    expect(step(cover, 0, 0, -.01, .014)).toBeUndefined(); // through the vent
    expect(hit(cover, v(0, .013, -.02), v(0, .013, .02))).toBeUndefined(); // under the bridge
    expect(step(cover, 0, 0, .04, .015)).toBeGreaterThan(.021);
    try {
      cover.position.y = L.lidHeight; tray.updateMatrixWorld(true);
      expect(step(tray, .006, 0, .09, 0)).toBeGreaterThan(L.potMouth);
      cover.position.y += .012; tray.updateMatrixWorld(true);
      expect(new THREE.Box3().setFromObject(cover).min.y).toBeGreaterThan(L.potMouth);
      cover.position.z += .10; tray.updateMatrixWorld(true);
      expect(step(tray, .006, 0, .09, 0)).toBeCloseTo(.004, 5);
    } finally {
      cover.position.set(0, 0, 0); tray.updateMatrixWorld(true);
    }
  });
});
