import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { VILLA_CAR } from '../src/villaActivities';
import { canStrokeCompanion } from '../src/villaCompanions';
import { registerVillaVehicleColliders, villaCarAnchors } from '../src/villaDriving';
import { createVillaGarden } from '../src/villaGarden';
import { furnishVilla } from '../src/villaFurnishings';
import { type VillaLifeMoment } from '../src/villaHouseClock';
import { createVillaPathColliders } from '../src/villaPathLights';
import { VILLA_PET_FEEDER_COLLIDERS } from '../src/villaPetFeederLayout';
import { VillaPetFeeders } from '../src/villaPetFeeders';
import { createVillaPetModel } from '../src/villaPetModel';
import { VILLA_PET_REST_BOXES } from '../src/villaPetRoutine';
import {
  advanceVillaPets, callVillaCompanions, createVillaPets, feedVillaPet, nearestVillaPet, strokeVillaPet, VILLA_PET_RADIUS,
  type VillaCompanionOptions, type VillaPetFeedingPort, type VillaPetsState,
} from '../src/villaPets';
import { createVillaScooter, villaScooterAnchors } from '../src/villaScooter';
import { createVillaScooterModel } from '../src/villaScooterModel';
import { villaRelaxSeat } from '../src/villaSeating';
import { createVillaVehicle } from '../src/villaVehicle';
import { VILLA_ENTRANCE, VILLA_RAILS, VILLA_SPAWN, VILLA_WALL_COLLIDERS, type VillaCollider, type VillaPosition } from '../src/villaWorld';

const scene = new THREE.Scene();
const day = { minute: 1079, dayKey: 20712, mode: 'custom', discontinuity: 0 } satisfies VillaLifeMoment;
const night = { ...day, minute: 155, discontinuity: 1 };
const point = (x: number, z: number): VillaPosition => ({ x, y: 0, z });
const sofa = villaRelaxSeat('sofa-living')!, hearth = point(-10, 2.2);
const motorcycle = villaScooterAnchors(createVillaScooter()).exits[0];
let rig: ReturnType<typeof createVillaPetModel>, world: VillaCollider[];

beforeAll(() => {
  // Survey the same entrance, garden, live vehicle bounds and furnished living room used at runtime.
  const paint = new Proxy({}, { get: (_, key) => key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => undefined, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
  try {
    rig = createVillaPetModel(scene, { withRestPlaces: true });
    const furniture = furnishVilla(scene);
    world = [...VILLA_WALL_COLLIDERS, ...VILLA_RAILS, ...furniture.colliders, furniture.vacuumObstacle,
      ...createVillaGarden(scene).colliders, ...createVillaPathColliders(), ...VILLA_PET_FEEDER_COLLIDERS,
      ...rig.restColliders, ...createVillaVehicle(scene).colliders, ...createVillaScooterModel(scene).colliders];
  } finally { vi.unstubAllGlobals(); }
}, 20_000);
afterAll(() => {
  const materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  scene.traverse(o => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    }
  });
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value);
    m.dispose();
  }
  textures.forEach(t => t.dispose());
  scene.clear();
});

type Conditions = Partial<VillaCompanionOptions> & {
  obstacles?: VillaCollider[]; clock?: VillaLifeMoment; raining?: boolean; feeder?: VillaPetFeedingPort;
};
const pair = (s: VillaPetsState) => s.pets.slice(0, 2);
const spacing = (a: VillaPosition, b: VillaPosition) => Math.hypot(a.x - b.x, a.z - b.z);
function tick(s: VillaPetsState, visitor?: VillaPosition, settings: Conditions = {}) {
  const { obstacles = world, clock = day, raining = false, feeder, ...overrides } = settings;
  const prior = pair(s).map(p => point(p.x, p.z));
  advanceVillaPets(s, .1, obstacles, visitor, { raining }, clock, feeder, { yaw: 0, driving: false, fireplace: false, ...overrides });
  for (const [i, p] of pair(s).entries()) {
    const before = prior[i];
    if (spacing(before, p) > (i ? .246 : .368) + 1e-8) throw Error(p.id + ' jumped');
    if (s.pets.some(q => q !== p && spacing(q, p) < .85 - 1e-8)) throw Error(p.id + ' overlapped another animal');
    if ((before.z - 9) * (p.z - 9) < 0 && Math.abs(p.x) >= 1.05) throw Error(p.id + ' crossed a wall');
    const own = p.restSpot && p.restProgress > 0 ? VILLA_PET_REST_BOXES[p.restSpot] : undefined;
    const r = VILLA_PET_RADIUS;
    const hit = obstacles.find(c => c !== own && c.maxY > .025 + p.y && c.minY < p.y + .61
      && p.x + r >= c.minX && p.x - r <= c.maxX && p.z + r >= c.minZ && p.z - r <= c.maxZ);
    if (hit) throw Error(p.id + ' hit ' + JSON.stringify(hit));
  }
}
function advance(s: VillaPetsState, seconds: number, owner?: VillaPosition, settings: Conditions = {}) {
  for (let i = 0; i < seconds * 10; ++i) tick(s, owner, settings);
}
const phase = (s: VillaPetsState) => pair(s).map(p => p.companion?.phase);
const mesh = (name: string) => scene.getObjectByName(name) as THREE.Mesh;

