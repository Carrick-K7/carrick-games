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
  VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_G700, VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_WILLOW,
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
/** The four road chassis, each with its own published pose blocker. */
const ROAD_VEHICLES = [villaDrivingPoseBlocked, villaPickupPoseBlocked, villaSuvPoseBlocked, villaScooterPoseBlocked] as const;
describe('the private apron: transcribed airframes, real service pavement and a car park', () => {
  it('transcribes the grand tourer wing table row for row from the flying surfaces', () => {
    const wing = VILLA_PRIVATE_AIRCRAFT.g700.wing;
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
    expect(VILLA_PRIVATE_AIRCRAFT.g700.noseWheelZ).toBe(VILLA_GRAND_JET_GEAR[0].z);
    // The nose wheel always leads the wheel-contact reference point.
    for (const aircraft of Object.values(VILLA_PRIVATE_AIRCRAFT)) expect(aircraft.noseWheelZ).toBeLessThan(0);
  });


  it('provides six parking bays connected to the internal drive at the correct height',()=>{
    for(const park of [VILLA_APRON_CAR_PARK,VILLA_APRON_CAR_PARK_NORTH,VILLA_APRON_CAR_PARK_MID]){
      expect(park.bays).toHaveLength(2);
      for(const bay of park.bays)for(let z=6.45;z<=13;z+=.25){
        const x=(bay.minX+bay.maxX)/2;
        expect(villaPrivateApronContains(x,z)).toBe(true);
        expect(villaFlightGroundHeight(x,z)).toBe(VILLA_APRON_SERVICE_Y);
        expect(villaTerrainHeight(x,z)).toBe(VILLA_APRON_SERVICE_Y);
        expect(villaSupportAt(x,z,.04)).toBeCloseTo(VILLA_APRON_SERVICE_Y);
        for(const blocked of ROAD_VEHICLES)expect(blocked({x,z,yaw:0},[])).toBe(false);
      }
    }
    expect(villaPrivateApronFootprintFits([{x:100,z:10},{x:100,z:6},{x:102,z:6},{x:102,z:10}])).toBe(true);
    expect(villaPrivateApronFootprintFits([{x:100,z:10},{x:100,z:1}])).toBe(false);
  });
  it('keeps chassis off all three painted branches even at the kerb',()=>{
    for(const [x,z] of [[130,25],[115,69],[94,69],[155,43],[156,48]]){
      expect(villaPrivateFootContains(x,z,.24)).toBe(true);
      for(const blocked of ROAD_VEHICLES)expect(blocked({x,z,yaw:0},[])).toBe(true);
    }
  });
  it.each([VILLA_PRIVATE_WILLOW,VILLA_PRIVATE_SKYLARK,VILLA_PRIVATE_G700])('walks from the drop-off to $kind and back',stand=>{
    const route=VILLA_PRIVATE_BOARDING_ROUTES[stand.kind as keyof typeof VILLA_PRIVATE_BOARDING_ROUTES];
    const door=stand.boarding;
    expect(route.reduce((d,p,i)=>i?d+Math.hypot(p.x-route[i-1].x,p.z-route[i-1].z):0,0)).toBeLessThan(117);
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
