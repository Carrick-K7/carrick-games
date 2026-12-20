import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  VILLA_ESTATE_BOUNDS, VILLA_ESTATE_FENCE_SEGMENTS, VILLA_GARAGE_ALL_BAYS, VILLA_GARAGE_BAYS,
  VILLA_GARAGE_COLUMNS, VILLA_GARAGE_EXTENT, VILLA_GARAGE_GALLERY_BAYS, VILLA_GARAGE_PLAN,
  VILLA_GARAGE_SERVICE_HALL, VILLA_GARAGE_WORKSHOP, VILLA_NORTH_WALL, VILLA_PICKUP, VILLA_SUV,
} from '../src/villaEstateLayout.js';
import { VILLA_BADMINTON } from '../src/villaBadmintonLayout.js';
import {
  VILLA_OPENING_SCHEDULE, VILLA_RAILS, VILLA_WALL_COLLIDERS, moveVillaPlayer, villaCollides,
  type VillaCollider, type VillaPosition,
} from '../src/villaWorld.js';
import { createVillaEstateModel } from '../src/villaEstateModel.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { createVillaGarden } from '../src/villaGarden.js';
import { VILLA_GARAGE_APRON } from '../src/villaDrivingCourse.js';
import { VILLA_CAR_LIMITS, villaDrivingPoseBlocked } from '../src/villaDriving.js';
import { VILLA_PICKUP_LIMITS, villaPickupPoseBlocked } from '../src/villaPickup.js';
import { VILLA_SUV_LIMITS, villaSuvPoseBlocked } from '../src/villaSuv.js';

const plan = VILLA_GARAGE_PLAN;
const southBays = VILLA_GARAGE_BAYS;
const northBays = VILLA_GARAGE_GALLERY_BAYS;
type VillaBay = (typeof VILLA_GARAGE_ALL_BAYS)[number];
const bayFront = (bay: VillaBay) => bay.row === 'south' ? plan.innerMaxZ : plan.northRowFrontZ;
const bayBack = (bay: VillaBay) => bay.row === 'south' ? plan.southRowBackZ : plan.northRowBackZ;
const bayDepth = (bay: VillaBay) => bayFront(bay) - bayBack(bay);

/** The three road vehicles, with their own turning geometry. */
const FLEET = [
  { id: 'sedan', limits: VILLA_CAR_LIMITS, blocked: villaDrivingPoseBlocked, centre: { x: 32.4, z: -2.6 },
    body: { minX: 32.4 - VILLA_CAR_LIMITS.halfWidth, maxX: 32.4 + VILLA_CAR_LIMITS.halfWidth, minZ: -2.6 - VILLA_CAR_LIMITS.halfLength, maxZ: -2.6 + VILLA_CAR_LIMITS.halfLength } },
  { id: 'pickup', limits: VILLA_PICKUP_LIMITS, blocked: villaPickupPoseBlocked, centre: { x: 37.7, z: -2.6 }, body: VILLA_PICKUP.body },
  { id: 'suv', limits: VILLA_SUV_LIMITS, blocked: villaSuvPoseBlocked, centre: { x: 46.9, z: -2.6 }, body: VILLA_SUV.body },
] as const;

/** Everything the garage floor actually carries: the shell, the rails, the
 *  columns, the workshop props and the house furniture beside the door. */
function garageColliders(): VillaCollider[] {
  const paint = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
  const scene = new THREE.Scene();
  let colliders: VillaCollider[] = [];
  try {
    const furnished = furnishVilla(scene), garden = createVillaGarden(scene);
    colliders = [...VILLA_WALL_COLLIDERS, ...VILLA_RAILS, ...furnished.colliders, ...garden.colliders];
  } finally { vi.unstubAllGlobals(); }
  return [...colliders, ...createVillaEstateModel(new THREE.Group()).colliders];
}

/** The three parked vehicles, as the scene holds them. */
function parkedFleet(): VillaCollider[] {
  return FLEET.map(vehicle => ({ ...vehicle.body, minY: 0, maxY: vehicle.limits.height }));
}

/** The vehicle's own minimum turning radius at full lock. */
const turnRadius = (wheelbase: number, maxSteer: number) => wheelbase / Math.tan(maxSteer);

/** The real path into an open gallery bay: the aisle run east, the turn the
 *  vehicle's own wheelbase and lock radius allow, then the last stretch north
 *  into the bay. The swept box is checked, not just the centre point. */
