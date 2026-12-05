import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { VILLA_AIRPORT_APPROACH_STATIONS as stations, VILLA_AIRPORT_DROPOFF as head, villaApproachOffset } from '../src/villaAirportApproachLayout.js';
import { villaParkBay, villaVehicleParked } from '../src/villaAutopilot.js';
import type { VillaDrivingState } from '../src/villaDriving.js';
import { VILLA_GARAGE_BAYS, villaTerrainAnchor, villaTerrainBounds } from '../src/villaEstateLayout.js';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from '../src/villaFleet.js';
import { createVillaPathColliders } from '../src/villaPathLights.js';
import { advanceVillaRoadTour, cancelVillaRoadTour, createVillaRoadTour, startVillaRoadTour, type VillaRoadDestination } from '../src/villaRoadTour.js';
import { villaRoadTourChassisFits, villaRoadTourPaved } from '../src/villaRoadTourPavement.js';
import { createVillaSouthGate } from '../src/villaSouthGate.js';
import { VILLA_SOUTH_GATE as gate } from '../src/villaSouthGateLayout.js';
import { VILLA_WALL_COLLIDERS, villaSupportAt, type VillaCollider } from '../src/villaWorld.js';

// Actual ground storey including the separate narrow jambs (not a generic
// garage box); the other cars occupy their real bays, with their own dimensions.
const masonry=VILLA_WALL_COLLIDERS.filter(w=>w.minY<2.3 && w.maxY>.08 && w.maxZ>-7 && w.maxX>-16);
function liveFor(id:VillaRoadVehicle) {
  const root=new THREE.Group(), rig=createVillaSouthGate(root);
  const parked=VILLA_ROAD_VEHICLES.filter(v=>v!==id).map(v=>{
    const spec=VILLA_ROAD_SPECS[v],l=spec.limits;
    return villaTerrainBounds(spec.create(),l.halfWidth,l.halfLength,l.height);
  });
  const live:VillaCollider[]=[...masonry,...rig.colliders,...createVillaPathColliders(),...parked];
  return {live,rig,dispose(){const materials=new Set<THREE.Material>();root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m));}});materials.forEach(m=>m.dispose());}};
}
const fmt=(p:{x:number;z:number})=>`(${p.x.toFixed(2)}, ${p.z.toFixed(2)})`;
const angle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
function laneCheck(car:VillaDrivingState) {
  // Independent of the chosen tour: project onto the original civil survey.
  let best=Infinity,side=0,forward=0;
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1]!,b=stations[i]!,dx=b.x-a.x,dz=b.z-a.z,n=dx*dx+dz*dz;
    const t=Math.max(0,Math.min(1,((car.x-a.x)*dx+(car.z-a.z)*dz)/n));
    const x=car.x-a.x-t*dx,z=car.z-a.z-t*dz;
    if(x*x+z*z<best) {best=x*x+z*z;side=(x*dz-z*dx)/Math.sqrt(n);forward=(dx*Math.sin(car.yaw)+dz*Math.cos(car.yaw))/Math.sqrt(n);}
  }
  return {side,forward};
}
function drive(id:VillaRoadVehicle, car:VillaDrivingState, dest:VillaRoadDestination, env:ReturnType<typeof liveFor>, frames:readonly number[]) {
  const {live,rig}=env,spec=VILLA_ROAD_SPECS[id],run=createVillaRoadTour();
  expect(startVillaRoadTour(run,id,car,dest,live),`${id} → ${dest} ${fmt(car)}`).toBe('');
  const before=car.distance;
  let minX=car.x,maxZ=car.z,minZ=car.z,time=0,minSpeed=0,maxJump=0,crossOut=0,crossIn=0,cap=0,out=0,back=0;
  let firstOff='',wrongLane='',worstJump=0,stalled=0;
  rig.update(0,{x:0,z:0},{},0);
  for(let i=0;run.active&&time<370;i++) {
    const dt=frames[i%frames.length]!,{x,z,distance}=car;
    rig.update(time,{x:0,z:0},{[id==='car'?'driving':id]:car},0);
    advanceVillaRoadTour(run,car,dt,live);time+=dt;
    const step=Math.hypot(x-car.x,z-car.z);maxJump=Math.max(maxJump,step);worstJump=Math.max(worstJump,step-(car.distance-distance));
    minX=Math.min(minX,car.x);maxZ=Math.max(maxZ,car.z);minZ=Math.min(minZ,car.z);minSpeed=Math.min(minSpeed,car.speed);
    if(!firstOff&&!villaRoadTourChassisFits(car,spec.limits))firstOff=fmt(car);
    // Contact centres in the three production coach models; sample all four
    // tyres separately, not just the centre cursor or a circular clearance.
    const track={car:.875,pickup:.967,suv:.858}[id];
    for(const xw of [-track,track])for(const axle of [-1,1])if(!firstOff && !villaRoadTourPaved(villaTerrainAnchor(car,xw,axle*spec.limits.wheelbase/2)))firstOff=`tyre ${fmt(car)}`;
    if(Math.abs(car.x-gate.x)<gate.clearHalf && (z-gate.z)*(car.z-gate.z)<0){if(car.z>z)crossOut++;else crossIn++;}
    if(car.x>95 && car.x<head.x-60 && i%5===0) {const {forward,side}=laneCheck(car);
      if(!wrongLane && (Math.abs(forward)<.94 || side*forward>-.7 || Math.abs(side)>3.7))wrongLane=`${fmt(car)}, ${forward}, ${side}`;
      if(forward>0)out++;else back++;
    }
    if(car.z<head.z-.7&&Math.abs(car.x-head.x)<9)cap++;
    if(car.speed===0&&run.phase==='waiting')stalled+=dt;
  }
  expect({phase:run.phase,failed:run.failed,contact:car.collisions,firstOff,wrongLane},`${id} ${dest} ${fmt(car)}, ${run.remaining.toFixed(1)} m left, ${stalled.toFixed(1)} s waiting`)
    .toEqual({phase:'arrived',failed:'',contact:0,firstOff:'',wrongLane:''});
  expect(car.speed).toBe(0);expect(run.remaining).toBe(0);expect(maxJump).toBeLessThan(14.8*Math.max(...frames));expect(worstJump).toBeLessThan(1e-8);
  const snap={...car};advanceVillaRoadTour(run,car,.2,live);expect(car).toEqual(snap);
  return {minX,maxZ,minZ,minSpeed,crossOut,crossIn,cap,out,back,distance:car.distance-before,time};
}

