import * as THREE from 'three';
import { afterEach, expect, it } from 'vitest';
import type { HolidayAction, HolidayKind } from '../src/villaHolidayTypes.js';
import { advanceLeisure, CAST_SECONDS, createVillaLeisure, GRILL_SECONDS, leaveLeisure, leisureAction,
  leisureSpots, leisureView, startLeisure } from '../src/villaLeisure.js';
import { advanceHoliday, createHoliday, enterHoliday, holidayAction, holidaySpots } from '../src/villaHoliday.js';
import { createLeisureModel } from '../src/villaLeisureModel.js';
import { VillaModelBuilder } from '../src/villaModel.js';
import { POOL } from '../src/villaEstateLayout.js';
import { createVillaStreamModel } from '../src/villaStreamModel.js';
import { addRiparianPond } from '../src/villaRiparianPond.js';
import { grillCart, grillHood } from '../src/villaFurnitureTerrace.js';
import type { FurnitureKit } from '../src/villaFurnitureForms.js';
import { nearestVillaHotspot, villaCollides } from '../src/villaWorld.js';

const roots: THREE.Group[] = [];
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const bounds = (node: THREE.Object3D) => new THREE.Box3().setFromObject(node, true);
const centre = (node: THREE.Object3D) => bounds(node).getCenter(vec());

afterEach(() => {
  const materials = new Set<THREE.Material>();
  for (const scene of roots) scene.traverse(node => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Points)) return;
    node.geometry.dispose();
    for (const stock of Array.isArray(node.material) ? node.material : [node.material]) materials.add(stock);
  });
  for (const stock of materials) {
    for (const t of Object.values(stock)) if (t instanceof THREE.Texture) t.dispose();
    stock.dispose();
  }
  roots.length = 0;
});

function fixture() {
  const root = new THREE.Group(), state = createVillaLeisure();
  roots.push(root);
  const model = createLeisureModel(root);
  const lids = [false, false, false], basket = { fruit: 1, vegetables: 1, fish: 0, meals: 0 };
  const input = { forward: 0, side: 0, rain: false };
  const render = () => { model(state); root.updateMatrixWorld(true); };
  const step = (dt: number) => { advanceLeisure(state, dt, input, basket, lids); render(); };
  const go = (kind: HolidayKind, id = 0) => {
    startLeisure(state, leisureSpots.find(p => p.kind === kind && p.id === id)!, lids);
    step(.01);
  };
  const press = (a: HolidayAction = 'primary') => { leisureAction(state, a, basket, lids); render(); };
  const exit = () => { leaveLeisure(state, lids); render(); };
  const get = (name: string) => root.getObjectByName('leisure-' + name)!;
  const camera = (aspect: number) => {
    const v = leisureView(state)!;
    const cam = new THREE.PerspectiveCamera(v.fov, aspect, .065, 1020);
    cam.position.set(v.x, v.y + v.eyeHeight!, v.z);
    cam.rotation.set(v.pitch, v.yaw, v.roll ?? 0, 'YXZ');
    cam.updateMatrixWorld();
    return cam;
  };
  const framed = (node: THREE.Object3D) => {
    for (const aspect of [16 / 9, 9 / 16]) {
      const uv = centre(node).project(camera(aspect));
      expect(Math.abs(uv.x), node.name + ' horizontal view').toBeLessThan(.88);
      expect(Math.abs(uv.y), node.name + ' vertical view').toBeLessThan(.74);
      expect(uv.z).toBeLessThan(1);
    }
  };
  return { root, state, render, step, go, press, exit, basket, input, get, camera, framed };
}

