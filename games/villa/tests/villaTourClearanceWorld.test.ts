import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from '../src/villaFleet.js';
import { type VillaDrivingState } from '../src/villaDriving.js';
import { createVillaSouthGate } from '../src/villaSouthGate.js';
import { VILLA_SOUTH_GATE as G, isVillaPoweredGateLeaf } from '../src/villaSouthGateLayout.js';
import { createVillaPetModel } from '../src/villaPetModel.js';
import { createVillaPets } from '../src/villaPets.js';
import { createVillaOutdoorModel } from '../src/villaOutdoorModel.js';
import { createVillaOutdoor } from '../src/villaOutdoor.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { VillaVacuumMachine } from '../src/villaVacuum.js';
import { VillaVacuumFloor } from '../src/villaVacuumFloor.js';
import { applyVillaTourClearance, createVillaTourClearance } from '../src/villaTourClearance.js';
import { VILLA_WALL_COLLIDERS, type VillaCollider } from '../src/villaWorld.js';

const far = {x:0,y:0,z:0};
function rig(id: VillaRoadVehicle, start: Partial<VillaDrivingState>, refs: readonly VillaCollider[]) {
  const spec = VILLA_ROAD_SPECS[id], car = {...spec.create(),...start}, memory = createVillaTourClearance();
  return { car, spec, tick(direction:1|-1, dt=.1) {
    const safe = applyVillaTourClearance(memory, id, car, {throttle:direction,steer:0,brake:false}, direction, dt, refs);
    spec.advance(car, safe.input, dt, refs);
    return safe;
  } };
}
function dispose(root: THREE.Group) {
  const mats = new Set<THREE.Material>();
  root.traverse(o => { if (o instanceof THREE.Mesh) {
    o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m);
  } });
  for (const m of mats) m.dispose(); root.clear();
}

