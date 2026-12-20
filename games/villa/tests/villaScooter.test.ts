import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceVillaScooter, villaScooterSafeExit, villaMotorcycleLean, createVillaScooter, isVillaScooterCollider, registerVillaScooterColliders, villaScooterAnchors, villaScooterExitClear, villaScooterFootprint, villaScooterOverlaps, villaScooterPoseBlocked, VILLA_SCOOTER, VILLA_SCOOTER_BOUNDS, VILLA_SCOOTER_LIMITS } from '../src/villaScooter.js';
import { createVillaScooterModel } from '../src/villaScooterModel.js';
import { isVillaVehicleCollider, registerVillaVehicleColliders, villaCarOverlaps } from '../src/villaDriving.js';
import { createVillaGarden, VILLA_GARDEN_TREES } from '../src/villaGarden.js';
import { VILLA_PET_LAWN } from '../src/villaPets.js';
import { villaMotorcycleView } from '../src/villaRoadSight.js';
import { VILLA_EAST_WALL, VILLA_SCOOTER_PARKING, villaTerrainHeight, villaTerrainOrientation } from '../src/villaEstateLayout.js';
import { VILLA_ENTRANCE, moveVillaPlayer, villaCollides, villaSupportAt, VILLA_WALL_COLLIDERS, POOL, type VillaCollider } from '../src/villaWorld.js';

const idle = { throttle: 0, steer: 0, brake: false, handbrake: false };
const open = () => ({ ...createVillaScooter(), x: 20, z: 25 });
const tick = (state: ReturnType<typeof createVillaScooter>, input = idle, seconds = 1, boxes: VillaCollider[] = []) => {
  for (let i = 0; i < Math.round(seconds * 120); i++) advanceVillaScooter(state, input, 1 / 120, boxes);
};
const box = (x: number, z: number, w = .3, d = .3, height = 1): VillaCollider => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY: 0, maxY: height });