it.each(['stream', 'pond'] as const)('%s float hits real water on five bearings, dips, then hauls the fish into frame', kind => {
  const { root, state, go, press, step, get, framed, camera } = fixture();
  if (kind === 'pond') addRiparianPond(root);
  else createVillaStreamModel(root);
  const water = root.getObjectByName(kind === 'pond' ? 'estate-pond-water' : 'villa-stream-water')!;
  for (const bearing of [-2, -1, 0, 1, 2]) {
    go(kind);
    const float = get('float'), fish = get('river-fish'), handle = get('fly-reel');
    const line = get('fishing-line') as THREE.Mesh;
    const grip = get('rod-grip') as THREE.Mesh;
    const handlePoint = vec();
    let nearest = Infinity;
    const fingers = grip.geometry.getAttribute('position');
    for (let i = 0; i < fingers.count; i++) {
      handlePoint.fromBufferAttribute(fingers, i).applyMatrix4(grip.matrix);
      if (handlePoint.z < -.17 || handlePoint.z > .25) continue;
      nearest = Math.min(nearest, Math.hypot(handlePoint.x, handlePoint.y));
    }
    expect(nearest).toBeGreaterThanOrEqual(.023);
    expect(nearest).toBeLessThan(.027);
    const old = centre(float);
    for (let j = 0; j < Math.abs(bearing); j++) press(bearing < 0 ? 'prev' : 'next');
    press();
    step(CAST_SECONDS + .17);
    const landed = float.getWorldPosition(vec());
    expect(landed.distanceTo(old)).toBeGreaterThan(1);
    const ray = new THREE.Raycaster(landed.clone().add(vec(0, .5)), vec(0, -1), 0, 1);
    const hit = ray.intersectObject(water)[0];
    expect(hit).toBeDefined();
    expect(Math.abs(landed.y - hit.point.y)).toBeLessThan(.012);
    framed(float);
    const p = line.geometry.getAttribute('position');
    const point = line.localToWorld(vec().fromBufferAttribute(p, p.count - 1));
    expect(point.distanceTo(float.localToWorld(vec(0, .174, 0)))).toBeLessThan(.005);
    step(state.wait + .12);
    expect(float.getWorldPosition(vec()).y).toBeLessThan(landed.y - .04);
    expect(get('bite-rings').visible).toBe(true);
    expect(fish.visible).toBe(false);
    press();
    const initial = handle.quaternion.clone();
    press(); step(.3);
    expect(handle.quaternion.angleTo(initial)).toBeGreaterThan(.4);
    expect(fish.visible).toBe(true);
    press(); press(); step(.82);
    expect(state.phase).toBe('caught');
    expect(bounds(fish).min.y).toBeGreaterThan(.55);
    framed(fish);
    const eye = camera(16 / 9).position;
    expect(centre(fish).distanceTo(eye)).toBeLessThan(1.35);
    press('secondary');
    step(.61);
    expect(bounds(fish).min.y).toBeLessThan(.24);
    expect(get('bite-rings').visible).toBe(true);
    step(.65);
    expect(fish.visible).toBe(false);
  }
});

function hoodHitsBox(hood: THREE.Group, box: THREE.Box3) {
  const face = new THREE.Triangle();
  let hit = false;
  hood.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const p = o.geometry.getAttribute('position');
    for (let i = 0; !hit && i < p.count; i += 3) {
      face.a.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      face.b.fromBufferAttribute(p, i + 1).applyMatrix4(o.matrixWorld);
      face.c.fromBufferAttribute(p, i + 2).applyMatrix4(o.matrixWorld);
      hit = box.intersectsTriangle(face);
    }
  });
  return hit;
}

