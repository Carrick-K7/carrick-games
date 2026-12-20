import { describe, expect, it } from 'vitest';
import { inSouth, southHeight, VILLA_CIRCUITS, VILLA_GOLF } from '../src/villaSouth';
import { away, offset, SOUTH_ROADS, southPaving, southRailContact, southRoadMargin } from '../src/villaSouthRoads';
import { villaDrivingPoseBlocked } from '../src/villaDriving';
import { villaFlightGroundHeight, villaBrookedGroundHeight } from '../src/villaDownlandRelief';
import { villaTerrainHeight } from '../src/villaEstateLayout';
import { villaSupportAt } from '../src/villaWorld';

describe('south drive, returning tracks and fairways', () => {
  it('opens the south spur all the way from the old oval to the fork', () => {
    for (let z = 151; z <= 278; z += 0.5) {
      const pose = { x: 14, z, yaw: 0 };
      expect(villaDrivingPoseBlocked(pose, [])).toBe(false);
      expect(villaSupportAt(pose.x, z, villaTerrainHeight(pose.x, z))).toBeCloseTo(villaTerrainHeight(pose.x, z), 4);
    }
  });
  it('keeps closed, independently accessible circuits at full plan length without tracing back over the SVG cap', () => {
    expect(VILLA_CIRCUITS.map((c) => c.metres)).toEqual([20832, 5451]);
    expect(away(VILLA_CIRCUITS[0].entry, VILLA_CIRCUITS[1].entry)).toBeGreaterThan(2000);
    for (const { route, approach, entry, metres } of VILLA_CIRCUITS) {
      expect(approach.at(-1)).toEqual(entry);
      expect(route.at(-1)).toEqual(route[0]);
      const dist = route.slice(1).reduce((sum, q, i) => sum + away(q, route[i]), 0);
      expect(dist).toBeCloseTo(metres, 6);
      const angles = route.slice(1).map((b, i) => Math.atan2(b.x - route[i].x, b.z - route[i].z));
      const turns = angles.map((a, i) => Math.acos(Math.cos(a - angles.at(i - 1)!)));
      expect(Math.max(...turns)).toBeLessThan(Math.PI / 3);
      expect(southRailContact(entry, 0, 1, 2.9)).toBe(false);
    }
  });
  it('checks every road station against the real terrain, flight contact, approach cuts and nearby rails', () => {
    for (const { sections, guarded, rail, lift } of SOUTH_ROADS) {
      let intrusion = -Infinity,
        maxError = 0;
      for (const [i, p] of sections.entries()) {
        if (p.z <= 180) continue;
        if ((southPaving(p.x, p.z) ?? 0) < lift) throw new Error('Missing wheel surface at ' + i);
        const yaw = Math.atan2(p.nz, -p.nx);
        if (!inSouth(p.x, p.z, 3) || villaDrivingPoseBlocked({ ...p, yaw }, []))
          throw new Error('Unreachable lane at ' + p.x + ', ' + p.z);
        if (p.z >= 224) {
          const h = southHeight(p.x, p.z);
          maxError = Math.max(
            maxError,
            Math.abs(h - villaTerrainHeight(p.x, p.z)),
            Math.abs(h - villaFlightGroundHeight(p.x, p.z)),
          );
          intrusion = Math.max(intrusion, villaBrookedGroundHeight(p.x, p.z) - h);
        }
        if (guarded[i] && i % 23 === 0)
          for (const sign of [-1, 1]) {
            expect(southRailContact(offset(p, rail * sign), yaw, 1, 2.5)).toBe(true);
            expect(southRoadMargin(p)).toBe(false);
          }
      }
      expect(maxError).toBeLessThan(0.001);
      expect(intrusion).toBeLessThan(0);
    }
  });
  it('lays out two separate par-36 nines with the intended measured tee-to-cup distances', () => {
    expect(VILLA_GOLF).toHaveLength(18);
    expect(VILLA_GOLF.reduce((s, h) => s + h.metres, 0)).toBe(6492);
    for (const start of [0, 9]) {
      const nine = VILLA_GOLF.slice(start, start + 9);
      expect(nine.reduce((s, h) => s + h.par, 0)).toBe(36);
      for (const [i, h] of nine.entries()) {
        expect(away(h.tee, h.green)).toBeCloseTo(h.metres, 4);
        expect(away(h.green, nine[(i + 1) % 9].tee)).toBeLessThan(165);
        expect(inSouth(h.green.x, h.green.z, 20)).toBe(true);
        expect(southHeight(h.green.x, h.green.z)).toBe(southHeight(h.tee.x, h.tee.z));
        for (const { tee, green } of VILLA_GOLF) {
          if (tee === h.tee) continue;
          const t = Math.min(
            1,
            Math.max(
              0,
              ((tee.x - h.tee.x) * (h.green.x - h.tee.x) + (tee.z - h.tee.z) * (h.green.z - h.tee.z)) / h.metres ** 2,
            ),
          );
          expect(
            away(tee, { x: h.tee.x + t * (h.green.x - h.tee.x), z: h.tee.z + t * (h.green.z - h.tee.z) }),
          ).toBeGreaterThan(27);
          expect(away(green, h.green)).toBeGreaterThan(35);
        }
      }
    }
  });
});