describe('Villa 820RR riding and safe interaction', () => {
  it('starts independently parked facing local +Z with the camera offset documented', () => {
    const a = createVillaScooter(), b = createVillaScooter();
    expect(a).toEqual({ x: VILLA_SCOOTER.center.x, z: VILLA_SCOOTER.center.z, yaw: 0, speed: 0, steering: 0, distance: 0, collisions: 0, contact: false, handbrake: false });
    expect(VILLA_SCOOTER).toEqual({ center: VILLA_SCOOTER_PARKING, eyeHeight: 1.34, yaw: Math.PI, pitch: -.164 });
    a.distance = 3; expect(b).toEqual(createVillaScooter()); expect(villaScooterPoseBlocked(b, [])).toBe(false);
  });
  it('can be reached from the main door and the lawn, with room to mount on either side', () => {
    const scene = new THREE.Group(), garden = createVillaGarden(scene), model = createVillaScooterModel(scene), state = createVillaScooter();
    const lemonTree = VILLA_GARDEN_TREES.find(t => t.species === 'lemon')!;
    try {
      model.update(0, { scooter: state });
      const obstacles = [...VILLA_WALL_COLLIDERS, ...garden.colliders, ...model.colliders];
      const anchors = villaScooterAnchors(state), exit = anchors.exits[0]!;
      expect(exit.x).toBeGreaterThan(state.x); expect(exit.x).toBeCloseTo(VILLA_SCOOTER_PARKING.x + 1); expect(exit.z).toBeCloseTo(state.z - .23);
      expect(villaScooterExitClear(state, obstacles, -1)).toBe(true); // west exit faces the pet lawn
      expect(villaScooterPoseBlocked(state, obstacles)).toBe(false); // own model is ignored, real trees/walls are not
      expect(model.colliders[0]!.minX).toBeGreaterThan(VILLA_PET_LAWN.maxX);
      expect(model.colliders[0]!.maxX).toBeLessThan(-1.6);
      expect(anchors.exits[1]!.x - VILLA_PET_LAWN.maxX).toBeCloseTo(.15);
      expect(state.z).toBeGreaterThan(VILLA_PET_LAWN.minZ);
      expect(state.z).toBeLessThan(VILLA_PET_LAWN.maxZ);
      expect(Math.hypot(state.x - VILLA_ENTRANCE.x,state.z - VILLA_ENTRANCE.z)).toBeLessThan(6.5);
      let walk = { ...VILLA_ENTRANCE };
      for (const target of [{ ...walk, z: exit.z },exit]) {
        const dx=(target.x-walk.x)/60, dz=(target.z-walk.z)/60;
        for(let i=0;i<60;i++) walk=moveVillaPlayer(walk,dx,dz,obstacles,villaSupportAt,1.8);
        expect(walk.x).toBeCloseTo(target.x);expect(walk.z).toBeCloseTo(target.z);
      }
      expect(villaSupportAt(exit.x, exit.z, 0, 1.8)).toBe(0);
      expect(villaCollides(exit, obstacles, 1.8)).toBe(false);
      expect(anchors.interaction).toEqual(exit);
      expect(villaCollides(anchors.interaction, obstacles, 1.8)).toBe(false);
      expect(villaScooterExitClear(state, obstacles, 1)).toBe(true);
      expect(villaScooterSafeExit(state, obstacles)).toEqual(exit);
      // Walk north from the south lawn using the real player movement solver,
      // retaining the scooter collider throughout the approach to its safe side.
      let visitor = { x: exit.x, y: 0, z: exit.z + 5 };
      expect(villaCollides(visitor, obstacles, 1.8)).toBe(false);
      for (let i = 0; i < 100; i++) {
        visitor = moveVillaPlayer(visitor, 0, -.05, obstacles, villaSupportAt, 1.8);
        expect(visitor.x).toBeCloseTo(exit.x); expect(visitor.y).toBe(0);
        expect(villaCollides(visitor, obstacles, 1.8)).toBe(false);
      }
      expect(visitor.z).toBeCloseTo(exit.z);
      // Mounting reverses the same swept exit corridor, excluding ONLY the
      // scooter's own body, not the preserved lemon trunk or villa walls.
      const mountingObstacles = obstacles.filter(c => !isVillaScooterCollider(c));
      for (let i = 1; i <= 40; i++) {
        const target = { x: exit.x + (anchors.seat.x - exit.x) * i / 40, y: 0, z: exit.z + (anchors.seat.z - exit.z) * i / 40 };
        visitor = moveVillaPlayer(visitor, target.x - visitor.x, target.z - visitor.z, mountingObstacles, villaSupportAt, 1.8);
        expect(visitor.x).toBeCloseTo(target.x); expect(visitor.z).toBeCloseTo(target.z);
        expect(villaSupportAt(visitor.x, visitor.z, 0, 1.8)).toBe(0);
        expect(villaCollides(visitor, mountingObstacles, 1.8)).toBe(false);
      }
      expect(visitor.x).toBeCloseTo(anchors.seat.x); expect(visitor.z).toBeCloseTo(anchors.seat.z);
      // Negative control: a centre this far west of the lemon trunk fits, but its
      // positive standing exit intersects the tree. Anchored to the tree so the
      // case survives the garden moving with the house.
      const retired = { ...state, x: lemonTree.x - 1.4, z: lemonTree.z }, oldExit = villaScooterAnchors(retired).exits[0]!;
      expect(villaScooterPoseBlocked(retired, mountingObstacles)).toBe(false);
      expect(villaCollides(oldExit, garden.colliders, 1.8)).toBe(true);
      expect(villaScooterExitClear(retired, mountingObstacles, 1)).toBe(false);
    } finally {
      const materials = new Set<THREE.Material>();
      scene.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => materials.add(m)); } });
      materials.forEach(m => m.dispose());
    }
  });
  it('launches, coasts, reaches the in-game limit and stays stopped until S is pressed afresh', () => {
    const state = { ...open(), x:1300,z:900 };
    tick(state, { ...idle, throttle: 1 }, 2);
    expect(state.speed).toBeGreaterThan(14); expect(state.z).toBeGreaterThan(911);
    const speed=state.speed; tick(state,idle); expect(state.speed).toBeLessThan(speed);
    tick(state,{...idle,throttle:1},13);
    expect(state.collisions).toBe(0); expect(state.speed*3.6).toBeCloseTo(260);
    tick(state,{...idle,throttle:-1},5);
    expect(state.speed).toBe(0); expect(state.braking).toBe(true);
    const z=state.z;
    tick(state,{...idle,throttle:-1},.4); expect(state.z).toBe(z);
    tick(state,idle,.1); tick(state,{...idle,throttle:-1},2);
    expect(state.z).toBeLessThan(z);expect(state.speed).toBe(-VILLA_SCOOTER_LIMITS.maxReverse);
  });
  it('S and Space override throttle, brake distinctly and release', () => {
    const s = open(), brake = open(), hand = open(); s.speed = brake.speed = hand.speed = 15;
    tick(s, { ...idle, throttle: -1 }, .5); tick(brake, { ...idle, throttle: 1, brake: true }, .5); tick(hand, { ...idle, throttle: 1, handbrake: true }, .5);
    expect(s.speed).toBeCloseTo(brake.speed); expect(hand.speed).toBeLessThan(s.speed); expect(hand.handbrake).toBe(true);
    tick(hand, { ...idle, handbrake: true }, 1); expect(hand.speed).toBe(0);
    tick(hand, { ...idle, throttle: 1 }, .25); expect(hand.handbrake).toBe(false); expect(hand.speed).toBeGreaterThan(0);
  });
  it('brakes either direction to zero before reversing, bounds reverse speed and reverses kinematic steering', () => {
    const state = open(); state.speed = 1;
    for (let i = 0; i < 16; i++) {
      const previous = state.speed; advanceVillaScooter(state, { ...idle, throttle: -1 }, 1 / 120, []);
      expect(previous-state.speed).toBeLessThan(.135);
      expect(state.speed).toBeGreaterThanOrEqual(0);
    }
    expect(state.speed).toBe(0);
    tick(state,idle,.05); tick(state,{...idle,throttle:-1},2);
    expect(state.speed).toBe(-VILLA_SCOOTER_LIMITS.maxReverse); expect(state.wheelTravel).toBeLessThan(0);
    const reverse = { ...open(), speed: -1.4 }; tick(reverse, { ...idle, steer: .7 }, .25); expect(reverse.yaw).toBeGreaterThan(0);
    const previous = state.speed; advanceVillaScooter(state, { ...idle, throttle: 1 }, 1 / 120, []); expect(state.speed).toBeGreaterThan(previous); expect(state.speed).toBeLessThan(0);
    tick(state, { ...idle, throttle: 1 }, 1); expect(state.speed).toBe(0);
    tick(state,idle,.05); tick(state,{...idle,throttle:1},.4); expect(state.speed).toBeGreaterThan(0);
    for (const input of [{ ...idle, brake: true }, { ...idle, handbrake: true }]) {
      const stopped = { ...open(), speed: -1.5 }; tick(stopped, input, 1); expect(stopped.speed).toBe(0); const z = stopped.z; tick(stopped, input, 1); expect(stopped.z).toBe(z);
    }
  });
  it('sweeps reverse collisions and keeps elevated support, height-relative obstacles and exits on southern slopes', () => {
    const state = { ...open(), x: 24, z: 122, speed: -1.65 }, obstacle = { ...box(24, 120.75, 3, .012, .3), minY: villaTerrainHeight(24, 120.75), maxY: villaTerrainHeight(24, 120.75) + .3 };
    advanceVillaScooter(state, { ...idle, throttle: -1 }, .25, [obstacle]); expect(state.contact).toBe(true); expect(state.speed).toBe(0); expect(villaScooterFootprint(state).every(p => p.z > obstacle.maxZ)).toBe(true);
    const anchors = villaScooterAnchors(state); expect(anchors.seat.y).toBe(villaTerrainHeight(anchors.seat.x, anchors.seat.z)); expect(villaScooterSafeExit(state, [])).not.toBeNull();
    expect(villaScooterPoseBlocked({ x: -13, z: 77.5, yaw: 0 }, [])).toBe(true);
    const scene = new THREE.Group(), model = createVillaScooterModel(scene); model.update(0, { scooter: state, seated: 'scooter' }); expect(model.colliders[0].minY).toBeGreaterThan(1);
    scene.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => m.dispose()); } });
  });
  it('smooths analog steer, D/right decreases yaw and turns driver-right, release recentres', () => {
    const right = open(), left = open(), parked = open(); right.speed = left.speed = 3;
    tick(right, { ...idle, steer: .6 }, .25); tick(left, { ...idle, steer: -.6 }, .25);
    expect(right.yaw).toBeLessThan(0); expect(right.x).toBeLessThan(20); expect(left.yaw).toBeGreaterThan(0); expect(left.x).toBeGreaterThan(20);
    expect(right.steering).toBeGreaterThan(.2); expect(right.steering).toBeLessThan(.3);
    const before = right.steering; advanceVillaScooter(right, idle, 1 / 120, []); expect(right.steering).toBeLessThan(before); expect(right.steering).toBeGreaterThan(0);
    tick(right, idle); expect(Math.abs(right.steering)).toBeLessThan(.001);
    tick(parked, { ...idle, steer: 1 }); expect(parked.yaw).toBe(0); expect(parked.x).toBe(20); expect(parked.z).toBe(25);
  });
  it('ignores invalid dt, sanitizes analog input and caps/substeps stalled frames deterministically', () => {
    const state = open(), before = { ...state };
    for (const dt of [0, -1, NaN, Infinity]) advanceVillaScooter(state, { ...idle, throttle: 1 }, dt, []);
    expect(state).toEqual(before);
    advanceVillaScooter(state, { ...idle, throttle: NaN, steer: Infinity }, .1, []); expect(state.speed).toBe(0); expect(state.steering).toBe(0);
    const a = open(), b = open(); advanceVillaScooter(a, { ...idle, throttle: 5, steer: -8 }, 90, []); tick(b, { ...idle, throttle: 1, steer: -1 }, .25);
    expect(a.x).toBeCloseTo(b.x, 12); expect(a.z).toBeCloseTo(b.z, 12); expect(a.speed).toBeCloseTo(b.speed, 12); expect(a.distance).toBeCloseTo(b.distance, 12);
  });
  it('sweeps thin fences, low pets and car-size obstacles without tunnelling or repeated impact counts', () => {
    for (const obstacle of [box(20, 26.7, 3, .01, 2), box(20, 26.7, .3, .3, .3), box(20, 26.7, 1.8, 3.8, 1.5)]) {
      const state = open(); state.z = obstacle.minZ - VILLA_SCOOTER_LIMITS.halfLength - .5; state.speed = 6.1;
      advanceVillaScooter(state, { ...idle, throttle: 1 }, .25, [obstacle]);
      expect(state.contact).toBe(true); expect(state.speed).toBe(0); expect(state.collisions).toBe(1);
      expect(villaScooterFootprint(state).every(p => p.z < obstacle.minZ)).toBe(true);
      advanceVillaScooter(state, { ...idle, throttle: 1 }, .25, [obstacle]); expect(state.collisions).toBe(1);
      advanceVillaScooter(state, { ...idle, throttle: 1 }, .25, []); expect(state.contact).toBe(false); expect(state.speed).toBeGreaterThan(0);
    }
  });
  it('blocks pool, staircase, lift shaft, building walls and property edges without caller geometry', () => {
    for (const pose of [{ x: (POOL.minX + POOL.maxX) / 2, z: 3, yaw: 0 }, { x: 3, z: 0, yaw: 0 }, { x: 0, z: -6.3, yaw: 0 }, { x: VILLA_EAST_WALL.inner, z: 5, yaw: 0 }, { x: VILLA_SCOOTER_BOUNDS.maxX - .3, z: 20, yaw: 0 }]) expect(villaScooterPoseBlocked(pose, [])).toBe(true);
    const state = { ...open(), x: POOL.maxX + VILLA_SCOOTER_LIMITS.halfLength + .6, z: 0, yaw: -Math.PI / 2, speed: 6.1 };
    advanceVillaScooter(state, { ...idle, throttle: 1 }, .25, []); expect(state.contact).toBe(true);
    expect(villaScooterFootprint(state).every(p => p.x > POOL.maxX)).toBe(true);
    const edge = { ...open(), x: VILLA_SCOOTER_BOUNDS.maxX - VILLA_SCOOTER_LIMITS.halfLength - .2, yaw: Math.PI / 2, speed: 6.1 };
    advanceVillaScooter(edge, { ...idle, throttle: 1 }, .25, []); expect(edge.contact).toBe(true);
    expect(villaScooterFootprint(edge).every(p => p.x <= VILLA_SCOOTER_BOUNDS.maxX)).toBe(true);
  });
  it('uses OBB corner contacts and standing rider headroom, excluding floor finishes', () => {
    const pose = { ...open(), yaw: Math.PI / 4 }, corner = villaScooterFootprint(pose)[2]!;
    expect(villaScooterOverlaps(pose, box(corner.x, corner.z, .04, .04))).toBe(true);
    expect(villaScooterOverlaps(pose, box(22, 27, .04, .04))).toBe(false);
    expect(villaScooterOverlaps(pose, { ...box(20, 25), minY: 1.5, maxY: 1.7 })).toBe(true);
    expect(villaScooterOverlaps(pose, { ...box(20, 25), minY: 1.9, maxY: 2.1 })).toBe(false);
    expect(villaScooterOverlaps(pose, { ...box(20, 25), minY: -.1, maxY: .02 })).toBe(false);
  });
  it('ignores only scooter-owned collider identities, never car ownership or copied objects', () => {
    const scooter = box(20, 25), car = box(20, 25); registerVillaScooterColliders([scooter]); registerVillaVehicleColliders([car]);
    expect(isVillaScooterCollider(scooter)).toBe(true); expect(isVillaVehicleCollider(scooter)).toBe(false); expect(isVillaScooterCollider(car)).toBe(false);
    expect(villaScooterOverlaps(open(), scooter)).toBe(false); expect(villaScooterOverlaps(open(), { ...scooter })).toBe(true); expect(villaScooterOverlaps(open(), car)).toBe(true);
    expect(villaCarOverlaps(open(), scooter)).toBe(true);
    expect(villaScooterSafeExit(open(), [scooter])).not.toBeNull();
    expect(villaScooterSafeExit(open(), [scooter, car])).toBeNull();
    expect(villaScooterSafeExit(open(), [{ ...scooter }])).toBeNull();
  });
  it('transforms ground seat/interaction anchors and offers a fully safe alternate exit', () => {
    const pose = open(), anchors = villaScooterAnchors(pose);
    expect(anchors.seat).toEqual({ x: 20, y: 0, z: 24.77 }); expect(anchors.exits).toHaveLength(2);
    expect(villaScooterSafeExit(pose, [])).toEqual(anchors.exits[0]);
    const blocked = box(20.7, 24.77, .04, .08, 1);
    expect(villaScooterExitClear(pose, [blocked], 1)).toBe(false); expect(villaScooterExitClear(pose, [blocked], -1)).toBe(true);
    expect(villaScooterSafeExit(pose, [blocked])).toEqual(anchors.exits[1]);
    expect(villaScooterSafeExit(pose, [blocked, box(19.3, 24.77)])).toBeNull();
    const rotated = villaScooterAnchors({ ...pose, yaw: Math.PI / 2 }); expect(rotated.exits[0]!.z).toBeCloseTo(24); expect(rotated.seat.x).toBeCloseTo(19.77);
    expect(villaScooterSafeExit({ ...pose, yaw: NaN }, [])).toBeNull();
  });
  it('rejects routes through walls, pets, overhead beams or pool even if their endpoint is free', () => {
    const pose = open(); const between = box(20.5, 24.77, .01, .1, .3);
    expect(villaScooterExitClear(pose, [between])).toBe(false);
    expect(villaScooterExitClear(pose, [{ ...between, minY: 1.4, maxY: 1.65 }])).toBe(false);
    expect(villaScooterExitClear({ ...pose, x: POOL.maxX + .35, z: 0 }, [], -1)).toBe(false);
    expect(villaScooterExitClear({ ...pose, x: VILLA_SCOOTER_BOUNDS.maxX - .4 }, [], 1)).toBe(false);
  });
});

