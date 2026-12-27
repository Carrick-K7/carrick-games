import * as THREE from 'three';
import { stationarySurfaces } from './villaStationarySurfaces.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createVillaCollection, previewVillaFinish, resetVillaFinish, restoreVillaFinish,
  saveVillaFinish, villaFinishKey, villaFinishOptions,
} from '../src/villaCollection.js';
import { villaFinishStocks } from '../src/villaCollectionBindings.js';
import { createVillaCollectionModel } from '../src/villaCollectionModel.js';
import { VILLA_DIALS } from '../src/villaCollectionDials.js';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from '../src/villaFleet.js';
import { createVillaActivities } from '../src/villaActivities.js';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createSport } from '../src/villaSportsModel.js';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';
import { villaDriveInfo } from '../src/villaDrivetrain.js';
import { VILLA_GARAGE_ALL_BAYS, VILLA_GARAGE_PLAN } from '../src/villaEstateLayout.js';
import { VILLA_ROAD_SIGHT } from '../src/villaRoadSight.js';

const cars = VILLA_ROAD_VEHICLES;
const stock = { paint: 0, trim: 0, wheels: 0 };
const key = (id: VillaRoadVehicle) => id === 'car' ? 'driving' : id;
const storage = () => {
  const records = new Map<string, string>([['carrick:villa:collection:v1', 'art']]);
  return { records, getItem: (k: string) => records.get(k) ?? null, setItem(k: string, v: string) { records.set(k, v); } };
};

