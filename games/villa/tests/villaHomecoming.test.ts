import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Group, Mesh, type BufferAttribute } from 'three';
import { createCarriedTea, takeTea, sipTea, putAwayTea, advanceCarriedTea } from '../src/villaPocketTea';
import { advanceVillaTea, createVillaTea, interactVillaTea } from '../src/villaTea';
import { createTeaRoom } from '../src/villaTeaRoom';
import { advanceVillaCurtains, createVillaCurtains, toggleVillaCurtain, curtainNear, CURTAIN_KEY, hangVillaCurtains } from '../src/villaCurtains';
import { homeActions } from '../src/villaHomeActions';
import { awayFromBays, parkingKey, placeParkedVehicles, readParkingPose, rememberParking } from '../src/villaParkingMemory';
import { VILLA_ROAD_SPECS } from '../src/villaFleet';
import { createVillaScooter } from '../src/villaScooter';
import { villaEntryFooting } from '../src/villaEntryLevels';
import { VILLA_ENTRANCE } from '../src/villaWorld';
import type { VillaScene, VillaSceneState } from '../src/villaScene';

const values = new Map<string, string>();
beforeEach(() => {
  values.clear();
  vi.stubGlobal('window', { localStorage: {
    getItem: (k:string) => values.get(k) ?? null,
    setItem: (k:string,v:string) => { values.set(k,v); },
    removeItem: (k:string) => { values.delete(k); },
  } });
});
afterEach(() => vi.unstubAllGlobals());

describe('A single portable cup, independent of how it was prepared', () => {
  it.each(['bar','room'] as const)('brews at %s and finishes on the third sip only', source => {
    const c = createCarriedTea(), bar = createVillaTea(), room = createTeaRoom();
    expect(takeTea(c,bar,room,source)).toBe(false);
    interactVillaTea(bar);
    expect(takeTea(c,bar,room,'bar')).toBe(false);
    advanceVillaTea(bar,12);
    room.phase = 'served';
    expect(takeTea(c,bar,room,source)).toBe(true);
    expect(takeTea(c,bar,room,source==='room'?'bar':'room')).toBe(false);
    expect((source==='room'?room:bar).carried).toBe(true);
    expect(sipTea(c)).toBe(false);
    advanceCarriedTea(c,.6);
    for(let n=2;n>=0;n--){
      expect(sipTea(c)).toBe(true);
      expect(sipTea(c)).toBe(false);
      const snapshot = {...c};
      for(const dt of [0,NaN,-1,Infinity]) advanceCarriedTea(c,dt);
      expect(c).toEqual(snapshot);
      expect(advanceCarriedTea(c,.81)).toBe(false);
      expect(c.fill).toBeGreaterThan(n/3);
      expect(c.fill).toBeLessThan((n+1)/3);
      expect(advanceCarriedTea(c,1.1)).toBe(n===0);
      expect(c.cupsLeft).toBe(n);
      expect(c.fill).toBeCloseTo(n/3);
    }
    expect(sipTea(c)).toBe(false);
    putAwayTea(c,bar,room);
    expect(c).toEqual(createCarriedTea());
    expect([room.phase,bar.phase]).toEqual(source==='room'?['idle','ready']:['served','empty']);
    expect(room.carried || bar.carried).toBeFalsy();
  });
  it('offers gestures only in range and leaves the primary Use key available', () => {
    const s={tea:{phase:'ready'},carriedTea:createCarriedTea(), curtains:createVillaCurtains(),
      teaRoom:{phase:'served'},badminton:{phase:'idle'}} as unknown as VillaSceneState;
    const actions=(target?:string)=>homeActions(s,VILLA_ENTRANCE,target,true).map(a=>a.id);
    expect(actions('tea-bar')).toEqual(['take-bar']);
    expect(actions('tea-service')).toEqual(['take-room']);
    expect(actions()).toEqual(['call']);
    s.seated='car';
    expect(actions('tea-service')).toEqual([]);
    s.seated='sofa';s.relaxSeatId='sofa-living';
    expect(actions()).toContain('read');
    s.carriedTea!.source='room';
    expect(actions()).toEqual(['sip','read']);
    s.snookerActive = true;
    expect(actions()).toEqual([]);
  });
});

it('keeps the paws, soft contact and dish above both raised porch finishes',()=>{
  expect(villaEntryFooting(-1.2,11.5)).toBeCloseTo(.030);
  expect(villaEntryFooting(1.1,11.5)).toBeCloseTo(.030);
  expect(villaEntryFooting(-2.5,11.5)).toBeCloseTo(.043);
  expect(villaEntryFooting(0,8.7)).toBe(0);
  expect(villaEntryFooting(-4,17)).toBe(0);
});