function cart(parent: THREE.Group) {
  const material = new THREE.MeshStandardMaterial(), b = new VillaModelBuilder(parent, 'real-terrace-grill');
  const hood = new VillaModelBuilder(parent, 'real-hinged-lid');
  const kit: FurnitureKit = {
    m: { black: material, steel: material, oak: material, dark: material } as FurnitureKit['m'],
    put: (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => b.geometry(g, m, [x, y, z], [rx, ry, rz]),
    box: b.box.bind(b), hit: b.collide.bind(b), at: b.at.bind(b),
  };
  grillCart(kit);
  grillHood(hood, kit);
  return { shell: b.finish(), lid: hood.finish(), colliders: b.colliders };
}

it.each([0, 1, 2])('grill %i puts a catch on the existing grate, lifts it to turn and presents the plate', id => {
  const { root, step, press, go, state, get, framed, camera, basket } = fixture();
  basket.fish = 1;
  go('grill', id);
  const origin = state.spot!, hot = nearestVillaHotspot(origin)!;
  const { shell, lid, colliders } = cart(root);
  shell.position.set(hot.x, hot.y, hot.z);
  lid.position.set(hot.x, hot.y + .93, hot.z - .42);
  expect(villaCollides({ x: origin.x - hot.x, y: 0, z: origin.z - hot.z }, colliders)).toBe(false);
  const food = get('fish'), tray = get('serving-plate');
  framed(food);
  expect(get('plate-hand').visible).toBe(true);
  press();
  for (let i = 0; i < 15; i++) {
    lid.rotation.x = -1.25 * Math.min(1, (state.clock + .05) / .7);
    step(.05);
    expect(hoodHitsBox(lid, bounds(food)), 'opening lid vs. food, frame ' + i).toBe(false);
    expect(hoodHitsBox(lid, bounds(tray)), 'opening lid vs. plate, frame ' + i).toBe(false);
  }
  step(1.7);
  const below = new THREE.Raycaster(vec(hot.x, hot.y + 1.5, hot.z), vec(0, -1));
  const grateY = below.intersectObject(shell)[0].point.y;
  const resting = bounds(food);
  expect(resting.min.y).toBeGreaterThan(grateY - .003);
  expect(resting.min.y).toBeLessThan(grateY + .015);
  expect(Math.abs(centre(food).z - hot.z)).toBeLessThan(.04);
  const eye = camera(16 / 9).position, dir = centre(food).sub(eye);
  const hit = new THREE.Raycaster(eye, dir.normalize()).intersectObjects([lid, shell, food])[0];
  expect(hit.object.parent).toBe(food);
  expect(get('steam').visible).toBe(true);
  expect(get('plate-hand').visible).toBe(false);
  const roast = (food.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material;
  expect(roast.map?.repeat.y).toBeCloseTo(1, 3);
  expect(roast.map?.offset.y).toBe(0);
  const q = food.getWorldQuaternion(new THREE.Quaternion());
  press(); step(.305);
  expect(bounds(food).min.y).toBeGreaterThan(grateY + .095);
  expect(get('grill-tongs').visible).toBe(true);
  step(GRILL_SECONDS);
  expect(q.angleTo(food.getWorldQuaternion(new THREE.Quaternion()))).toBeCloseTo(Math.PI, 4);
  expect(roast.map?.offset.y).toBeCloseTo(1, 3);
  const last = centre(food);
  press(); step(.7);
  framed(food);
  expect(centre(food).distanceTo(last)).toBeGreaterThan(.35);
  expect(Math.abs(centre(food).z - centre(tray).z)).toBeLessThan(.044);
  expect(get('steam').visible).toBe(false);
});

it('unpacks the hamper and the selected food, then moves a real morsel towards the seated eye', () => {
  const { get, go, step, framed, camera, press, basket } = fixture();
  go('meadow');
  const fruit = get('fruit'), cup = get('picnic-hamper'), rug = get('gingham');
  expect(bounds(rug).getSize(vec()).x).toBeGreaterThan(1.9);
  expect(bounds(cup).getSize(vec()).y).toBeGreaterThan(.45);
  framed(fruit);
  const fork = get('picnic-fork'), start = centre(fork), eye = camera(16 / 9).position;
  press(); step(.76);
  const morsel = get('morsel');
  expect(morsel.visible).toBe(true);
  expect(centre(morsel).distanceTo(eye)).toBeLessThan(start.distanceTo(eye) * .43);
  expect(basket.fruit).toBe(0);
  step(1);
  expect(morsel.visible).toBe(false);
  press(); step(.02);
  expect(fruit.visible).toBe(false);
  expect(get('vegetables').visible).toBe(true);
});

it('unpacks the same fish, with the same grill marks, after reloading the holiday book', () => {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) };
  const host = new THREE.Group(), update = createLeisureModel(host);
  roots.push(host);
  const lids = [false, false, false], controls = { side: 0, forward: 0, rain: false };
  const day = createHoliday(store);
  day.book.basket.fish = 1;
  enterHoliday(day, holidaySpots('grill')[1], lids);
  for (let i = 0; i < 3; i++) {
    holidayAction(day, 'primary', lids);
    advanceHoliday(day, GRILL_SECONDS + .01, controls, lids);
  }
  update(day.leisure);
  const dish = host.getObjectByName('leisure-fish')!;
  const traySize = bounds(dish).getSize(vec());
  const stock = (dish.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material;
  const roasted = stock.color.clone();
  const picnic = createHoliday(store);
  enterHoliday(picnic, holidaySpots('meadow')[0], lids);
  advanceHoliday(picnic, .04, controls, lids);
  update(picnic.leisure);
  expect(dish.visible).toBe(true);
  expect(bounds(dish).getSize(vec()).distanceTo(traySize)).toBeLessThan(.0001);
  expect(stock.color.equals(roasted)).toBe(true);
  expect(stock.map?.offset.y).toBe(1);
  expect(holidayAction(picnic, 'primary', lids)).toBe(true);
  const later = createHoliday(store);
  expect(later.book.prepared).toHaveLength(0);
  expect(later.book.basket.meals).toBe(0);
});

it('the actual raft stays on the water inside the walls and clear of the ladder at every heading', () => {
  const { get, go, step, input, press, framed, camera } = fixture();
  go('pool');
  const raft = get('pool-raft');
  press('extra');
  input.forward = 1;
  for (let j = 0; j < 12; j++) {
    press('next');
    for (let i = 0; i < 10; i++) step(.53);
    const b = bounds(raft);
    expect(b.min.x).toBeGreaterThan(POOL.minX);
    expect(b.max.x).toBeLessThan(POOL.maxX);
    expect(b.min.z).toBeGreaterThan(POOL.minZ);
    expect(b.max.z).toBeLessThan(POOL.maxZ - .54);
    expect(b.min.y).toBeLessThan(-.05);
    expect(b.max.y).toBeLessThan(camera(1).position.y);
    framed(raft);
  }
});

it('keeps the cup, flask and plate planted on the picnic weave for every recipe',()=>{
  const {state,go,render,root,get,step}=fixture();
  go('meadow');
  const cloth=get('gingham'), hamper=get('picnic-hamper');
  const down=(x:number,z:number,o:THREE.Object3D)=>new THREE.Raycaster(
    vec(state.spot!.x+x,state.spot!.y+1,state.spot!.z+z),vec(0,-1,0)).intersectObject(o)[0].point.y;
  const cup=down(.356,-.91,hamper), flask=down(.24,-1.39,hamper);
  expect(cup-down(.356,-.91,cloth)).toBeCloseTo(.094,2);
  expect(flask-down(.24,-1.39,cloth)).toBeCloseTo(.373,2);
  const steam=get('steam');
  expect(steam.visible).toBe(true);
  const whiff=centre(steam);
  expect(whiff.y).toBeGreaterThan(cup);
  expect(Math.abs(whiff.x-state.spot!.x-.356)).toBeLessThan(.04);
  step(.17);expect(whiff.distanceTo(centre(steam))).toBeGreaterThan(.0001);
  for(const dish of ['fish','bread','vegetables','fruit','meals'] as const){
    state.food=dish;
    render();
    const base=down(0,-.825,cloth);
    expect(bounds(get('serving-plate')).min.y).toBeCloseTo(base,2);
    expect(bounds(get(dish)).min.y-base).toBeGreaterThan(.015);
    let draws=0,faces=0;
    root.traverseVisible(o=>{
      if(!(o instanceof THREE.Mesh||o instanceof THREE.Points))return;
      draws++;
      faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
    });
    expect(draws).toBeLessThanOrEqual(10);
    expect(faces).toBeLessThan(32000);
  }
});

it('keeps the side grips and cup clear of the deck and only trails wakes under way',()=>{
  const {go,render,state,get}=fixture();
  go('pool');
  const raft=get('pool-raft');
  expect(raft.children).toHaveLength(1);
  const root=raft.parent!;
  const wakes=root.children.filter(o=>o.name==='leisure-raft-wake');
  expect(wakes).toHaveLength(2);
  expect(wakes.every(o=>!o.visible)).toBe(true);
  const high=(x:number,z:number)=>{
    const axis=vec(0,-1,0).transformDirection(raft.matrixWorld);
    const top=raft.localToWorld(vec(x,1,z));
    return 1-new THREE.Raycaster(top,axis,0,2).intersectObject(raft)[0].distance;
  };
  for(const side of [-1,1]){
    expect(high(side*.44,-.05)).toBeGreaterThan(.27);
    expect(high(side*.44,-.37)).toBeLessThan(.204);
  }
  expect(high(.415,-.53)).toBeGreaterThan(.313);
  expect(high(-.337,-.907)).toBeGreaterThan(.188);
  state.raft.vz=-.5;state.clock=.314;render();
  expect(wakes.every(o=>o.visible)).toBe(true);
});

it('lazily owns each rig, draws only the current one and reuses it across visits within modest budgets', () => {
  const { root, render, go, step, press, exit, basket } = fixture();
  render();
  expect(root.children.length).toBe(0);
  basket.fish = 2;
  for (const spot of leisureSpots) {
    go(spot.kind, spot.id);
    press(); step(1.5);
    let draws = 0, triangles = 0;
    root.traverseVisible(o => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
      draws++;
      triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3;
    });
    expect(draws).toBeGreaterThan(0);
    expect(draws).toBeLessThanOrEqual(10);
    expect(triangles).toBeLessThan(32000);
    exit();
    expect(root.children.every(n => !n.visible)).toBe(true);
  }
  expect(root.children.length).toBe(3);
});