describe('occupied Villa road tours use the original car, not a moving camera',()=>{
  for(const [index,id] of VILLA_ROAD_VEHICLES.entries())it(`${id} completes a finite estate lap, drops off at the public court and parks in its own bay`,()=>{
    const car=VILLA_ROAD_SPECS[id].create(), env=liveFor(id), frames=[[1/30],[.08,.12,1/40],[1/20,1/60,.14]][index]!;
    try {
      const lap=drive(id,car,'estate',env,frames);
      expect(lap.minX).toBeLessThan(-8);expect(lap.maxZ).toBeGreaterThan(150);expect(lap.distance).toBeGreaterThan(350);expect(lap.distance).toBeLessThan(430);
      expect(lap.minSpeed).toBe(0);expect(lap.crossOut).toBe(0);
      const airport=drive(id,car,'airport',env,frames);
      expect(airport.crossOut).toBe(1);expect(airport.out).toBeGreaterThan(20);expect(airport.back).toBe(0);expect(airport.minSpeed).toBe(0);
      expect(Math.hypot(car.x-head.x,car.z-(head.z-6.7))).toBeLessThan(.35);expect(Math.abs(angle(car.yaw+Math.PI/2))).toBeLessThan(.12);
      const exit=VILLA_ROAD_SPECS[id].safeExit(car,env.live);expect(exit).not.toBeNull();expect(villaSupportAt(exit!.x,exit!.z,exit!.y)).toBeCloseTo(exit!.y);
      const home=drive(id,car,'garage',env,frames);
      expect(home.crossIn).toBe(1);expect(home.back).toBeGreaterThan(20);expect(home.out).toBe(0);expect(home.minSpeed).toBe(0);
      expect(villaVehicleParked(id,car)).toBe(true);expect(Math.hypot(car.x-villaParkBay(id).x,car.z-villaParkBay(id).z)).toBeLessThan(.25);
    }finally{env.dispose();}
  },20_000);
  it('returns a moving outbound pickup home via the complete public turning head, not a reverse gear or a cross-lane U-turn',()=>{
    const id='pickup', car=VILLA_ROAD_SPECS[id].create(),env=liveFor(id),first=createVillaRoadTour();
    try {
      expect(startVillaRoadTour(first,id,car,'airport',env.live)).toBe('');
      for(let i=0;car.x<420&&i<1800;i++) {
        env.rig.update(i*.1,{x:0,z:0},{pickup:car},0);advanceVillaRoadTour(first,car,.1,env.live);
      }
      expect(car.x).toBeGreaterThan(420);expect(car.speed).toBeGreaterThan(10);const pose={...car};cancelVillaRoadTour(first);expect(car).toEqual(pose);
      const home=drive(id,car,'garage',env,[.12,.04,.08]);
      expect(home.out).toBeGreaterThan(20);expect(home.back).toBeGreaterThan(20);expect(home.cap).toBeGreaterThan(15);
      expect(home.crossIn).toBe(1);expect(home.minSpeed).toBe(0);expect(home.distance).toBeGreaterThan(1800);expect(villaVehicleParked(id,car)).toBe(true);
    }finally{env.dispose();}
  },20_000);
  it('restarts from a nose-in garage and can back the short private drive into the proper bay',()=>{
    const id='pickup',spec=VILLA_ROAD_SPECS[id],car={...spec.create(),yaw:Math.PI},env=liveFor(id);
    try {
      const lap=drive(id,car,'estate',env,[.14,.05]);expect(lap.minSpeed).toBeLessThan(-.6);expect(lap.distance).toBeGreaterThan(380);
      // Independently start a partially pulled-out pickup; no need to drive a
      // 700m circuit to back less than ten metres through its own door.
      const near=spec.create(),out=createVillaRoadTour();expect(startVillaRoadTour(out,id,near,'airport',env.live)).toBe('');
      for(let i=0;near.distance<7&&i<180;i++)advanceVillaRoadTour(out,near,.1,env.live);
      cancelVillaRoadTour(out);const park=drive(id,near,'garage',env,[.1]);expect(park.distance).toBeLessThan(15);expect(villaVehicleParked(id,near)).toBe(true);
    }finally{env.dispose();}
  },15_000);
  it('takes the common west drive straight through the pickup door instead of following the sedan branch on a new lap',()=>{
    const car={...VILLA_ROAD_SPECS.pickup.create(),x:34,z:12,yaw:Math.PI},env=liveFor('pickup');
    try {const home=drive('pickup',car,'garage',env,[.08]);expect(home.distance).toBeLessThan(21);expect(home.minSpeed).toBe(0);expect(villaVehicleParked('pickup',car)).toBe(true);}
    finally {env.dispose();}
  });
  it('holds for a live obstruction without burning the lost timer, then resumes from the same position',()=>{
    const id='car',spec=VILLA_ROAD_SPECS[id],car=spec.create(),run=createVillaRoadTour();
    const barrier:VillaCollider={minX:28,maxX:39,minY:-1,maxY:3,minZ:12,maxZ:12.04};
    expect(startVillaRoadTour(run,id,car,'estate',[barrier])).toBe('');
    for(let i=0;i<200&&!(run.phase==='waiting'&&car.speed===0);i++)advanceVillaRoadTour(run,car,.1,[barrier]);
    expect(run.waitingFor).toBe('obstacle');expect(car.speed).toBe(0);const held={x:car.x,z:car.z,distance:car.distance};
    for(let i=0;i<120;i++)advanceVillaRoadTour(run,car,.2,[barrier]);
    expect(run.active).toBe(true);expect({x:car.x,z:car.z,distance:car.distance}).toEqual(held);
    for(let i=0;i<35;i++)advanceVillaRoadTour(run,car,.1,[]);
    expect(car.collisions).toBe(0);expect(run.waitingFor).toBe('');expect(car.distance-held.distance).toBeGreaterThan(5);
  });
  it('has identical bounded physical progress under equivalent mixed frame partitions',()=>{
    const a=VILLA_ROAD_SPECS.suv.create(),b=VILLA_ROAD_SPECS.suv.create(),ra=createVillaRoadTour(),rb=createVillaRoadTour();
    for(const [r,c] of [[ra,a],[rb,b]] as const)expect(startVillaRoadTour(r,'suv',c,'airport',[])).toBe('');
    for(let i=0;i<140;i++){advanceVillaRoadTour(ra,a,.2,[]);for(let j=0;j<6;j++)advanceVillaRoadTour(rb,b,1/30,[]);}
    expect(a.distance).toBeGreaterThan(85);expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeLessThan(.015);expect(ra.remaining).toBeCloseTo(rb.remaining,2);
    expect(ra.mapPath.length).toBeGreaterThan(30);expect(ra.mapPath.length).toBeLessThan(240);
  });
  it('refuses lawn, pool, sideways bays, opposing highway lane and already parked cars without changing anything',()=>{
    const spec=VILLA_ROAD_SPECS.pickup,run=createVillaRoadTour(),state=spec.create();
    expect(startVillaRoadTour(run,'pickup',state,'garage',[])).toBe('already-there');
    const at=stations[Math.floor(stations.length*.55)]!;
    for(const [pose,reason] of [[{x:15,z:117,yaw:0},'off-road'],[{x:-33,z:0,yaw:0},'off-road'],
      [{...VILLA_GARAGE_BAYS[1],yaw:Math.PI/2},'unsafe-heading'],[{...villaApproachOffset(at,-2.45),yaw:Math.atan2(-at.nz,at.nx)+Math.PI},'unsafe-heading']] as const) {
      const car={...state,...pose},snapshot={...car};expect(startVillaRoadTour(run,'pickup',car,'airport',[])).toBe(reason);expect(car).toEqual(snapshot);expect(run.active).toBe(false);
    }
  });
  it('freezes on zero/nonfinite dt and yields the moving drivetrain immediately on cancel',()=>{
    const car=VILLA_ROAD_SPECS.car.create(),run=createVillaRoadTour();expect(startVillaRoadTour(run,'car',car,'estate',[])).toBe('');
    expect(startVillaRoadTour(run,'car',car,'airport',[])).toBe('active');
    for(let i=0;i<15;i++)advanceVillaRoadTour(run,car,.1,[]);
    const p={...car},left=run.remaining,time=run.elapsed;for(const dt of [0,-1,NaN,Infinity])advanceVillaRoadTour(run,car,dt,[]);
    expect(car).toEqual(p);expect(run.remaining).toBe(left);expect(run.elapsed).toBe(time);expect(car.speed).toBeGreaterThan(1);
    cancelVillaRoadTour(run);expect(run.phase).toBe('cancelled');expect(car).toEqual(p);advanceVillaRoadTour(run,car,.25,[]);expect(car).toEqual(p);
  });
});
