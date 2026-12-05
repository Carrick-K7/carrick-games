import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GRAND_JET_WING } from '../src/villaGrandJetModelFlyingSurfaces.js';
import { VILLA_GRAND_JET_GEAR } from '../src/villaGrandJetModelDatums.js';
import { VILLA_EXECUTIVE_JET_GEAR } from '../src/villaExecutiveJetModelDatums.js';
import { VILLA_FLIGHT_GEAR } from '../src/villaFlight.js';
import {
  VILLA_AIRFIELD as field, VILLA_AIRFIELD_PAVEMENT_Y, VILLA_APRON_CAR_PARK, VILLA_APRON_SERVICE_ROAD,
  VILLA_APRON_SERVICE_ROAD_EAST, VILLA_APRON_SERVICE_Y, VILLA_APRON_FOOT_PANELS, VILLA_AIRPORT_DROPOFF, VILLA_PRIVATE_AIRCRAFT,
  VILLA_APRON_CAR_PARK_NORTH, VILLA_APRON_CAR_PARK_MID, VILLA_APRON_NORTH_LINK, VILLA_APRON_NORTH_ALLEY,
  VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_BRANCHES, VILLA_PRIVATE_FOOT_PANELS,
  VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_G650, VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_WILLOW,
  VILLA_PRIVATE_WALK_PANELS, villaPrivateApronContains, villaPrivateApronFootprintFits,
  villaPrivateFootContains, villaPrivateWalkContains,
} from '../src/villaAirfieldLayout.js';
import { addVillaValleyAirfield } from '../src/villaValleyAirfield.js';
import { villaFlightGroundHeight } from '../src/villaDownlandRelief.js';
import { villaTerrainHeight } from '../src/villaEstateLayout.js';
import { moveVillaPlayer, PLAYER_RADIUS, villaRoomAt, villaSupportAt } from '../src/villaWorld.js';
import { villaDrivingPoseBlocked } from '../src/villaDriving.js';
import { villaPickupPoseBlocked } from '../src/villaPickup.js';
import { villaSuvPoseBlocked } from '../src/villaSuv.js';
import { villaScooterPoseBlocked } from '../src/villaScooter.js';

const scene = new THREE.Scene();
const air = addVillaValleyAirfield(scene);
scene.updateMatrixWorld(true);
const ground = air.getObjectByName('airfield / apron-runway-and-terminal/surface') as THREE.Mesh;
const down = (x: number, z: number) =>
  new THREE.Raycaster(new THREE.Vector3(x, 25, z), new THREE.Vector3(0, -1, 0), 0, 40).intersectObject(ground, true)[0];

/** The four road chassis, each with its own published pose blocker. */
const ROAD_VEHICLES = [villaDrivingPoseBlocked, villaPickupPoseBlocked, villaSuvPoseBlocked, villaScooterPoseBlocked] as const;

/** The RETIRED executive footpath. It left the drop-off kerb at its east edge,
 * ran east to x 1027.75 and then north to south along that line all the way to
 * the old standalone executive apron. Its survey is kept here so the private
 * walk can never be drawn over it: the private promenade stands east of that
 * spine, and the one private panel that crosses the line is the kerb link,
 * which runs north of the old kerb leg. */