describe('Pleated linen', () => {
  it('opens and closes reversibly, keeps the threshold clear and stores intent per room', () => {
    values.set(CURTAIN_KEY,JSON.stringify({living:1,guest:true,master:'bad'}));
    const c=createVillaCurtains();
    expect(c.closed).toEqual({living:false,master:false,guest:true});
    expect(curtainNear({x:-7.4,y:3.6,z:8.45})).toBeUndefined();
    expect(curtainNear({x:-10,y:0,z:7.7})).toBe('living');
    expect(curtainNear({x:-10,y:0,z:9.1})).toBeUndefined();
    expect(curtainNear({x:-18,y:3.6,z:-17.45})).toBe('guest');
    toggleVillaCurtain(c,'living');
    advanceVillaCurtains(c,1.325);
    expect(c.shade.living).toBeCloseTo(.5);
    expect(createVillaCurtains().shade.living).toBe(1);
    toggleVillaCurtain(c,'living');
    advanceVillaCurtains(c,1.325);
    expect(c.shade).toEqual({living:0,master:0,guest:1});
  });
  it('moves both curtain edges without leaving a gap, then holds the geometry steady',()=>{
    const g=new Group(),c=createVillaCurtains(),draw=hangVillaCurtains(g);
    draw(c);
    const panel=g.getObjectByName('linen/draw/living') as Mesh;
    const pos=panel.geometry.getAttribute('position') as BufferAttribute;
    const half=pos.count/2;
    const inner=()=>Math.max(...Array.from({length:half},(_,i)=>pos.getX(i)));
    expect(inner()).toBeLessThan(.25);
    toggleVillaCurtain(c,'living');advanceVillaCurtains(c,3);draw(c);
    expect(inner()).toBeGreaterThan(3.87);
    const version=pos.version;
    draw(c);expect(pos.version).toBe(version);
  });
});

function garage(){
  const spec=VILLA_ROAD_SPECS;
  return { driving:spec.car.create(), pickup:spec.pickup.create(),suv:spec.suv.create(),
    roadster:spec.roadster.create(),cabriolet:spec.cabriolet.create(),scooter:createVillaScooter() } as Parameters<typeof rememberParking>[0];
}
describe('Player parking survives reload without moving the pedestrian',()=>{
  it('rejects corrupt and non-physical saved poses',()=>{
    for(const bad of [null,'{','null','[]','{"x":0,"z":1,"yaw":9}','{"x":"3","z":0,"yaw":0}','{"x":1e90,"z":0,"yaw":0}'])
      expect(readParkingPose(bad)).toBeNull();
  });
  it('saves only at rest and normalises the angle',()=>{
    const s=garage();
    expect(awayFromBays(s)).toBe(false);
    Object.assign(s.roadster,{speed:11,x:14,z:110,yaw:7*Math.PI});
    expect(rememberParking(s,'roadster')).toBe(false);
    s.roadster.speed=0;
    expect(rememberParking(s,'roadster')).toBe(true);
    const pose=readParkingPose(values.get(parkingKey('roadster'))!)!;
    expect(Math.abs(pose.yaw)).toBeCloseTo(Math.PI);
    expect([pose.x,pose.z]).toEqual([14,110]);
    expect(awayFromBays(s)).toBe(true);
  });
  it('checks newly occupied poses and never restores a vehicle on top of the spawn',()=>{
    const s=garage(), ride={...s.scooter}, updateActivities=vi.fn();
    const scene={scooterObstacles:[],updateActivities} as unknown as VillaScene;
    const save=(x:number,z:number)=>values.set(parkingKey('scooter'),JSON.stringify({x,z,yaw:0}));
    save(VILLA_ENTRANCE.x,VILLA_ENTRANCE.z);
    expect(placeParkedVehicles(scene,s,0)).toBe(1);
    expect(s.scooter).toEqual(ride);
    save(14,110);
    expect(placeParkedVehicles(scene,s,0)).toBe(0);
    expect(s.scooter.z).toBe(110);
    expect(placeParkedVehicles(scene,s,0,{x:ride.x,z:ride.z,y:0})).toBe(1);
    expect(placeParkedVehicles(scene,s,0,VILLA_ENTRANCE)).toBe(0);
    expect(s.scooter).toEqual(ride);
    expect(values.has(parkingKey('scooter'))).toBe(false);
    expect(updateActivities).toHaveBeenCalledTimes(2);
  });
});
