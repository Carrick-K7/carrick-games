import * as THREE from 'three';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  advanceVillaWardrobes, createVillaWardrobe, createVillaWardrobes, toggleVillaWardrobe,
  VILLA_MASTER_WARDROBE as W, villaOpenableLabel,
} from '../src/villaWardrobe.js';
import { PLAYER_RADIUS, villaCollides } from '../src/villaWorld.js';

const room = new THREE.Group(), wardrobe = createVillaWardrobe(room);
const doors = wardrobe.root.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
const brass = doors.find(o => (o.material as THREE.Material).name === 'wardrobe/satin-pull')!;
const leaves = Array.from({ length: 10 }, (_, i) => room.getObjectByName(`wardrobe/door-${i + 1}`)!);
const pivots = leaves.map((leaf, i) => leaf.getObjectByName(`wardrobe/pivot-${i + 1}`)!);
beforeEach(() => { wardrobe.update(); room.updateMatrixWorld(true); });
afterAll(() => {
  const materials = new Set<THREE.Material>();
  room.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    o.geometry.dispose(); materials.add(o.material);
  });
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
    m.dispose();
  }
  room.clear();
});

type Point = [number, number, number];
function cast(leaf: THREE.Object3D, from: Point, to: Point) {
  const a = leaf.localToWorld(new THREE.Vector3(...from)), b = leaf.localToWorld(new THREE.Vector3(...to));
  return new THREE.Raycaster(a, b.clone().sub(a).normalize(), 0, a.distanceTo(b)).intersectObjects(doors, false)[0];
}