const RETIRED_FOOTPATH = {
  kerb: { minX: VILLA_AIRPORT_DROPOFF.x + VILLA_AIRPORT_DROPOFF.radius - .4, maxX: 1027.75, minZ: 73.8, maxZ: 76.2 },
  spine: { minX: 1026.55, maxX: 1028.95, minZ: 75, maxZ: 581.95 },
} as const;
const overlaps = (a: { minX: number; maxX: number; minZ: number; maxZ: number }, b: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
  a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

/** The authoritative walk metric: the shortest legal foot path over the private
 * apron's walkable surface, on a 5 cm grid with eight neighbours. It is a
 * conservative upper bound on the real walking distance. */
const WALK_STEP = 0.05, WALK_MIN_X = 1015, WALK_MAX_X = 1070, WALK_MIN_Z = 40, WALK_MAX_Z = 160;
const WALK_COLS = Math.round((WALK_MAX_X - WALK_MIN_X) / WALK_STEP) + 1;
const WALK_ROWS = Math.round((WALK_MAX_Z - WALK_MIN_Z) / WALK_STEP) + 1;
let WALK_GRID: Uint8Array | null = null;
function footGrid(): Uint8Array {
  if (WALK_GRID) return WALK_GRID;
  const grid = new Uint8Array(WALK_COLS * WALK_ROWS);
  for (let r = 0; r < WALK_ROWS; r++) for (let c = 0; c < WALK_COLS; c++) {
    const x = WALK_MIN_X + c * WALK_STEP, z = WALK_MIN_Z + r * WALK_STEP;
    if (VILLA_PRIVATE_FOOT_PANELS.some(p => x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ)) grid[r * WALK_COLS + c] = 1;
  }
  WALK_GRID = grid;
  return grid;
}
function shortestFootWalk(from: { x: number; z: number }, to: { x: number; z: number }): number {
  const grid = footGrid();
  const cell = (x: number, z: number) => Math.round((z - WALK_MIN_Z) / WALK_STEP) * WALK_COLS + Math.round((x - WALK_MIN_X) / WALK_STEP);
  const start = cell(from.x, from.z), goal = cell(to.x, to.z);
  const dist = new Float64Array(WALK_COLS * WALK_ROWS).fill(Infinity), done = new Uint8Array(WALK_COLS * WALK_ROWS);
  const hi: number[] = [], hv: number[] = [];
  const swap = (a: number, b: number) => { const ti = hi[a]; hi[a] = hi[b]; hi[b] = ti; const tv = hv[a]; hv[a] = hv[b]; hv[b] = tv; };
  const push = (i: number, d: number) => { hi.push(i); hv.push(d); let k = hv.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (hv[p] <= hv[k]) break; swap(p, k); k = p; } };
  dist[start] = 0; push(start, 0);
  while (hv.length) {
    const i = hi[0]!, d = hv[0]!;
    const li = hi.pop()!, ld = hv.pop()!;
    if (hv.length) { hi[0] = li; hv[0] = ld; let k = 0;
      for (;;) { const l = 2 * k + 1, r = l + 1; let m = k;
        if (l < hv.length && hv[l]! < hv[m]!) m = l;
        if (r < hv.length && hv[r]! < hv[m]!) m = r;
        if (m === k) break; swap(m, k); k = m; } }
    if (done[i]) continue;
    done[i] = 1;
    if (i === goal) return d;
    const c = i % WALK_COLS, r = (i - c) / WALK_COLS;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= WALK_ROWS || nc < 0 || nc >= WALK_COLS) continue;
      const j = nr * WALK_COLS + nc;
      if (!grid[j] || done[j]) continue;
      const nd = d + (dr && dc ? WALK_STEP * Math.SQRT2 : WALK_STEP);
      if (nd < dist[j]) { dist[j] = nd; push(j, nd); }
    }
  }
  return Infinity;
}