describe('clearance reads the same stable WORLD refs as the road vehicles', () => {
  it('holds at the real locked leaves inside the stationary sensor, then crosses in BOTH directions as they retract', () => {
    const root = new THREE.Group(), gate = createVillaSouthGate(root), refs = gate.colliders;
    const leaves = refs.filter(isVillaPoweredGateLeaf); expect(leaves).toHaveLength(2);
    try {
      for (const id of VILLA_ROAD_VEHICLES) for (const dir of [1,-1] as const) {
        gate.update(0,far,{},0); expect(gate.openFraction).toBe(0);
        const r = rig(id,{x:G.x+1.6,z:G.z-(dir>0 ? 56 : -11),yaw:0,speed:dir>0 ? 28 : -3.35},refs);
        const key = id === 'car' ? 'driving' : id;
        // Hold the actuator clock, not its collision bits. No teleport, open-
        // fraction override or bypass of the train of piers / powered leaves.
        for (let i=0;i<60;i++) r.tick(dir,.20);
        expect(r.car.speed).toBe(0); expect(r.car.collisions).toBe(0);
        const stopped = r.car.distance;
        expect((G.z-r.car.z)*dir).toBeGreaterThan(r.spec.limits.halfLength);
        expect(Math.abs(G.z-r.car.z)).toBeLessThan(20);
        for (let i=0;i<25;i++) expect(r.tick(dir,.20).reason).toBe('gate');
        expect(r.car.distance).toBe(stopped);
        let firstOpen = 0;
        for (let i=1;i<=180 && (r.car.z-G.z)*dir<r.spec.limits.halfLength+1;i++) {
          gate.update(i*.05,far,{[key]:r.car},0);
          const out = r.tick(dir,.05);
          if (!out.waiting && !firstOpen) firstOpen=gate.openFraction;
        }
        expect(firstOpen).toBeGreaterThan(.15);
        expect((r.car.z-G.z)*dir).toBeGreaterThan(r.spec.limits.halfLength);
        expect(r.car.collisions).toBe(0); expect(r.car.contact).toBe(false);
        expect(refs.filter(isVillaPoweredGateLeaf)).toEqual(leaves);
      }
    } finally { dispose(root); }
  });

  it('approaches a naturally cycling gate from beyond its loops without a distant zero-speed latch', () => {
    const root=new THREE.Group(), gate=createVillaSouthGate(root);
    try {
      const r=rig('pickup',{x:G.x-2.0,z:G.z-59,speed:11},gate.colliders);
      gate.update(0,far,{},0); let movingLeaves=false;
      for(let i=1;i<=320 && r.car.z<G.z+4;i++) {
        gate.update(i*.05,far,{pickup:r.car},0); movingLeaves ||= gate.openFraction>0 && gate.openFraction<1;
        const out=r.tick(1,.05);
        if(out.waiting && !r.car.speed) expect(Math.abs(G.z-r.car.z)).toBeLessThan(20);
      }
      expect(movingLeaves).toBe(true); expect(r.car.z).toBeGreaterThan(G.z+3); expect(r.car.collisions).toBe(0);
    } finally { dispose(root); }
  });

  it('reacts to a pet, a placed chair and a second vehicle; carried, elevated and adjacent models clear on the same tick', () => {
    const root=new THREE.Group(), pets=createVillaPetModel(root), animals=createVillaPets(), dog=animals.pets[0]!;
    const chairs=createVillaOutdoorModel(root), outdoors=createVillaOutdoor();
    const pickup=createVillaPickupModel(root), second=VILLA_ROAD_SPECS.pickup.create();
    const refs=[...pets.drivingColliders,...chairs.colliders,...pickup.colliders];
    try {
      for(const obstacle of ['dog','chair','vehicle'] as const) {
        Object.assign(dog, {x:obstacle==='dog'?33.7:43,z:27,y:0}); pets.update(0,animals);
        Object.assign(outdoors.camping,{x:obstacle==='chair'?33.5:43,z:27,y:0,carried:false}); chairs.update(outdoors,far,0);
        Object.assign(second, {x:obstacle==='vehicle'?33:39.2,z:29,yaw:Math.PI}); pickup.update(0,{pickup:second,pickupDoorOpen:true});
        const r=rig('car',{x:33,z:17,speed:6},refs);
        for(let i=0;i<70;i++) r.tick(1);
        expect(r.car.speed,obstacle).toBe(0); expect(r.car.collisions,obstacle).toBe(0);
        const stopped=r.car.distance;
        for(let i=0;i<20;i++) expect(r.tick(1).reason,obstacle).toBe('obstacle');
        expect(r.car.distance).toBe(stopped);
        dog.y=3.6; pets.update(1,animals); // same XZ; a bird/upstairs prop above the roof is not a roadblock
        outdoors.camping.carried=true; chairs.update(outdoors,{x:33,y:0,z:27},0);
        second.x=37.8; pickup.update(1,{pickup:second,pickupDoorOpen:true}); // oncoming, door open, next lane
        expect(r.tick(1).waiting,obstacle).toBe(false); expect(r.car.speed).toBeGreaterThan(0);
        for(let i=0;i<32;i++) r.tick(1);
        expect(r.car.z).toBeGreaterThan(31); expect(r.car.collisions).toBe(0);
      }
    } finally { dispose(root); }
  });

  it('sees the 85.5 mm real cleaner crossing the garage bay and resumes when its swath clears', () => {
    const machine=new VillaVacuumMachine(new VillaVacuumFloor()), refs=[...VILLA_WALL_COLLIDERS,machine.obstacle];
    const spec=VILLA_ROAD_SPECS.car, bay=spec.const.center.x, p=machine.position;
    // Let the cleaner physically reach the garage on its ordinary first-floor
    // program. Its charging dock is beside a lift shaft, NOT a vehicle lane.
    let time=0;
    while(time<4_000 && !(Math.abs(p.x-bay)<.24 && p.z> -3 && p.z<1.3)){time+=.35;machine.update(time);}
    expect(Math.abs(p.x-bay)).toBeLessThan(.24); expect(p.z).toBeGreaterThan(-3);
    const r=rig('car',{x:bay,z:p.z-spec.limits.halfLength-2.2,yaw:0,speed:3.4},refs);
    for(let i=0;i<45;i++) r.tick(1);
    expect(r.car.speed).toBe(0); expect(r.tick(1).reason).toBe('obstacle'); expect(r.car.collisions).toBe(0);
    const stopped=r.car.distance;
    for(let i=0;i<90 && r.car.distance<stopped+2;i++){time+=.1;machine.update(time);r.tick(1);}
    expect(Math.abs(machine.position.x-bay)).toBeGreaterThan(spec.limits.halfWidth);
    expect(r.car.distance).toBeGreaterThan(stopped+1); expect(r.car.collisions).toBe(0);
  });
});