function sweepIntoBay(bay: { x: number; z: number }, wheelbase: number, maxSteer: number, halfLength: number) {
  const R = turnRadius(wheelbase, maxSteer);
  const centre = { x: bay.x - R, z: plan.aisleZ - R };
  const poses: { x: number; z: number; yaw: number }[] = [];
  // The straight run starts at the westernmost place the vehicle actually
  // fits: its tail must stay inside the shell's west wall, so the centre
  // cannot stand nearer than that wall plus the vehicle's own length.
  const start = plan.innerMinX + Math.max(halfLength + .05, 1.2);
  for (let x = start; x <= centre.x; x += .4) poses.push({ x, z: plan.aisleZ, yaw: Math.PI / 2 });
  for (let a = 0; a <= Math.PI / 2 + 1e-9; a += Math.PI / 90) {
    poses.push({ x: centre.x + R * Math.sin(a), z: centre.z + R * Math.cos(a), yaw: a + Math.PI / 2 });
  }
  for (let z = centre.z; z <= bay.z + 1e-9; z += .1) poses.push({ x: bay.x, z, yaw: Math.PI });
  return poses;
}

describe('Villa big garage: sixteen bays, one aisle and a marked walkway', () => {
  it('has sixteen bays in two rows, every one at least 2.8 m wide and 5.5 m deep', () => {
    expect(VILLA_GARAGE_ALL_BAYS).toHaveLength(16);
    expect(southBays).toHaveLength(8);
    expect(northBays).toHaveLength(8);
    for (const bay of VILLA_GARAGE_ALL_BAYS) {
      expect(bay.doorMaxX - bay.doorMinX, `${bay.id} width`).toBeGreaterThanOrEqual(2.8);
      expect(bayDepth(bay), `${bay.id} depth`).toBeGreaterThanOrEqual(5.5);
      expect(bay.doorMinX, `${bay.id} west edge`).toBeGreaterThan(plan.innerMinX);
      expect(bay.doorMaxX, `${bay.id} east edge`).toBeLessThan(plan.innerMaxX);
    }
    for (let i = 0; i < VILLA_GARAGE_ALL_BAYS.length; i++) for (let j = i + 1; j < VILLA_GARAGE_ALL_BAYS.length; j++) {
      const a = VILLA_GARAGE_ALL_BAYS[i]!, b = VILLA_GARAGE_ALL_BAYS[j]!;
      if (a.row !== b.row) continue;
      expect(Math.min(a.doorMaxX, b.doorMaxX) - Math.max(a.doorMinX, b.doorMinX), `${a.id}/${b.id} overlap`).toBeLessThanOrEqual(0);
    }
    expect(plan.southRowBackZ).toBeGreaterThan(plan.northRowFrontZ);
  });

  it('fills the approved 33.8 by 28 m shell and keeps a service hall behind the gallery row', () => {
    const g = VILLA_GARAGE_EXTENT;
    expect(g.minX).toBe(28.2);
    expect(g.maxX).toBe(62);
    expect(g.minZ).toBe(-26);
    expect(g.maxZ).toBe(2);
    expect((g.maxX - g.minX) * (g.maxZ - g.minZ)).toBeCloseTo(946.4, 1);
    // The aisle is wide enough for the pickup's own 5.89 m turning radius.
    expect(plan.aisleWidth).toBeGreaterThanOrEqual(turnRadius(VILLA_PICKUP_LIMITS.wheelbase, VILLA_PICKUP_LIMITS.maxSteer));
    // The service hall is a real room behind the open bays, not leftover floor.
    expect(VILLA_GARAGE_SERVICE_HALL.maxZ).toBe(plan.northRowBackZ);
    expect(VILLA_GARAGE_SERVICE_HALL.maxZ - VILLA_GARAGE_SERVICE_HALL.minZ).toBeGreaterThan(6);
    expect(VILLA_GARAGE_WORKSHOP.maxZ).toBe(plan.northRowFrontZ);
    expect(VILLA_GARAGE_WORKSHOP.maxX).toBeLessThanOrEqual(northBays[0]!.doorMinX);
  });

  it('keeps the four original bays exactly where the old garage had them', () => {
    expect(VILLA_GARAGE_BAYS.slice(0, 4).map(b => [b.id, b.x, b.z, b.doorMinX, b.doorMaxX])).toEqual([
      ['sedan', 32.4, -2.6, 30.2, 34.7],
      ['pickup', 37.7, -2.6, 35.5, 39.9],
      ['reserved-1', 42.2, -2.6, 40.3, 44.2],
      ['reserved-2', 46.9, -2.6, 44.9, 49],
    ]);
    expect(VILLA_GARAGE_EXTENT.minX).toBe(28.2);
    expect(VILLA_GARAGE_EXTENT.maxZ).toBe(2);
    expect(VILLA_GARAGE_EXTENT.maxX).toBeGreaterThan(51);
  });

  it('never stands inside the badminton hall and never crosses the estate boundary', () => {
    const hall = VILLA_BADMINTON.bounds, g = VILLA_GARAGE_EXTENT;
    const overlaps = g.maxX > hall.minX && g.minX < hall.maxX && g.maxZ > hall.minZ && g.minZ < hall.maxZ;
    expect(overlaps, 'the garage shell must stay clear of the indoor court').toBe(false);
    expect(g.maxX).toBeLessThanOrEqual(VILLA_ESTATE_BOUNDS.maxX);
    expect(g.maxZ).toBeLessThanOrEqual(VILLA_ESTATE_BOUNDS.maxZ);
    expect(g.minZ).toBeGreaterThan(VILLA_ESTATE_BOUNDS.minZ);
  });

  it('keeps the estate fence out of the garage shell and closes the boundary with it', () => {
    const g = VILLA_GARAGE_EXTENT;
    for (const segment of VILLA_ESTATE_FENCE_SEGMENTS) {
      const minX = Math.min(segment.from.x, segment.to.x), maxX = Math.max(segment.from.x, segment.to.x);
      const minZ = Math.min(segment.from.z, segment.to.z), maxZ = Math.max(segment.from.z, segment.to.z);
      const inside = maxX > g.minX && minX < g.maxX && maxZ > g.minZ && minZ < g.maxZ;
      expect(inside, `fence ${minX},${minZ} -> ${maxX},${maxZ}`).toBe(false);
    }
    const east = VILLA_ESTATE_FENCE_SEGMENTS.filter(f => f.from.x === VILLA_ESTATE_BOUNDS.maxX + .3 && f.from.x === f.to.x);
    expect(east).toHaveLength(3);
    expect(east.every(f=>Math.max(f.from.z,f.to.z)<=8||Math.min(f.from.z,f.to.z)>=18)).toBe(true);
    expect(east.some(f => Math.min(f.from.z, f.to.z) <= g.minZ)).toBe(true);
    expect(east.some(f => Math.min(f.from.z, f.to.z) >= g.maxZ)).toBe(true);
  });

  it('walks the marked walkway from the house door to the east end of the garage', () => {
    const colliders = [...garageColliders(), ...parkedFleet()];
    const route: readonly (readonly [number, number])[] = [[27.6, .5], [29.1, .5], [29.1, -6.65], [61, -6.65]];
    let p: VillaPosition = { x: 27.6, y: 0, z: .5 };
    for (const [x, z] of route) {
      const count = Math.max(1, Math.ceil(Math.hypot(x - p.x, z - p.z) / .05));
      const dx = (x - p.x) / count, dz = (z - p.z) / count;
      for (let i = 0; i < count; i++) {
        const next = moveVillaPlayer(p, dx, dz, colliders);
        expect(villaCollides(next, colliders), `walkway at ${next.x.toFixed(2)},${next.z.toFixed(2)}`).toBe(false);
        p = next;
      }
      expect(p.x, `walkway leg to ${x},${z}`).toBeCloseTo(x, 1);
      expect(p.z, `walkway leg to ${x},${z}`).toBeCloseTo(z, 1);
    }
    expect(p.x).toBeCloseTo(61, 1);
    expect(p.z).toBeCloseTo(-6.65, 1);
    expect(plan.walk.bandSouthZ - plan.walk.bandNorthZ).toBeGreaterThanOrEqual(1.2);
    expect(plan.walk.legEastX - plan.walk.legWestX).toBeGreaterThanOrEqual(1.2);
    // The walk is a real 40 m step-by-step collision sweep over every wall,
    // rail and prop in the garage: it needs more than the default budget.
  }, 30_000);

  it('reaches every bay with every vehicle in the fleet', () => {
    // The south wall's own door openings are checked separately; the route
    // check is about the garage's interior, so the wall pieces that sit in a
    // bay's mouth are left out of it.
    const inDoorMouth = (c: VillaCollider) => c.maxZ > 1.6 && c.minZ < 2.4 && c.maxY > .2
      && southBays.some(b => c.minX >= b.doorMinX - .12 && c.maxX <= b.doorMaxX + .12);
    const colliders = garageColliders().filter(c => !inDoorMouth(c));
    // The roller-door row takes a straight run from the apron through the
    // bay's own door.
    for (const vehicle of FLEET) for (const bay of southBays) {
      for (let z = 9; z >= bay.z; z -= .25) {
        const pose = { x: bay.x, z, yaw: Math.PI };
        expect(vehicle.blocked(pose, colliders), `${vehicle.id} into ${bay.id} at ${bay.x.toFixed(1)},${z.toFixed(1)}`).toBe(false);
      }
    }
    // The gallery row is entered from the aisle on the vehicle's own turning
    // arc: the minimum radius at full lock, with the nose that far ahead of
    // the rear axle. A straight run into the mouth would push the nose into
    // the east wall, which is exactly what the arc avoids.
    for (const vehicle of FLEET) for (const bay of northBays) {
      // The vehicle must be able to reach the turn at all: the aisle has to
      // hold its own straight run before the arc starts.
      const R = turnRadius(vehicle.limits.wheelbase, vehicle.limits.maxSteer);
      expect(plan.innerMinX + vehicle.limits.halfLength + .05, `${vehicle.id} run into ${bay.id}`).toBeLessThanOrEqual(bay.x - R);
      for (const pose of sweepIntoBay(bay, vehicle.limits.wheelbase, vehicle.limits.maxSteer, vehicle.limits.halfLength)) {
        expect(vehicle.blocked(pose, colliders), `${vehicle.id} into ${bay.id} at ${pose.x.toFixed(1)},${pose.z.toFixed(1)}`).toBe(false);
      }
    }
  }, 60_000);

  it('cuts a roller door for every bay of the south row', () => {
    const openings = VILLA_OPENING_SCHEDULE.filter(s => s.axis === 'x' && s.fixed === VILLA_GARAGE_EXTENT.maxZ && s.door);
    for (const bay of southBays) {
      const found = openings.some(s => Math.abs(s.from - bay.doorMinX) < .001 && Math.abs(s.to - bay.doorMaxX) < .001);
      expect(found, `${bay.id} has no roller door`).toBe(true);
    }
  });

  it('parks every vehicle wholly inside every bay', () => {
    // Each vehicle is moved to the bay it is asked about, so the question is
    // whether THAT vehicle could park in THAT bay, not where it stands now.
    const holds = (vehicle: (typeof FLEET)[number], bay: VillaBay) => {
      const dx = bay.x - vehicle.centre.x, dz = bay.z - vehicle.centre.z;
      const body = { minX: vehicle.body.minX + dx, maxX: vehicle.body.maxX + dx, minZ: vehicle.body.minZ + dz, maxZ: vehicle.body.maxZ + dz };
      return body.minX >= bay.doorMinX && body.maxX <= bay.doorMaxX && body.minZ >= bayBack(bay) && body.maxZ <= bayFront(bay);
    };
    for (const bay of VILLA_GARAGE_ALL_BAYS) for (const vehicle of FLEET) {
      expect(holds(vehicle, bay), `${vehicle.id} does not fit ${bay.id}`).toBe(true);
    }
  });

  it('serves every roller door from the paved apron', () => {
    for (const bay of southBays) {
      expect(bay.doorMinX, `${bay.id} apron`).toBeGreaterThanOrEqual(VILLA_GARAGE_APRON.minX);
      expect(bay.doorMaxX, `${bay.id} apron`).toBeLessThanOrEqual(VILLA_GARAGE_APRON.maxX);
    }
  });

  it('stands every column in a gap between bays, never in a bay mouth or the walkway', () => {
    for (const column of VILLA_GARAGE_COLUMNS) {
      for (const bay of VILLA_GARAGE_ALL_BAYS) {
        const inX = column.x > bay.doorMinX - column.width / 2 && column.x < bay.doorMaxX + column.width / 2;
        const inZ = column.z > bayBack(bay) - .25 && column.z < bayFront(bay) + .25;
        expect(inX && inZ, `column at ${column.x} stands in bay ${bay.id}`).toBe(false);
      }
      const inBand = column.z > plan.walk.bandNorthZ - .25 && column.z < plan.walk.bandSouthZ + .25
        && column.x > plan.walk.legEastX - .25 && column.x < plan.walk.eastX + .25;
      expect(inBand, `column at ${column.x} stands in the walkway`).toBe(false);
      // The columns stand on the gallery's back line, the edge of the service hall.
      expect(column.z).toBeCloseTo(plan.northRowBackZ, 5);
    }
  });

  it('closes the garage west side, so nothing can drive out sideways onto the lawn', () => {
    const colliders = garageColliders();
    const north = VILLA_GARAGE_EXTENT.minZ - .11, south = VILLA_NORTH_WALL.inner;
    // The wall's own edges are computed from the two ends, so they land on the
    // house's north wall to within a float; a 1 mm tolerance keeps the check
    // about a real gap rather than about the last binary digit.
    const EPS = 1e-6;
    const returnWall = colliders.find(c => c.minX <= VILLA_GARAGE_EXTENT.minX + EPS && c.maxX >= VILLA_GARAGE_EXTENT.minX - EPS
      && c.minZ <= north + EPS && c.maxZ >= south - EPS);
    expect(returnWall, 'the garage needs a west return wall north of the house').toBeDefined();
    // A car nose-in against that wall is blocked by the shell, not by luck.
    expect(villaPickupPoseBlocked({ x: VILLA_GARAGE_EXTENT.minX + 1.2, z: -22, yaw: Math.PI / 2 }, colliders)).toBe(true);
  });
});