describe('master wardrobe brasswork', () => {
  it('seats both bevelled rings into the panel and maintains a 78 mm finger space on all ten closed fronts', () => {
    for (const [i, leaf] of leaves.entries()) {
      for (const y of [-.32, .01]) {
        const depth = (x: number) => {
          const hit = cast(leaf, [x, y, .15], [x, y, 0]);
          expect(hit.instanceId).toBe(i);
          return leaf.worldToLocal(hit.point).z;
        };
        const rim = depth(.0234);
        expect(rim - depth(.0166)).toBeGreaterThan(.0015);
        expect(rim - depth(.025)).toBeGreaterThan(.003);
        expect(depth(.027)).toBeCloseTo(.013, 4);
        expect(cast(leaf, [0, y, -.04], [0, y, 0]).object).toBe(brass);
      }
      for (const y of [-.266, -.155, -.044]) {
        const back = cast(leaf, [0, y, .052], [0, y, .14]);
        const oak = cast(leaf, [0, y, .052], [0, y, 0]);
        expect(back.object).toBe(brass);
        expect(back.distance + oak.distance).toBeCloseTo(.078, 4);
        expect(cast(leaf, [-.055, y, .078], [.055, y, .078])).toBeUndefined();
      }
    }
  });

  it('keeps the directional satin strokes and straight specular line in the existing metal draw', () => {
    expect(doors).toHaveLength(3);
    expect(doors.every(m => m.count === 10 && !m.geometry.groups.length)).toBe(true);
    expect(brass.geometry.index!.count / 3).toBeLessThanOrEqual(432);
    const material = brass.material as THREE.MeshStandardMaterial;
    const map = material.roughnessMap as THREE.DataTexture;
    expect(map.generateMipmaps).toBe(true);
    expect(map.image.data!.byteLength).toBeLessThanOrEqual(1024);
    const grain = Array.from(map.image.data! as Uint8Array).filter((_, i) => i % 2);
    expect(Math.max(...grain) - Math.min(...grain)).toBeGreaterThan(80);
    const sample = (x: number, y: number) => cast(leaves[6], [x, y, .14], [x, y, .10]);
    const top = sample(.002, -.04), base = sample(.002, -.27), side = sample(.009, -.04);
    expect(top.uv!.y).toBeCloseTo(base.uv!.y, 5);
    expect(Math.abs(top.uv!.y - side.uv!.y)).toBeGreaterThan(.08);
    expect(top.normal!.normalize().dot(base.normal!.normalize())).toBeGreaterThan(.9999);
  });

  it('keeps both oak stains in one static batch and only translates the sliding hardware', () => {
    const meshes: THREE.Mesh[] = [];
    wardrobe.root.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o); });
    expect(meshes).toHaveLength(12);
    const dynamic = meshes.filter(m => m.geometry.getAttribute('position').usage === THREE.DynamicDrawUsage);
    expect(dynamic).toHaveLength(1);
    expect(dynamic[0].geometry.getAttribute('position').count).toBeLessThanOrEqual(1344);
    expect(dynamic[0].geometry.userData.villaRigidBatch).toBe(false);
    const wood = meshes.filter(m => !(m instanceof THREE.InstancedMesh)
      && (m.material as THREE.Material).userData.villaInteriorFinish === 'oak');
    expect(wood).toHaveLength(1);
    expect((wood[0].material as THREE.MeshStandardMaterial).vertexColors).toBe(true);
    const tint = wood[0].geometry.getAttribute('color');
    for (const [x, expected] of [[-15.64, 0xa79079], [-14.86, 0xfff2db]]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, W.y + .95, 1.1), new THREE.Vector3(0, 0, -1));
      const i = ray.intersectObjects(wood)[0].face!.a;
      const c = new THREE.Color(expected);
      expect(tint.getX(i)).toBeCloseTo(c.r, 2);
      expect(tint.getY(i)).toBeCloseTo(c.g, 2);
      expect(tint.getZ(i)).toBeCloseTo(c.b, 2);
    }
  });

  it('keeps each paired hinge on its guide while the outer two stay fixed through a timed open and close', () => {
    const state = createVillaWardrobes(), bay = room.getObjectByName('Bedroom/wardrobe-bay-4')!;
    const carcass = wardrobe.colliders.filter(c => !wardrobe.doorColliders.includes(c));
    expect(2.90 - Math.max(...carcass.map(c => c.maxZ))).toBeCloseTo(1.97, 5);
    expect(bay.position.x).toBeCloseTo(W.approach.x, 5);
    expect(W.approach).toEqual({ x: -12.26, y: 3.6, z: 2.05 });
    const pivot = (leaf: THREE.Object3D, i: number) => leaf.localToWorld(new THREE.Vector3(i % 2 ? .248 : -.248, 0, 0));
    const hinges = leaves.map(pivot);
    const hardware: THREE.Mesh[] = [];
    wardrobe.root.traverse(o => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.material.metalness > .5) hardware.push(o);
    });
    const probe = (x: number, y: number, z: number, sign = -1) =>
      new THREE.Raycaster(new THREE.Vector3(x, W.y + y, W.z + z), new THREE.Vector3(0, 0, sign), 0, .05)
        .intersectObjects(hardware, false)[0].point.z - W.z;
    for (const opening of [true, false]) {
      expect(toggleVillaWardrobe(state, W.id)).toBe(true);
      expect(villaOpenableLabel(W.id, state.wardrobes[W.id].open, true)).toBe(opening ? '关闭衣柜' : '打开衣柜');
      for (const progress of [.5, opening ? 1 : 0]) {
        advanceVillaWardrobes(state, .475);
        expect(wardrobe.update(state)).toBe(true);
        room.updateMatrixWorld(true);
        expect(villaCollides(W.approach, wardrobe.colliders, 1.75)).toBe(false);
        for (const [i, leaf] of leaves.entries()) {
          expect(leaf.userData.openFraction).toBeCloseTo(progress);
          const axis = pivot(leaf, i), sign = i % 2 ? -1 : 1;
          expect(pivots[i].getWorldPosition(new THREE.Vector3()).distanceTo(axis)).toBeLessThan(1e-6);
          expect(axis.z).toBeCloseTo(hinges[i].z, 6);
          expect(leaf.rotation.y).toBeCloseTo(-sign * progress * Math.PI * .49, 6);
          if (i === 0 || i === 9) expect(axis.distanceTo(hinges[i])).toBeLessThan(1e-6);
          else {
            const travel = sign * (axis.x - hinges[i].x);
            expect(travel).toBeCloseTo(progress === 1 ? .1036 : progress === .5 ? .0423 : 0, 3);
            for (const y of [.41, 1.37, 2.34]) {
              // Solid pin and sliding shoe at the new axis, fixed lips and
              // recessed channel floor on the unoccupied half of the rail.
              expect(probe(axis.x, y + .012, .45)).toBeCloseTo(.43193, 4);
              expect(probe(axis.x, y + .026, .3765, 1)).toBeCloseTo(.378, 4);
              const free = hinges[i].x + sign * (travel < .052 ? .104 : 0);
              expect(probe(free, y + .041, .394)).toBeCloseTo(.390, 4);
              expect(probe(free, y + .026, .394)).toBeCloseTo(.376, 4);
            }
          }
          const handle = cast(leaf, [0, -.15, .123], [0, -.15, .10]);
          expect(handle.object).toBe(brass);
          expect(handle.instanceId).toBe(i);
          expect(cast(leaf, [-.055, -.15, .078], [.055, -.15, .078])).toBeUndefined();
          if (!progress) expect(handle.point.z).toBeCloseTo(W.handleFrontZ, 5);
          expect(leaf.worldToLocal(handle.point).z).toBeCloseTo(.119, 5);
          for (const margin of [-.001, .001]) {
            const p = leaf.localToWorld(new THREE.Vector3(0, 0, .119 + PLAYER_RADIUS + margin));
            expect(villaCollides({ x: p.x, y: W.y, z: p.z }, [wardrobe.doorColliders[i]])).toBe(margin < 0);
          }
        }
      }
    }
  });

  it('separates the visible timber, pulls and straps across every bay and encloses them in the live bounds', () => {
    const state = createVillaWardrobes(), matrix = new THREE.Matrix4();
    const parts = doors.map(mesh => {
      const p = mesh.geometry.getAttribute('position'), projected = new Map<string, [number, number]>();
      for (let i = 0; i < p.count; i++) projected.set(p.getX(i) + ',' + p.getZ(i), [p.getX(i), p.getZ(i)]);
      return { mesh, points: [...projected.values()] };
    });
    const probes = Array.from({ length: 5 }, (_, i) => ({ ...W.approach, x: W.x + (i - 2) * W.width / W.bays }));
    let dividerGap = Infinity, meetingGap = Infinity, openWidth = Infinity, spill = -Infinity;
    // X separation of projections suffices at every height. A corner moves
    // less than 2 mm between a sample and its nearest unsampled pose.
    for (let frame = 0; frame <= 480; frame++) {
      state.wardrobes[W.id].progress = frame / 480;
      wardrobe.update(state);
      expect(probes.some(p => villaCollides(p, wardrobe.colliders))).toBe(false);
      let previous = -Infinity;
      for (const [i, bound] of wardrobe.doorColliders.entries()) {
        let lo = Infinity, hi = -Infinity, back = Infinity, front = -Infinity;
        for (const { mesh, points } of parts) {
          mesh.getMatrixAt(i, matrix);
          const m = matrix.elements;
          for (const [x, z] of points) {
            const px = m[0] * x + m[8] * z + m[12], pz = m[2] * x + m[10] * z + m[14];
            lo = Math.min(lo, px); hi = Math.max(hi, px);
            back = Math.min(back, pz); front = Math.max(front, pz);
          }
        }
        spill = Math.max(spill, bound.minX - lo, hi - bound.maxX, bound.minZ - back, front - bound.maxZ);
        if (i % 2) {
          meetingGap = Math.min(meetingGap, lo - previous);
          if (frame === 480) openWidth = Math.min(openWidth, lo - previous);
        } else dividerGap = Math.min(dividerGap, lo - previous);
        previous = hi;
      }
    }
    expect(spill).toBeLessThan(1e-6);
    expect(dividerGap).toBeGreaterThan(.008);
    expect(meetingGap).toBeGreaterThan(.017);
    expect(openWidth).toBeGreaterThan(.719);
  });
});
