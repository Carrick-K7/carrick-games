import { afterAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { VILLA_HOME_LIGHTS } from '../src/villaHome.js';
import { makeCeilingFixture } from '../src/villaLightFixtures.js';
import { VillaModelBuilder } from '../src/villaModel.js';
import { advanceVillaMotion, createVillaMotion, jumpVillaMotion, villaBodyHeight } from '../src/villaMotion.js';
import { STOREY, villaSupportAt, type VillaPosition } from '../src/villaWorld.js';

// Isolate the domestic subset so changes to the garden or garage cannot mask
// a new draw call or a triangle regression in this fixture.
const rooms = VILLA_HOME_LIGHTS.filter(r =>
  ['living', 'tea-room', 'east-lounge', 'master', 'guest', 'reading-hall', 'study', 'massage'].includes(r.id));
const builder = new VillaModelBuilder(new THREE.Group(), 'domestic');
const metal = new THREE.MeshStandardMaterial(), porcelain = new THREE.MeshStandardMaterial();
const lamps = rooms.flatMap(room => {
  const floor = room.floor * STOREY, opal = new THREE.MeshStandardMaterial();
  const scale = room.id === 'tea-room' ? 1.13 : ['guest', 'master'].includes(room.id) ? .83 : 1;
  return room.fixtures.map(p => {
    makeCeilingFixture(builder, room.id, p, floor + 3.39, metal, porcelain, opal);
    return { p, floor, opal, scale };
  });
});
const root = builder.finish();
root.updateMatrixWorld(true);
const parts = root.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
afterAll(() => {
  for (const part of parts) { part.geometry.dispose(); part.material.dispose(); }
  porcelain.dispose();
});

function fromBelow(p: VillaPosition, radius: number) {
  // Aim between neighbouring meridians, off the shared triangle edges.
  const origin = new THREE.Vector3(p.x + radius * Math.cos(.04), p.y - .18, p.z + radius * Math.sin(.04));
  return new THREE.Raycaster(origin, new THREE.Vector3(0, 1, 0), 0, .25).intersectObjects(parts, false)[0];
}

describe('two-tier domestic opal fixture', () => {
  it('exposes both bowls on one room circuit, separated by a metal collar under a rolled reflector', () => {
    const satin = parts.find(m => m.material.name === 'indoor light / spun satin')!.material;
    const enamel = parts.find(m => m.material.name === 'indoor light / fired enamel')!.material;
    for (const { p, opal, scale } of lamps) {
      const bands = [[.005, opal], [.175, satin], [.193, metal], [.238, opal],
        [.300, enamel], [.325, metal], [.350, satin]] as const;
      for (const [r, finish] of bands) {
        const hit = fromBelow(p, r * scale);
        expect((hit.object as THREE.Mesh).material).toBe(finish);
      }
      expect(fromBelow(p, .355 * scale)).toBeUndefined();
    }
  });

  it('beds the ferrule under the bell and both sockets inside the unscaled wire', () => {
    for (const { p, floor, scale } of lamps) {
      // Aim at a flat of the ferrule. Probe the sockets just inside the
      // 6.47 mm apothem of the octagonal wire, looking towards each end.
      const contact = (r: number, y: number, dy: number) => {
        const origin = new THREE.Vector3(p.x + r * Math.cos(Math.PI / 12), y, p.z + r * Math.sin(Math.PI / 12));
        return new THREE.Raycaster(origin, new THREE.Vector3(0, dy, 0), 0, .03).intersectObjects(parts, false)[0].point.y;
      };
      expect(contact(.050 * scale, p.y + .086, 1)).toBeLessThan(p.y + .102);
      expect(contact(.00635, p.y + .16, -1)).toBeGreaterThan(p.y + .139);
      const ceiling = floor + 3.39;
      expect(contact(.00635, ceiling - .05, 1)).toBeLessThan(ceiling - .035);
    }
  });

  it('keeps at least 250 mm of headroom at the apex of an unrestricted jump under every bowl', () => {
    const motion = createVillaMotion();
    jumpVillaMotion(motion);
    let peak = 0;
    for (let i = 0; i < 240; ++i) {
      advanceVillaMotion(motion, 1 / 240, () => true);
      peak = Math.max(peak, villaBodyHeight(motion) + motion.offset);
    }
    for (const { p, floor } of lamps) {
      expect(villaSupportAt(p.x, p.z, floor, peak)).toBeCloseTo(floor, 4);
      const bottom = fromBelow(p, 0).point.y;
      expect(bottom).toBeCloseTo(p.y - .132, 5);
      expect(bottom - floor - peak).toBeGreaterThanOrEqual(.25);
    }
  });

  it('batches fourteen lamps into eight circuits and three shared finishes within the original budget', () => {
    expect(lamps).toHaveLength(14);
    expect(parts).toHaveLength(11);
    expect(new Set(parts.map(m => m.material)).size).toBe(parts.length);
    expect(parts.every(m => m.geometry.userData.villaRigidBatch && !m.material.map)).toBe(true);
    const triangles = parts.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0);
    expect(triangles).toBeLessThanOrEqual(1316 * lamps.length);
  });
});