describe('paint samples and per-car orders', () => {
  it('keeps other cars, previews and the artwork collection out of a save', () => {
    const store = storage(), a = createVillaCollection(store), b = createVillaCollection(store);
    for (const id of cars) {
      expect(a[id]).toEqual(stock);
      for (const field of ['paint', 'wheels', 'trim'] as const) {
        const options = villaFinishOptions(id, field);
        expect(options.length).toBeGreaterThanOrEqual(3);
        expect(new Set(options.map(o => o.color)).size).toBe(options.length);
        expect(options.every(o => o.zh && o.en && /^#[a-f0-9]{6}$/.test(o.color))).toBe(true);
        expect(previewVillaFinish(a, id, field, 2)).toBe(true);
        for (const n of [NaN, -1, 1.1, Infinity, options.length]) expect(previewVillaFinish(a, id, field, n)).toBe(false);
      }
    }
    expect(store.records.size).toBe(1);
    expect(saveVillaFinish(a, 'car', store)).toBe(true);
    previewVillaFinish(b, 'suv', 'trim', 1);
    expect(saveVillaFinish(b, 'suv', store)).toBe(true);
    resetVillaFinish(a, 'car');
    expect(a.car).toEqual(stock);
    expect(createVillaCollection(store).car).toEqual({ paint: 2, trim: 2, wheels: 2 });
    restoreVillaFinish(a, 'car', store);
    expect(a.car.paint).toBe(2);
    expect(createVillaCollection(store).pickup).toEqual(stock);
    expect(createVillaCollection(store).suv.trim).toBe(1);
    expect(store.records.size).toBe(3);
    expect(store.getItem('carrick:villa:collection:v1')).toBe('art');
  });
  it('bounds each field independently and supports unavailable or failed storage', () => {
    const store = storage();
    store.setItem(villaFinishKey('pickup'), '{broken');
    store.setItem(villaFinishKey('car'), JSON.stringify({ v: 1, paint: 1, trim: '1', wheels: -4 }));
    store.setItem(villaFinishKey('suv'), JSON.stringify({ v: 2, paint: 2, trim: 2, wheels: 2 }));
    const c = createVillaCollection(store);
    expect(c.pickup).toEqual(stock);
    expect(c.car).toEqual({ ...stock, paint: 1 });
    expect(c.suv).toEqual(stock);
    const denied = () => { throw new Error('denied'); };
    expect(createVillaCollection({ getItem: denied })).toEqual(createVillaCollection(null));
    expect(saveVillaFinish(c, 'car', { setItem: denied })).toBe(false);
    expect(saveVillaFinish(c, 'car', null)).toBe(false);
    expect(c.car.paint).toBe(1);
  });
});

const scene = new THREE.Scene();
const collection = createVillaCollection(null);
const poses = {
  ...createVillaActivities(), driving: VILLA_ROAD_SPECS.car.create(), pickup: VILLA_ROAD_SPECS.pickup.create(),
  suv: VILLA_ROAD_SPECS.suv.create(), roadster: VILLA_ROAD_SPECS.roadster.create(), cabriolet: VILLA_ROAD_SPECS.cabriolet.create(),
  home: { lighting: { temperatures: { garage: 3200 } } },
};
let model: ReturnType<typeof createVillaCollectionModel>;
let update: (id: VillaRoadVehicle) => void;
const meshes = (root: THREE.Object3D) => {
  const result: THREE.Mesh[] = [];
  root.traverse(m => { if (m instanceof THREE.Mesh) result.push(m); });
  return result;
};
function vehicle(id: VillaRoadVehicle) {
  const root = scene.getObjectByName(id === 'car' ? 'villa-vehicle' : 'villa-' + id)!;
  const stocks = villaFinishStocks(root)!;
  const sheet = meshes(root).find(m => m.userData.roadReadouts)!;
  const view = VILLA_ROAD_SIGHT[id];
  const eye = root.localToWorld(new THREE.Vector3(view.x, view.y, view.z));
  return { root, stocks, sheet, eye, pose: poses[key(id)] };
}
beforeAll(() => {
  const rigs = {
    car: createVillaVehicle(scene), pickup: createVillaPickupModel(scene), suv: createVillaSuvModel(scene),
    roadster: createSport(scene, 'roadster'), cabriolet: createSport(scene, 'cabriolet'),
  };
  indexVillaRigidSurfaces(scene);
  const before = meshes(scene).length;
  model = createVillaCollectionModel(scene);
  expect(meshes(scene).length - before).toBe(2);
  update = id => { rigs[id].update(0, poses); scene.updateMatrixWorld(true); };
}, 20_000);
beforeEach(() => {
  for (const id of cars) {
    resetVillaFinish(collection, id);
    Object.assign(poses[key(id)], VILLA_ROAD_SPECS[id].create(), { braking: false });
    update(id);
  }
  poses.home.lighting.temperatures.garage = 3200;
  model.update(0, { collection, poses });
});
afterAll(() => {
  const materials = new Set<THREE.Material>(), maps = new Set<THREE.Texture>();
  for (const m of meshes(scene)) {
    m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) materials.add(mat);
  }
  for (const mat of materials) {
    for (const value of Object.values(mat)) if (value instanceof THREE.Texture) maps.add(value);
    mat.dispose();
  }
  for (const t of maps) t.dispose();
  scene.clear();
});

describe.each(cars)('%s personal finishes', id => {
  it('changes the live lacquer, seat panels and four spoke profiles, then restores exact factory buffers', () => {
    const { root, stocks } = vehicle(id), { paint, skin, insert, tyres } = stocks;
    const body = meshes(root), lacquer = paint.clearcoatRoughnessMap;
    expect(body.some(m => m.material === paint)).toBe(true);
    expect(body.some(m => m.material === skin)).toBe(true);
    expect(body.some(m => m.material === insert)).toBe(true);
    const original = [paint.color, skin.color, insert.color].map(c => c.getHexString());
    const surface = [paint.metalness, paint.roughness, paint.clearcoatRoughness, skin.roughness];
    const wheels = meshes(tyres[0].mesh.parent!).filter(m => !tyres.some(t => t.mesh === m));
    const buffers = wheels.map(m => {
      const { position: p, color: c, normal: n } = m.geometry.attributes;
      return { p, n, c, orig: p.clone(), normals: n.clone(), factory: c?.clone() };
    });
    const rubber = tyres[0].mesh.geometry.getAttribute('position') as THREE.BufferAttribute, version = rubber.version;
    const choices = villaFinishOptions(id, 'wheels');
    const signatures = new Set<number>();
    for (let i = 1; i < choices.length; i++) {
      for (const field of ['paint', 'trim', 'wheels'] as const) previewVillaFinish(collection, id, field, i);
      expect(model.update(i, { collection, poses })).toBe(true);
      expect(model.update(i, { collection, poses })).toBe(false);
      expect('#' + paint.color.getHexString()).toBe(villaFinishOptions(id, 'paint')[i].color);
      expect('#' + skin.color.getHexString()).toBe(villaFinishOptions(id, 'trim')[i].color);
      expect('#' + insert.color.getHexString()).toBe(villaFinishOptions(id, 'trim')[i].inset);
      expect(paint.clearcoatRoughnessMap).toBe(lacquer);
      const touched = new Set<number>();
      let movement = 0, drift = 0, alteredTint = 0;
      for (const { p, n, c, orig, factory } of buffers) for (let j = 0; j < p.count; j++) {
        if (c && c.getX(j) !== factory!.getX(j)) alteredTint++;
        if (p.getY(j) === orig.getY(j) && p.getZ(j) === orig.getZ(j)) continue;
        const hub = tyres.find(t => Math.sign(t.mesh.position.x) === Math.sign(p.getX(j)) &&
          Math.sign(t.mesh.position.z) === Math.sign(p.getZ(j)))!.mesh.position;
        touched.add(hub.x + hub.z);
        const radius = Math.hypot(p.getY(j) - hub.y, p.getZ(j) - hub.z);
        const before = Math.hypot(orig.getY(j) - hub.y, orig.getZ(j) - hub.z);
        drift = Math.max(drift, Math.abs(radius - before), Math.abs(p.getX(j) - orig.getX(j)),
          Math.abs(Math.hypot(n.getX(j), n.getY(j), n.getZ(j)) - 1));
        movement += Math.abs(p.getZ(j) - orig.getZ(j));
      }
      expect(touched.size).toBe(4);
      expect(drift).toBeLessThan(.000001);
      expect(alteredTint).toBeGreaterThan(1000);
      expect(movement).toBeGreaterThan(1);
      signatures.add(movement);
    }
    expect(signatures.size).toBe(choices.length - 1);
    expect(rubber.version).toBe(version);
    resetVillaFinish(collection, id);
    expect(model.update(5, { collection, poses })).toBe(true);
    expect([paint.color, skin.color, insert.color].map(c => c.getHexString())).toEqual(original);
    expect([paint.metalness, paint.roughness, paint.clearcoatRoughness, skin.roughness]).toEqual(surface);
    for (const { p, n, c, orig, normals, factory } of buffers) {
      expect(p.array.every((v: number, i: number) => v === orig.array[i])).toBe(true);
      expect(n.array.every((v: number, i: number) => v === normals.array[i])).toBe(true);
      if (c) expect(c.array.every((v: number, i: number) => v === factory!.array[i])).toBe(true);
    }
    expect(meshes(root)).toHaveLength(body.length);
  });

  it('reads real road speed, motor speed and pedal input without moving or re-uploading steady ink', () => {
    const { sheet, pose } = vehicle(id), g = sheet.geometry;
    const { power, speed } = sheet.userData.roadReadouts;
    const index = g.index!, positions = g.getAttribute('position'), rgb = g.getAttribute('color') as THREE.BufferAttribute;
    const start = index.getX(power.start);
    const read = () => Array.from(index.array.slice(speed.start, speed.start + speed.count));
    const initial = read();
    const revs = () => Array.from({ length: 10 }, (_, i) => start + i * 6).filter(i =>
      Math.max(rgb.getX(i), rgb.getY(i), rgb.getZ(i)) > .5).length;
    expect(revs()).toBe(0);
    pose.speed = 88 / 3.6;
    update(id);
    const info = villaDriveInfo(id, pose.speed, .75);
    const active = { collection, poses, active: id, throttle: .75 };
    model.update(1, active);
    expect(read()).not.toEqual(initial);
    expect(revs()).toBe(Math.round(10 * info.rpm / info.redline));
    expect(rgb.getY(start + 6 * 15)).toBeGreaterThan(.6);
    expect(rgb.getY(start + 6 * 16)).toBeLessThan(.2);
    const version = rgb.version, selector = index.version;
    model.update(2, active);
    expect(rgb.version).toBe(version);
    pose.braking = true;
    model.update(3, active);
    expect(rgb.getX(start + 6 * 17)).toBeGreaterThan(.8);
    expect(g.getAttribute('position')).toBe(positions);
    expect(index.version).toBe(selector);
    const { eye, root, stocks } = vehicle(id);
    expect(blockedInk(root, sheet, eye, stocks.light)).toBe(0);
  });
});

// Count actual depth-tested triangle centres. Only the needle of the same
// dial is allowed to cross its tick. The screen is never drawn over the wheel.
function blockedInk(root: THREE.Object3D, sheet: THREE.Mesh, eye: THREE.Vector3, light?: THREE.Material) {
  // Freeze just this steering pose. All triangle centres still see every
  // potential obstruction and must hit the identical display face first.
  const sources = new Map<THREE.Object3D, THREE.Mesh>();
  const fixed = stationarySurfaces(root, sources);
  const g = sheet.geometry, power = sheet.userData.roadReadouts.power;
  const p = g.getAttribute('position'), ray = new THREE.Raycaster(), v = new THREE.Vector3();
  let blocked = 0;
  for (let j = 0; j < power.count; j += 3) {
    const point = new THREE.Vector3();
    for (let k = 0; k < 3; k++) point.add(v.fromBufferAttribute(p, g.index!.getX(power.start + j + k)));
    sheet.localToWorld(point.multiplyScalar(1 / 3));
    ray.set(eye, v.copy(point).sub(eye).normalize());
    ray.far = eye.distanceTo(point) + .002;
    const hit = ray.intersectObject(fixed, true).find(h => h.object.visible);
    if (hit && sources.get(hit.object) === sheet && hit.faceIndex === (power.start + j) / 3) continue;
    if (light && j >= 108 && (hit?.object as THREE.Mesh)?.material === light) continue;
    blocked++;
  }
  return blocked;
}

it('moves all five cabriolet needles, with steering clearance and space below the windshield', () => {
  const id = 'cabriolet', { root, sheet, stocks, eye, pose } = vehicle(id);
  const pointers = meshes(root.getObjectByName('cabriolet-cabin')!).find(m => m.material === stocks.light)!;
  const p = pointers.geometry.getAttribute('position') as THREE.BufferAttribute;
  const start = p.clone();
  for (const turn of [-.56, 0, .56]) {
    pose.steering = turn;
    pose.speed = 32;
    update(id);
    model.update(1, { collection, poses, active: id, throttle: .65 });
    expect(blockedInk(root, sheet, eye, stocks.light)).toBe(0);
  }
  pose.yaw = 1.35;
  model.update(2, { collection, poses, active: id, throttle: .65 });
  const version = p.version;
  model.update(3, { collection, poses, active: id, throttle: .65 });
  expect(p.version).toBe(version);
  for (const { x, y, face } of VILLA_DIALS) {
    let moved = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(start.getX(i) - x) < .044 &&
      Math.hypot(p.getX(i) - start.getX(i), p.getY(i) - start.getY(i)) > .003) moved++;
    expect(moved).toBeGreaterThan(8);
    const from = root.localToWorld(new THREE.Vector3(x, y + .052, .45));
    const glass = new THREE.Raycaster(from, new THREE.Vector3(0, 0, 1), 0, .8)
      .intersectObject(root, true).find(h => (h.object as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent);
    expect(.45 + glass!.distance - face - .048).toBeGreaterThan(.025);
  }
  for (const x of [-1.4, 0, 1.4]) {
    const target = root.localToWorld(new THREE.Vector3(x, .08, 10));
    const hits = new THREE.Raycaster(eye, target.sub(eye).normalize()).intersectObject(root, true);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every(h => (h.object as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent)).toBe(true);
  }
}, 15_000);

it('lights only the five stone pads, respecting occupied positions, focus and the room circuit', () => {
  const inlays = scene.getObjectByName('villa-collection/bay-inlays') as THREE.Mesh;
  const glow = scene.getObjectByName('villa-collection/bay-light') as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  const places = new Set<number>();
  for (const m of [inlays, glow]) {
    const p = m.geometry.getAttribute('position'), n = m.geometry.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const bay = VILLA_GARAGE_ALL_BAYS.find(b => Math.abs(b.x - p.getX(i)) < 2.14)!;
      places.add(bay.x);
      if (p.getZ(i) <= VILLA_GARAGE_PLAN.walk.bandSouthZ || p.getZ(i) >= bay.z + 3.46 ||
          p.getY(i) < .018 || p.getY(i) > .025 || n.getY(i) < .99) throw new Error('inlay outside pad');
    }
  }
  expect(places.size).toBe(5);
  expect(glow.material.depthWrite).toBe(false);
  const rgb = glow.geometry.getAttribute('color') as THREE.BufferAttribute;
  const paint = vehicle('car').stocks.paint;
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  paint.onBeforeCompile(shader as Parameters<typeof paint.onBeforeCompile>[0], {} as THREE.WebGLRenderer);
  expect(shader.fragmentShader).toContain('bayStripe');
  const light = shader.uniforms.villaDisplay.value as THREE.Vector3;
  const color = shader.uniforms.villaDisplayTint.value as THREE.Color;
  const initial = light.z, warmth = color.b;
  const options = { collection, poses, focus: 'car' as const, garageLevel: 1 };
  model.update(1, options);
  expect(light.z).toBeGreaterThan(initial);
  const version = rgb.version;
  model.update(2, options);
  expect(rgb.version).toBe(version);
  poses.home.lighting.temperatures.garage = 2200;
  model.update(3, options);
  expect(color.b).toBeLessThan(warmth);
  poses.driving.z = 40;
  model.update(4, options);
  expect(light.z).toBe(0);
  poses.driving.x = poses.suv.x;
  poses.driving.z = poses.suv.z;
  poses.suv.z = 40;
  model.update(5, options);
  expect(light.x).toBe(poses.suv.x);
  expect(light.z).toBeGreaterThan(0);
  model.update(6, { ...options, garageLevel: 0 });
  expect(light.z).toBe(0);
  expect(glow.visible).toBe(false);
});