describe('Villa scene-owned 820RR model', () => {
  it('fits the road chassis and keeps the TFT, brake lever and tail light synchronized',()=>{
    const scene=new THREE.Group(),m=createVillaScooterModel(scene),s=createVillaScooter();
    try {
      const root=scene.getObjectByName('villa-820rr')!;
      expect(root.userData).toMatchObject({electric:false,cylinders:3,displacement:818.8,model:'ZXMOTO 820RR'});
      const bounds=new THREE.Box3().setFromObject(root,true);
      expect(bounds.max.z-bounds.min.z).toBeCloseTo(1.42+.30+.32,3);
      expect(bounds.min.y).toBeCloseTo(0,4);expect(bounds.max.y).toBeCloseTo(1.16,2);
      expect(bounds.max.x).toBeLessThan(VILLA_SCOOTER_LIMITS.halfWidth);
      const fork=root.getObjectByName('scooterSteeringFork')!,swing=root.getObjectByName('820RR/swingarm')!;
      expect(fork.position.z-swing.position.z).toBeCloseTo(1.42,4);
      const panel=root.getObjectByName('820RR/TFT')!;
      expect(panel.visible).toBe(false);
      const dial=panel.getObjectByName('bonded-driver-readouts') as THREE.Mesh;
      const ranges=dial.userData.roadReadouts,indices=dial.geometry.index!;
      const digits=(key:string)=>Array.from(indices.array.slice(ranges[key].start,ranges[key].start+ranges[key].count));
      const lever=root.getObjectByName('820RR/brake-lever')!;
      const lamps=new Map<string,THREE.MeshStandardMaterial>();
      scene.traverse(o=>{if(o instanceof THREE.Mesh)lamps.set(o.material.name,o.material);});
      const tail=lamps.get('820RR/tail')!,daylight=tail.emissiveIntensity;
      const read=(speed:number,braking=false)=>{
        m.update(1,{scooter:{...s,speed,braking},seated:'scooter'});
        return {speed:digits('speed'),gear:digits('gear'),neutral:digits('neutral'),rpm:digits('rpm')};
      };
      const home=read(0);expect(panel.visible).toBe(true);
      expect(home.speed).toHaveLength(72);expect(home.gear).toHaveLength(0);expect(home.neutral.length).toBeGreaterThan(0);
      expect(read(-1.3).speed).toEqual(read(1.3).speed);expect(read(-1.3).gear).toEqual(home.gear);
      const running=read(20);
      expect(running.speed).not.toEqual(home.speed);expect(running.neutral).toHaveLength(0);
      expect(running.gear.length).toBeGreaterThan(0);expect(running.rpm.length).toBeGreaterThan(home.rpm.length);
      const high=read(65,true);expect(high.gear).not.toEqual(running.gear);
      expect(lever.rotation.y).toBeLessThan(0);expect(tail.emissiveIntensity).toBeGreaterThan(daylight*3);
      expect(lamps.get('820RR/red')!.emissiveIntensity).toBeLessThan(tail.emissiveIntensity);
      const version=indices.version;
      expect(m.update(123,{scooter:{...s,speed:65,braking:true},seated:'scooter'})).toBe(false);
      expect(indices.version).toBe(version);
      expect(read(0)).toEqual(home);expect(tail.emissiveIntensity).toBe(daylight);
      expect(lever.rotation.y).toBe(0);m.update(0,{});expect(panel.visible).toBe(false);
    }finally{
      const mats=new Set<THREE.Material>(),maps=new Set<THREE.Texture>();
      scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();mats.add(o.material);}});
      mats.forEach(m=>{Object.values(m).forEach(t=>{if(t instanceof THREE.Texture)maps.add(t);});m.dispose();});
      maps.forEach(t=>t.dispose());
    }
  });
  it('animates bounded fork/lean, both tyres and folding stand with reset-safe state and stable colliders', () => {
    const scene = new THREE.Group(), model = createVillaScooterModel(scene), collider = model.colliders[0]!, reference = collider;
    const root = scene.getObjectByName('villa-820rr')!, front = scene.getObjectByName('scooterFrontWheel')!, rear = scene.getObjectByName('scooterRearWheel')!, fork = scene.getObjectByName('scooterSteeringFork')!, lean = scene.getObjectByName('scooterLean')!, stand = scene.getObjectByName('scooterFoldingStand')!;
    expect(root.userData.wheels).toBe(2); expect(isVillaScooterCollider(collider)).toBe(true);
    const state = { ...open(), speed: 6, steering: .5, distance: 5 };
    expect(model.update(1, { scooter: state, seated: 'scooter' })).toBe(true);
    const raked=new THREE.Vector3(0,0,1).applyQuaternion(fork.quaternion);
    expect(Math.atan2(raked.x,raked.z)).toBeCloseTo(-VILLA_SCOOTER_LIMITS.maxSteer,2);
    expect(lean.rotation.z).toBeCloseTo(villaMotorcycleLean(state));
    expect(lean.rotation.z).toBeGreaterThan(.4);expect(lean.rotation.z).toBeLessThanOrEqual(.62);
    expect(front.rotation.x).toBeCloseTo((5 / .3) % (Math.PI * 2));
    expect(rear.rotation.x).toBeCloseTo((5 / .32) % (Math.PI * 2)); expect(stand.rotation.x).not.toBe(0);
    expect(model.colliders[0]).toBe(reference); expect(collider).toEqual(villaScooterAnchors(state).body);
    expect(model.update(100, { scooter: state, seated: 'scooter' })).toBe(false);
    expect(model.update(101, { scooter: createVillaScooter() })).toBe(true);
    expect(root.position.x).toBe(VILLA_SCOOTER.center.x); expect(root.position.z).toBe(VILLA_SCOOTER.center.z); expect(front.rotation.x).toBe(0); expect(fork.rotation.y).toBeCloseTo(0,8); expect(lean.rotation.z).toBe(0); expect(stand.rotation.x).toBe(0);
    scene.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => m.dispose()); } });
  });
  it('tilts with terrain and spins both tyres backwards from signed state, without time-only invalidation', () => {
    const scene = new THREE.Group(), model = createVillaScooterModel(scene), state = { ...open(), x: 24, z: 108, yaw: .7, speed: -1.4, steering: .4, distance: 4, wheelTravel: -2 };
    model.update(0, { scooter: state, seated: 'scooter' }); const root = scene.getObjectByName('villa-820rr')!, t = villaTerrainOrientation(state.x, state.z, state.yaw);
    expect(root.position.y).toBe(t.y); expect(root.rotation.x).toBe(t.pitch); expect(root.rotation.z).toBe(t.roll); expect(root.rotation.order).toBe('YXZ');
    expect(scene.getObjectByName('scooterFrontWheel')!.rotation.x).toBeLessThan(0); expect(scene.getObjectByName('scooterRearWheel')!.rotation.x).toBeLessThan(0);
    scene.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(root,true), collider = model.colliders[0];
    expect(bounds.min.x).toBeGreaterThan(collider.minX); expect(bounds.max.x).toBeLessThan(collider.maxX); expect(bounds.max.y).toBeLessThan(collider.maxY);
    expect(model.update(80, { scooter: state, seated: 'scooter' })).toBe(false);
    scene.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => m.dispose()); } });
  });
  it('places handlebar grips below the actual seated horizon and keeps animated geometry inside the conservative collider', () => {
    const scene = new THREE.Group(), model = createVillaScooterModel(scene), state = createVillaScooter();
    model.update(0, { scooter: state, seated: 'scooter' }); scene.updateMatrixWorld(true);
    const view=villaMotorcycleView(state,Math.PI,VILLA_SCOOTER.pitch);
    const camera=new THREE.PerspectiveCamera(view.fov,16/9,.01,100);
    camera.position.set(view.x,view.y,view.z);camera.rotation.set(view.pitch,view.yaw,view.roll,'YXZ');camera.updateMatrixWorld(true);
    const fork=scene.getObjectByName('scooterSteeringFork')!;
    for(const side of [-1,1]){
      const grip=fork.localToWorld(new THREE.Vector3(side*.255,.577,-.304)).project(camera);
      expect(grip.y).toBeLessThan(0);expect(grip.y).toBeGreaterThan(-1);expect(Math.abs(grip.x)).toBeLessThan(1);
      const corner={...state,speed:20,steering:side*.04};
      const leaned=villaMotorcycleView(corner,Math.PI,VILLA_SCOOTER.pitch);
      expect((leaned.x-state.x)*side).toBeLessThan(-.4);
      expect(Math.abs(leaned.roll)).toBeGreaterThan(.10);expect(Math.abs(leaned.roll)).toBeLessThan(.17);
      const mirror=box(state.x-.85*side,state.z+.45,.04,.04,1.2);
      expect(villaScooterOverlaps(state,mirror)).toBe(false);
      expect(villaScooterOverlaps(corner,mirror)).toBe(true);
    }
    const center=scene.getObjectByName('820RR/TFT')!.localToWorld(new THREE.Vector3(0,.986,.537)).project(camera);
    expect(center.y).toBeGreaterThan(-.75);expect(center.y).toBeLessThan(-.27);
    for (const steering of [-.5, 0, .5]) {
      model.update(1, { scooter: { ...state, speed: 6.1, steering, distance: 1 }, seated: 'scooter' }); scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(scene.getObjectByName('villa-820rr')!,true), collider = model.colliders[0]!;
      expect(bounds.min.x).toBeGreaterThanOrEqual(collider.minX); expect(bounds.max.x).toBeLessThanOrEqual(collider.maxX);
      expect(bounds.min.z).toBeGreaterThanOrEqual(collider.minZ); expect(bounds.max.z).toBeLessThanOrEqual(collider.maxZ); expect(bounds.max.y).toBeLessThanOrEqual(collider.maxY);
    }
    scene.traverse(node => { if (node instanceof THREE.Mesh) { node.geometry.dispose(); (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => m.dispose()); } });
  });
});