describe('Villa homecoming', () => {
  it.each([['garage', VILLA_CAR.exit], ['820RR', motorcycle]] as const)('waits off the drive after a successful %s dismount', (_, exit) => {
    const s = createVillaPets(day);
    advance(s, 3, exit, { driving: true });
    expect(callVillaCompanions(s, VILLA_ENTRANCE)).toEqual([]);
    expect(phase(s)).toEqual(['free', 'free']);
    const [dog, cat] = pair(s), initial = pair(s).map(p => point(p.x, p.z));
    expect(callVillaCompanions(s, exit, 'arrival')).toEqual(['dog', 'cat', 'dog-teddy']);
    // During the camera blend the interaction visitor is deliberately absent.
    advance(s, .5);
    expect(s.visitor).toBeNull();
    expect(strokeVillaPet(s, 'dog')).toBe(false);
    advance(s, .8, exit);
    expect(spacing(dog, initial[0])).toBeGreaterThan(.5);
    expect(spacing(cat, initial[1])).toBe(0);
    const arrival = [0, 0], top = [0, 0];
    for (let i = 0; i < 180; ++i) {
      tick(s, exit);
      pair(s).forEach((p, j) => {
        top[j] = Math.max(top[j], p.speed);
        if (!arrival[j] && spacing(p, VILLA_ENTRANCE) < 1.75) arrival[j] = s.time;
        expect(p.x).toBeLessThan(2.5);
      });
    }
    expect(top[0]).toBeGreaterThan(3);
    expect(top[1]).toBeLessThan(top[0]);
    expect(arrival[0]).toBeGreaterThan(0);
    expect(arrival[1]).toBeGreaterThan(arrival[0]);
    expect(dog.x).toBeLessThan(-.9);
    expect(cat.x).toBeGreaterThan(.9);
    for (const p of pair(s)) {
      expect(spacing(p, VILLA_ENTRANCE)).toBeLessThan(1.75);
      expect(p.speed).toBe(0);
      expect(Math.cos(p.yaw - Math.atan2(exit.x - p.x, exit.z - p.z))).toBeGreaterThan(.99);
    }
    tick(s, exit, { driving: true });
    expect(phase(s)).toEqual(['returning', 'returning']);
    advance(s, 13, point(0, 50), { driving: true });
    expect(phase(s)).toEqual(['free', 'free']);
  });

  it('keeps the first feeding opportunity and escorts a returning walker through the doorway', () => {
    const s = createVillaPets(day);
    advance(s, .6, VILLA_SPAWN);
    expect(nearestVillaPet(s, VILLA_SPAWN)?.id).toBe('dog');
    expect(phase(s)).toEqual(['free', 'free']);
    for (let i = 1; i <= 50; i++) tick(s, point(-17 + i * .3, 19.5 - i * .12));
    expect(phase(s)).toEqual(['greeting', 'greeting']);
    advance(s, 15, VILLA_ENTRANCE);
    expect(phase(s)).toEqual(['following', 'following']);
    for (let i = 1; i <= 30; i++) tick(s, point(0, 11.5 - i * .18));
    for (let i = 1; i <= 30; i++) tick(s, point(-i * .15, 6.1));
    const here = point(-4.5, 6.1);
    advance(s, 5, here);
    for (const p of pair(s)) {
      expect(spacing(here, p)).toBeLessThan(1.75);
      expect(spacing(here, p)).toBeGreaterThan(.64);
      expect(p.shelterSite).toBe('living');
    }
    const positions = pair(s).map(p => point(p.x, p.z));
    advance(s, 2, here, { yaw: Math.PI });
    pair(s).forEach((p, i) => expect(spacing(p, positions[i])).toBe(0));
  });

  it('answers a call around obstacles, waits for a closed door, and ignores upstairs and remote requests', () => {
    const s = createVillaPets(day), owner = point(-3.7, 5.9);
    expect(callVillaCompanions(s, { ...owner, y: 3.6 })).toEqual([]);
    expect(callVillaCompanions(s, point(8, 170), 'arrival')).toEqual([]);
    expect(callVillaCompanions(s, point(NaN, 11))).toEqual([]);
    expect(callVillaCompanions(s, owner)).toEqual(['dog', 'cat', 'dog-teddy']);
    const closed = [...world, { minX: -1.45, maxX: 1.45, minZ: 8.999, maxZ: 9.001, minY: 0, maxY: 3 }];
    advance(s, 10, owner, { obstacles: closed });
    expect(pair(s).every(p => p.z > 9.4)).toBe(true);
    advance(s, 24, owner);
    expect(pair(s).every(p => spacing(p, owner) < 1.75)).toBe(true);
    expect(phase(s)).toEqual(['following', 'following']);
    expect(s.pets.filter(p => p.companion).map(p=>p.id)).toEqual(['dog','cat','dog-teddy']);
    expect(spacing(s.pets[6],owner)).toBeLessThan(1.85);
  });

  it.each([false, true])('settles visibly on the rug with the fireplace %s and gets up for real sleep', fireplace => {
    const s = createVillaPets(day);
    advance(s, 25, undefined, { sofa: sofa.seat, fireplace });
    expect(phase(s)).toEqual(['resting', 'resting']);
    expect(callVillaCompanions(s, sofa.seat)).toEqual(['dog', 'cat', 'dog-teddy']);
    expect(phase(s)).toEqual(['resting', 'resting']);
    rig.update(s.time, s);
    scene.updateMatrixWorld(true);
    for (const p of pair(s)) {
      expect(p.companion!.curl).toBe(1);
      expect(p.routine).toBe('active');
      expect(p.restSpot).toBeNull();
      expect(spacing(p, fireplace ? hearth : sofa.seat)).toBeLessThan(1.8);
      expect(sofa.exits.every(exit => spacing(exit, p) > .74)).toBe(true);
      const body = new THREE.Box3().setFromObject(mesh('villa-pet-' + p.id), true);
      expect(body.min.y).toBeGreaterThan(.019);
      expect(body.min.y).toBeLessThan(.041);
      expect(body.max.y).toBeLessThan(.39);
    }
    // The little one deliberately goes last through the single-file aisle.
    advance(s, 8, undefined, { sofa: sofa.seat, fireplace });
    const teddy=s.pets.find(p=>p.id==='dog-teddy')!;
    expect(teddy.companion!.phase).toBe('resting');
    expect(sofa.exits.every(exit=>spacing(exit,teddy)>.74)).toBe(true);
    expect(spacing(teddy,fireplace?hearth:sofa.seat)).toBeLessThan(fireplace?1.2:3.6);
    advance(s, .3, undefined, { sofa: sofa.seat, fireplace, clock: night });
    expect(s.pets[0].companion!.curl).toBeGreaterThan(0);
    expect(s.pets[0].companion!.curl).toBeLessThan(1);
    advance(s, 65, undefined, { sofa: sofa.seat, fireplace, clock: night });
    expect(pair(s).map(p => p.routine)).toEqual(['asleep', 'asleep']);
    expect(teddy.routine).toBe('asleep');
    expect(callVillaCompanions(s, VILLA_ENTRANCE)).toEqual([]);
    expect(phase(s)).toEqual(['free', 'free']);
  });

  it('lets the pair join a quiet visitor by the hearth and keeps them under cover in rain', () => {
    const s = createVillaPets(day);
    advance(s, 25, hearth, { fireplace: true });
    expect(phase(s)).toEqual(['resting', 'resting']);
    for (const p of pair(s)) expect(spacing(p, hearth)).toBeLessThan(1.86);
    advance(s, 2, hearth, { fireplace: true, raining: true });
    expect(callVillaCompanions(s, motorcycle, 'arrival')).toEqual([]);
    advance(s, 58, motorcycle, { raining: true });
    expect(pair(s).every(p => p.shelterSite === 'living' && p.shelterPhase === 'resting')).toBe(true);
    expect(phase(s)).toEqual(['free', 'free']);
  });

  it('leaves a vehicle door unobstructed and shares the one-way gap when switching between hearth and sofa', () => {
    const car = villaCarAnchors({ x: 1.7, z: 13.9, yaw: 0 }), s = createVillaPets(day);
    registerVillaVehicleColliders([car.body]);
    const obstacles = [...world, car.body];
    callVillaCompanions(s, car.exit, 'arrival');
    advance(s, 20, car.exit, { obstacles });
    for (const pet of pair(s)) {
      expect(Math.hypot(pet.x, pet.z - 11.5)).toBeLessThan(4.2);
      expect(car.exits.every(exit => spacing(pet, exit) > 1.2)).toBe(true);
    }
    for (const fireplace of [true, false, true]) {
      advance(s, 24, undefined, { obstacles, sofa: sofa.seat, fireplace });
      expect(phase(s)).toEqual(['resting', 'resting']);
      for (const pet of pair(s)) expect(spacing(pet, fireplace ? hearth : sofa.seat)).toBeLessThan(1.85);
    }
  });

  it('honours the real bowl transaction when a meal interrupts a greeting', () => {
    const s = createVillaPets(day), feeder = new VillaPetFeeders(null);
    feeder.advance(day);
    callVillaCompanions(s, VILLA_ENTRANCE);
    advance(s, 4, VILLA_ENTRANCE, { feeder });
    const dinner = { ...day, minute: 1080 };
    feeder.advance(dinner);
    expect(feeder.offer('dog')).not.toBeNull();
    advance(s, 2, VILLA_ENTRANCE, { feeder, clock: dinner });
    expect(s.pets[0].routine).toBe('to-bowl');
    expect(s.pets[0].companion!.phase).toBe('free');
    expect(feeder.offer('dog')).not.toBeNull();
    advance(s, 70, VILLA_ENTRANCE, { feeder, clock: dinner });
    expect(s.pets[0].bowlFeedCount).toBe(1);
    expect(feeder.offer('dog')).toBeNull();
    expect(s.feedSequence).toBe(0);
  });

  it.each(['dog', 'cat'] as const)('animates the %s greeting, stride and stroke without a food event', id => {
    const s = createVillaPets(day), pet = s.pets.find(p => p.id === id)!;
    const owner = point(pet.x + .95, pet.z);
    tick(s, owner);
    const wall = { minX: pet.x + .46, maxX: pet.x + .461, minZ: pet.z - 1, maxZ: pet.z + 1, minY: 0, maxY: 2 };
    tick(s, owner, { obstacles: [...world, wall] });
    expect(strokeVillaPet(s, id)).toBe(false);
    tick(s, owner);
    expect(canStrokeCompanion(pet, s, owner)).toBe(true);
    expect(strokeVillaPet(s, id)).toBe(true);
    advance(s, .65, owner);
    const remaining = pet.companion!.stroke;
    expect(canStrokeCompanion(pet, s, owner)).toBe(false);
    expect(strokeVillaPet(s, id)).toBe(false);
    expect(pet.companion!.stroke).toBe(remaining);
    rig.update(s.time, s);
    const head = mesh(id + '/head'), eyes = mesh(id + '/head/surface').morphTargetInfluences!;
    expect(head.rotation.x).toBeLessThan(-.3);
    expect(eyes[0]).toBeGreaterThan(id === 'cat' ? .9 : .5);
    expect(mesh(id + '/food-plate').visible).toBe(false);
    expect(pet.cooldown + pet.feedCount + s.feedSequence).toBe(0);
    advance(s, 2.2, owner);
    expect(pet.companion!.stroke).toBe(0);
    expect(feedVillaPet(s, id)).toBe(true);
    expect(canStrokeCompanion(pet, s, owner)).toBe(false);
    expect(strokeVillaPet(s, id)).toBe(false);

    const runner = createVillaPets(day), animal = runner.pets.find(p => p.id === id)!;
    const limb = mesh(id + '/legs-0/surface'), position = limb.geometry.getAttribute('position');
    let paw = -1;
    for (let i = 0; i < position.count; ++i) if (position.getX(i) > 0 && position.getY(i) < .012) { paw = i; break; }
    expect(paw).toBeGreaterThanOrEqual(0);
    const reach: number[] = [];
    for (let i = 0; i < 16; ++i) {
      animal.gait = i * Math.PI / 8;
      animal.speed = id === 'dog' ? 3.68 : 2.46;
      rig.update(i / 30, runner);
      const bounds = new THREE.Box3().setFromObject(mesh('villa-pet-' + id), true);
      expect(bounds.min.y).toBeGreaterThan(-.002);
      expect(bounds.max.y).toBeLessThan(.61);
      reach.push(limb.getVertexPosition(paw, new THREE.Vector3()).z);
    }
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(.2);
  });
});