describe('the private apron: transcribed airframes, real service pavement and a car park', () => {
  it('transcribes the grand tourer wing table row for row from the flying surfaces', () => {
    const wing = VILLA_PRIVATE_AIRCRAFT.g650.wing;
    expect(wing.length).toBe(GRAND_JET_WING.length);
    for (let i = 0; i < GRAND_JET_WING.length; i++) {
      const [span, y, leading, trailing, thickness] = GRAND_JET_WING[i]!;
      const row = wing[i]!;
      expect(row.span, `row ${i} semi-span`).toBe(span);
      expect(row.y, `row ${i} waterline`).toBe(y);
      expect(row.leading, `row ${i} leading edge`).toBe(leading);
      expect(row.trailing, `row ${i} trailing edge`).toBe(trailing);
      expect(row.thickness, `row ${i} camber scale`).toBe(thickness);
    }
  });

  it('transcribes every nose-wheel offset from the real gear tables', () => {
    expect(VILLA_PRIVATE_AIRCRAFT.willow.noseWheelZ).toBe(VILLA_FLIGHT_GEAR[0].z);
    expect(VILLA_PRIVATE_AIRCRAFT.skylark.noseWheelZ).toBe(VILLA_EXECUTIVE_JET_GEAR[0].z);
    expect(VILLA_PRIVATE_AIRCRAFT.g650.noseWheelZ).toBe(VILLA_GRAND_JET_GEAR[0].z);
    // The nose wheel always leads the wheel-contact reference point.
    for (const aircraft of Object.values(VILLA_PRIVATE_AIRCRAFT)) expect(aircraft.noseWheelZ).toBeLessThan(0);
  });

  it('reports the drawn apron service surface, so no wheel floats above the turf bench', () => {
    expect(VILLA_APRON_SERVICE_Y).toBe(VILLA_AIRFIELD_PAVEMENT_Y + 0.004);
    // The bench the road is drawn over is 8.9 cm lower: that gap used to be
    // the whole error between the drawn sheet and the reported ground.
    expect(VILLA_APRON_SERVICE_Y - field.benchY).toBeCloseTo(0.089, 3);
    for (const x of [1013, 1017, 1020, 1026, 1030, 1040]) {
      for (const z of [72, 90, 120, 137.5, 139, 143, 147, 155]) {
        if (!villaPrivateApronContains(x, z)) continue;
        expect(villaFlightGroundHeight(x, z), `flight ground ${x},${z}`).toBe(VILLA_APRON_SERVICE_Y);
        expect(villaTerrainHeight(x, z), `terrain ${x},${z}`).toBe(VILLA_APRON_SERVICE_Y);
      }
    }
    // The drawn sheet is the surface the survey reports: a wheel rests on it.
    for (const [x, z] of [[1015, 100], [1020, 141], [1030, 141], [1033, 148],
      [1022, 66], [1027, 58], [1027, 49], [1020, 86], [1027, 84]]) {
      const hit = down(x, z);
      expect(hit, `drawn sheet at ${x},${z}`).toBeDefined();
      expect(hit!.point.y, `drawn sheet height at ${x},${z}`).toBeCloseTo(VILLA_APRON_SERVICE_Y, 3);
    }
    // Just off the drawn sheet the turf bench is still reported as the bench.
    expect(villaFlightGroundHeight(981.4, 100)).toBe(field.benchY);
  });

  it('lets the three road vehicles reach the apron service road and park in a marked bay', () => {
    // The service road leaves the drop-off, runs south and turns east into the
    // car park. Every metre of that route is legal pavement for every chassis.
    const runs: readonly { x0: number; z0: number; x1: number; z1: number }[] = [
      { x0: 1015, z0: 80, x1: 1015, z1: 136 },
      { x0: 1016, z0: 141, x1: 1038, z1: 141 },
      { x0: 1033, z0: 143, x1: 1033, z1: 149 },
    ];
    for (const run of runs) {
      const yaw = Math.atan2(run.x1 - run.x0, run.z1 - run.z0);
      const length = Math.hypot(run.x1 - run.x0, run.z1 - run.z0);
      for (let d = 0; d <= length; d += 0.4) {
        const x = run.x0 + (run.x1 - run.x0) * d / length, z = run.z0 + (run.z1 - run.z0) * d / length;
        for (const blocked of ROAD_VEHICLES) expect(blocked({ x, z, yaw }, []), `${x},${z}`).toBe(false);
        expect(villaPrivateApronContains(x, z), `${x},${z}`).toBe(true);
      }
    }
    // Every marked bay takes every chassis, with the whole footprint on paint.
    for (const bay of VILLA_APRON_CAR_PARK.bays) {
      const x = (bay.minX + bay.maxX) / 2, z = (bay.minZ + bay.maxZ) / 2;
      for (const blocked of ROAD_VEHICLES) expect(blocked({ x, z, yaw: 0 }, []), `bay ${x},${z}`).toBe(false);
      expect(villaPrivateApronFootprintFits([
        { x: bay.minX, z: bay.minZ }, { x: bay.maxX, z: bay.minZ },
        { x: bay.maxX, z: bay.maxZ }, { x: bay.minX, z: bay.maxZ },
      ])).toBe(true);
      expect(villaTerrainHeight(x, z)).toBe(VILLA_APRON_SERVICE_Y);
    }
    // The grass beyond the road, and the public apron itself, are still refused.
    expect(villaDrivingPoseBlocked({ x: VILLA_APRON_CAR_PARK.maxX + 2, z: 148, yaw: 0 }, [])).toBe(true);
    expect(villaDrivingPoseBlocked({ x: 990, z: 20, yaw: 0 }, [])).toBe(true);
  });

  it('gives the car park a walkable surface that joins the promenade', () => {
    // The one metre gap between the promenade's south end and the car park is closed.
    expect(VILLA_PRIVATE_PROMENADE.maxZ).toBe(VILLA_APRON_CAR_PARK.minZ);
    expect(VILLA_PRIVATE_FOOT_PANELS.length).toBe(VILLA_PRIVATE_WALK_PANELS.length + 1 + VILLA_APRON_FOOT_PANELS.length);
    expect(villaPrivateFootContains(1033, VILLA_APRON_CAR_PARK.minZ, PLAYER_RADIUS)).toBe(true);
    const bay = VILLA_APRON_CAR_PARK.bays[0]!;
    const x = (bay.minX + bay.maxX) / 2, z = (bay.minZ + bay.maxZ) / 2;
    expect(villaPrivateFootContains(x, z, PLAYER_RADIUS)).toBe(true);
    expect(villaSupportAt(x, z, VILLA_APRON_SERVICE_Y)).toBe(VILLA_APRON_SERVICE_Y);
    expect(villaRoomAt({ x, y: VILLA_APRON_SERVICE_Y, z }).id).toBe('private-stand');
    // A standing circle walks from the promenade down to a parked car.
    let p = { x: 1033, y: field.pavementY, z: 130 };
    for (let i = 0; i <= 80; i++) {
      const target = { x: 1033 + (x - 1033) * i / 80, z: 130 + (z - 130) * i / 80 };
      const next = moveVillaPlayer(p, target.x - p.x, target.z - p.z, []);
      expect(Math.hypot(target.x - next.x, target.z - next.z)).toBeLessThan(1e-7);
      p = next;
    }
    expect(villaRoomAt(p).id).toBe('private-stand');
    expect(villaSupportAt(p.x, p.z, p.y)).toBe(p.y);
  });

  it('opens a second and third car park west of the promenade and cuts the walk to every door', () => {
    // Every new bay stands WEST of the promenade, so no car ever has to cross
    // the walking strip to reach one.
    for (const park of [VILLA_APRON_CAR_PARK_NORTH, VILLA_APRON_CAR_PARK_MID])
      for (const bay of park.bays) expect(bay.maxX).toBeLessThanOrEqual(VILLA_PRIVATE_PROMENADE.minX);
    // Every new bay takes every chassis, with the whole footprint on paint.
    for (const park of [VILLA_APRON_CAR_PARK_NORTH, VILLA_APRON_CAR_PARK_MID])
      for (const bay of park.bays) {
        const x = (bay.minX + bay.maxX) / 2, z = (bay.minZ + bay.maxZ) / 2;
        for (const blocked of ROAD_VEHICLES) expect(blocked({ x, z, yaw: 0 }, []), `bay ${x},${z}`).toBe(false);
        expect(villaPrivateApronFootprintFits([
          { x: bay.minX, z: bay.minZ }, { x: bay.maxX, z: bay.minZ },
          { x: bay.maxX, z: bay.maxZ }, { x: bay.minX, z: bay.maxZ },
        ])).toBe(true);
        expect(villaTerrainHeight(x, z)).toBe(VILLA_APRON_SERVICE_Y);
        // A person can stand in the bay, and the bay is part of the stand.
        expect(villaPrivateFootContains(x, z, PLAYER_RADIUS)).toBe(true);
        expect(villaSupportAt(x, z, VILLA_APRON_SERVICE_Y)).toBe(VILLA_APRON_SERVICE_Y);
        expect(villaRoomAt({ x, y: VILLA_APRON_SERVICE_Y, z }).id).toBe('private-stand');
      }
    // The car reaches both new parks from the service road, and every metre
    // of that route is legal pavement that is NOT the promenade.
    const runs: readonly { x0: number; z0: number; x1: number; z1: number }[] = [
      { x0: 1015, z0: 100, x1: 1015, z1: 66.6 },
      { x0: 1015, z0: 66.6, x1: 1026, z1: 66.6 },
      { x0: 1026.5, z0: 63, x1: 1026.5, z1: 49 },
      { x0: 1015, z0: 85, x1: 1020, z1: 85 },
    ];
    for (const run of runs) {
      const yaw = Math.atan2(run.x1 - run.x0, run.z1 - run.z0);
      const length = Math.hypot(run.x1 - run.x0, run.z1 - run.z0);
      for (let d = 0; d <= length; d += 0.4) {
        const x = run.x0 + (run.x1 - run.x0) * d / length, z = run.z0 + (run.z1 - run.z0) * d / length;
        for (const blocked of ROAD_VEHICLES) expect(blocked({ x, z, yaw }, []), `${x},${z}`).toBe(false);
        expect(villaPrivateApronContains(x, z), `${x},${z}`).toBe(true);
        expect(villaPrivateWalkContains(x, z), `${x},${z} is on the promenade`).toBe(false);
      }
    }
    // The north pocket and the middle pocket hang off the service road and
    // the alley, so nothing floats free of the road.
    expect(VILLA_APRON_NORTH_LINK.minX).toBe(VILLA_APRON_SERVICE_ROAD.maxX);
    expect(VILLA_APRON_NORTH_LINK.minZ).toBeGreaterThanOrEqual(VILLA_APRON_SERVICE_ROAD.minZ);
    expect(VILLA_APRON_NORTH_LINK.maxZ).toBeLessThanOrEqual(VILLA_APRON_SERVICE_ROAD.maxZ);
    expect(VILLA_APRON_NORTH_ALLEY.maxX).toBe(VILLA_PRIVATE_PROMENADE.minX);
    expect(VILLA_APRON_CAR_PARK_MID.minX).toBe(VILLA_APRON_SERVICE_ROAD.maxX);
    expect(VILLA_APRON_CAR_PARK_NORTH.maxZ).toBe(VILLA_APRON_NORTH_ALLEY.minZ);
    // The walk from the nearest bay to each door is the authoritative metric:
    // a 5 cm eight-neighbour shortest path over the legal foot surface.
    const walk = (from: { x: number; z: number }, to: { x: number; z: number }) => shortestFootWalk(from, to);
    const bays = [...VILLA_APRON_CAR_PARK.bays, ...VILLA_APRON_CAR_PARK_NORTH.bays, ...VILLA_APRON_CAR_PARK_MID.bays];
    const nearestBay = (to: { x: number; z: number }) => {
      let best = { x: 0, z: 0 }, bestD = Infinity;
      for (const bay of bays) for (const p of [{ x: bay.minX, z: bay.minZ }, { x: bay.maxX, z: bay.minZ },
        { x: bay.minX, z: bay.maxZ }, { x: bay.maxX, z: bay.maxZ }]) {
        const d = Math.hypot(p.x - to.x, p.z - to.z);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    };
    const doors = { willow: VILLA_PRIVATE_WILLOW.boarding, skylark: VILLA_PRIVATE_SKYLARK.boarding, g650: VILLA_PRIVATE_G650.boarding };
    const walks = Object.fromEntries(Object.entries(doors).map(([k, door]) => [k, walk(nearestBay(door), door)])) as Record<string, number>;
    // The tourer keeps its 25.94 m; the two jets lose most of their walk.
    expect(walks.willow!).toBeLessThan(26);
    expect(walks.skylark!).toBeLessThan(45);
    expect(walks.g650!).toBeLessThan(55);
  });

  it('never draws the private walk over the retired executive footpath', () => {
    for (const panel of VILLA_PRIVATE_WALK_PANELS) {
      const where = `${panel.minX}..${panel.maxX} / ${panel.minZ}..${panel.maxZ}`;
      expect(overlaps(panel, RETIRED_FOOTPATH.kerb), `retired kerb leg under ${where}`).toBe(false);
      expect(overlaps(panel, RETIRED_FOOTPATH.spine), `retired spine under ${where}`).toBe(false);
    }
    // The one private panel that does cross the retired spine is the kerb link,
    // and it stops short of the retired kerb leg.
    expect(VILLA_PRIVATE_BRANCHES.kerb.minX).toBeLessThan(RETIRED_FOOTPATH.spine.maxX);
    expect(VILLA_PRIVATE_BRANCHES.kerb.maxZ).toBeLessThanOrEqual(RETIRED_FOOTPATH.kerb.minZ);
    // The whole promenade stands east of that spine.
    expect(VILLA_PRIVATE_PROMENADE.minX).toBeGreaterThan(RETIRED_FOOTPATH.spine.maxX);
  });

  it('walks the executive jet from the drop-off to its own door and back', () => {
    const route = VILLA_PRIVATE_BOARDING_ROUTES.skylark;
    const door = VILLA_PRIVATE_SKYLARK.boarding;
    expect(villaPrivateWalkContains(door.x, door.z, PLAYER_RADIUS)).toBe(true);
    // A standing circle walks the published route from the drop-off kerb to
    // the jet's own door, and every metre of it is legal pedestrian pavement.
    let p = { x: route[0]!.x, y: field.pavementY, z: route[0]!.z };
    for (const goal of route) {
      const start = { ...p };
      const n = Math.max(1, Math.ceil(Math.hypot(goal.x - start.x, goal.z - start.z) / .4));
      for (let i = 1; i <= n; i++) {
        const x = start.x + (goal.x - start.x) * i / n, z = start.z + (goal.z - start.z) * i / n;
        const next = moveVillaPlayer(p, x - p.x, z - p.z, []);
        expect(Math.hypot(x - next.x, z - next.z)).toBeLessThan(1e-7);
        p = next;
        expect(villaPrivateWalkContains(p.x, p.z, PLAYER_RADIUS), `${p.x},${p.z}`).toBe(true);
      }
    }
    expect(p.x).toBeCloseTo(door.x, 3);
    expect(p.z).toBeCloseTo(door.z, 3);
    expect(villaRoomAt(p).id).toBe('private-stand');
    // And back again: the route is a there-and-back footpath, not a one-way cut.
    for (const goal of [...route].reverse()) {
      const start = { ...p };
      const n = Math.max(1, Math.ceil(Math.hypot(goal.x - start.x, goal.z - start.z) / .4));
      for (let i = 1; i <= n; i++) {
        const x = start.x + (goal.x - start.x) * i / n, z = start.z + (goal.z - start.z) * i / n;
        const next = moveVillaPlayer(p, x - p.x, z - p.z, []);
        expect(Math.hypot(x - next.x, z - next.z)).toBeLessThan(1e-7);
        p = next;
        expect(villaPrivateWalkContains(p.x, p.z, PLAYER_RADIUS), `${p.x},${p.z}`).toBe(true);
      }
    }
    expect(p.x).toBeCloseTo(route[0]!.x, 3);
    expect(p.z).toBeCloseTo(route[0]!.z, 3);
  });
});
