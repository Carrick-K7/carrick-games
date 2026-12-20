import { VILLA_HANDLING, villaManualSteerLimit } from '../src/villaHandling.js';
import { VILLA_ROAD_SPECS } from '../src/villaFleet.js';
import { DRIVE_LOOP } from '../src/villaAirportAlignment.js';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { addVillaAirportApproach } from '../src/villaAirportApproach.js';
import { VILLA_AIRFIELD, VILLA_APRON_SERVICE_ROAD, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_WALK, VILLA_PRIVATE_WALK_HALF, villaAirfieldX, villaPrivateWalkContains } from '../src/villaAirfieldLayout.js';
import { VILLA_BADMINTON } from '../src/villaBadmintonLayout.js';
import { VILLA_AIRPORT_APPROACH_STATIONS as stations, VILLA_AIRPORT_ASPHALT_OUTLINE as outline, VILLA_AIRPORT_DROPOFF as head, VILLA_AIRPORT_MAP_BOUNDS as overview, villaAirportApproachContains, villaAirportApproachEdgeDistance, villaAirportRoadbedHeight, villaApproachOffset } from '../src/villaAirportApproachLayout.js';
import { VILLA_SOUTH_GATE as gate, isVillaPoweredGateLeaf } from '../src/villaSouthGateLayout.js';
import { createVillaSouthGate } from '../src/villaSouthGate.js';
import { VILLA_ESTATE_BOUNDS, villaTerrainGroundHeight, villaTerrainHeight } from '../src/villaEstateLayout.js';
import { PLAYER_RADIUS, moveVillaPlayer, villaRoomAt, villaSupportAt, type VillaCollider } from '../src/villaWorld.js';
import { advanceVillaDriving, createVillaDriving, villaCarSafeExit, villaDrivingPoseBlocked, villaVehicleGroundClear, VILLA_CAR_LIMITS } from '../src/villaDriving.js';
import { advanceVillaPickup, createVillaPickup, villaPickupPoseBlocked, villaPickupSafeExit, VILLA_PICKUP_LIMITS } from '../src/villaPickup.js';
import { advanceVillaSuv, createVillaSuv, villaSuvPoseBlocked, villaSuvSafeExit, VILLA_SUV_LIMITS } from '../src/villaSuv.js';
import { advanceVillaScooter, createVillaScooter, villaScooterPoseBlocked, villaScooterSafeExit, VILLA_SCOOTER_LIMITS } from '../src/villaScooter.js';
import { advanceVillaPark, createVillaParkRun, villaParkRoute, villaParkRouteClear, villaVehicleParked } from '../src/villaAutopilot.js';
import { createVillaEstateModel } from '../src/villaEstateModel.js';
import { createVillaActivities } from '../src/villaActivities.js';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { drawVillaMapPanel, villaDefaultMapFloor } from '../src/villaMapUi.js';
import { createVillaBathDoors } from '../src/villaBathDoors.js';
import { createVillaPets } from '../src/villaPets.js';
import { createCultivatedGround } from '../src/villaGardenFloor.js';
import { villaAirportMouthExcludesPlant } from '../src/villaAirportApproachMouth.js';

function dispose(root:THREE.Object3D) {
  const materials=new Set<THREE.Material>();root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m));}});
  const textures=new Set<THREE.Texture>();materials.forEach(m=>{Object.values(m).forEach(v=>{if(v instanceof THREE.Texture)textures.add(v);});m.dispose();});textures.forEach(t=>t.dispose());
}

describe('the internal road from the garage to the private apron',()=>{
  it('keeps the two kilometre strip and the hangar inaccessible to every road chassis',()=>{
    for(const [x,z] of [[133,40],[160,7],[160,60],[260,200],[310,260],[1800,260],[1050,112],[90,45]]){
      expect(villaAirportApproachContains(x,z)).toBe(false);
      for(const blocked of [villaDrivingPoseBlocked,villaPickupPoseBlocked,villaSuvPoseBlocked,villaScooterPoseBlocked])
        expect(blocked({x,z,yaw:0},[])).toBe(true);
      expect(villaSupportAt(x,z,0)).toBeNull();
    }
  });
  it('keeps the actual grade and road surface continuous across the east fence',()=>{
    const root=new THREE.Group(),road=addVillaAirportApproach(root);root.updateMatrixWorld(true);
    for(const s of stations){
      for(const side of [-2.9,0,2.9]){
        const p=villaApproachOffset(s,side),h=villaTerrainHeight(p.x,p.z);
        expect(villaAirportApproachContains(p.x,p.z)).toBe(true);
        expect(villaSupportAt(p.x,p.z,h)).toBeCloseTo(h,3);
        const top=new THREE.Raycaster(new THREE.Vector3(p.x,2,p.z),new THREE.Vector3(0,-1,0)).intersectObject(road,true)[0];
        expect(Math.abs(top.point.y-h)).toBeLessThan(.024);
      }
      if(s.x>=65&&s.x<89){
        expect(villaAirportApproachContains(s.x,10.3,.31)).toBe(false);
        expect(villaAirportApproachContains(s.x,10.3,.31,true)).toBe(true);
        expect(villaAirportApproachContains(s.x,16.8,0,true)).toBe(false);
        expect(villaAirportApproachEdgeDistance(s.x,18)).toBe(2);
      }
    }
    dispose(root);
  });
  it('allows an oblique crossing in either direction without opening the rest of the east fence',()=>{
    const root=new THREE.Group(),colliders=createVillaEstateModel(root).colliders;
    for(const yaw of [-1.52,1.54])for(let x=57;x<74;x+=.35){
      for(const blocked of [villaDrivingPoseBlocked,villaPickupPoseBlocked,villaSuvPoseBlocked,villaScooterPoseBlocked])
        expect(blocked({x,z:13+(x-62)*Math.cos(yaw),yaw},colliders)).toBe(false);
    }
    for(const z of [4,20,35,91])expect(villaVehicleGroundClear(63,z,1.7)).toBe(false);
    dispose(root);
  });
  it('walks from the garage to the drop-off and back through the real fence',()=>{
    const root=new THREE.Group(),colliders=createVillaEstateModel(root).colliders;
    let p={x:52,y:0,z:13};
    for(const [x,z] of [[113,13],[123,22],[113,13],[52,13]]){
      const a={...p},steps=Math.ceil(Math.hypot(x-a.x,z-a.z)/.16);
      for(let i=0;i<steps;i++)p=moveVillaPlayer(p,(x-a.x)/steps,(z-a.z)/steps,colliders);
      expect(Math.hypot(x-p.x,z-p.z)).toBeLessThan(.01);
    }
    dispose(root);
  });
  it('plots the actual route, landside destination and live position inside both desktop and phone overview frames',()=>{
    const position={x:75,z:13,y:.04};expect(villaDefaultMapFloor(position)).toBe(-1);
    const state={driving:createVillaDriving(),pickup:createVillaPickup(),suv:createVillaSuv(),scooter:createVillaScooter(),pets:createVillaPets(),bathDoors:createVillaBathDoors()};
    const min=outline[1];
    for(const [w,h,compact,zh] of [[1000,700,false,false],[300,260,true,true]] as const){
      const paths:number[][]=[],translations:number[][]=[],rects:number[][]=[],labels:string[]=[];
      const ctx=new Proxy({}, {get:(_,k)=>k==='rect'?(...n:number[])=>rects.push(n):k==='lineTo'?(...n:number[])=>paths.push(n):k==='translate'?(...n:number[])=>translations.push(n):k==='fillText'?(label:string)=>labels.push(label):()=>{}}) as CanvasRenderingContext2D;
      drawVillaMapPanel(ctx,w,h,{compact,zh,dark:false,scale:1,touchMode:compact,panel:{x:0,y:0,w,h},close:{x:w-44,y:4,w:40,h:40},tabs:[],mapFloor:-1,position,yaw:0,state});
      const [x,z,width,depth]=rects[0]!,scale=width/(overview.maxX-overview.minX),mx=(a:number)=>x+(a-overview.minX)*scale,mz=(a:number)=>z+(a-overview.minZ)*scale;
      expect(depth/(overview.maxZ-overview.minZ)).toBeCloseTo(scale,10);expect(translations.at(-1)).toEqual([mx(position.x),mz(position.z)]);
      expect(paths.some(p=>Math.hypot(p[0]!-mx(min.x),p[1]!-mz(min.z))<1e-7)).toBe(true);expect(labels).toContain(zh?'私人停机坪':'Private apron');
      const before=rects.length;expect(villaDefaultMapFloor(VILLA_BADMINTON.centre)).toBe(-1);
      drawVillaMapPanel(ctx,w,h,{compact,zh,dark:false,scale:1,touchMode:compact,panel:{x:0,y:0,w,h},close:{x:w-44,y:4,w:40,h:40},tabs:[],mapFloor:-1,position:VILLA_BADMINTON.centre,yaw:0,state});
      expect(rects[before]![3]/236).toBeGreaterThan(scale);expect(labels).toContain(zh?'室内羽毛球馆':'Badminton hall');
    }
  });
  it('retains home-chart scale and one ink buffer per dashboard; the live EV cursor stays on its regional glass',()=>{
    const root=new THREE.Group(),ev=createVillaVehicle(root),suv=createVillaSuvModel(root);
    const charts:THREE.Mesh<THREE.BufferGeometry>[]=[];root.traverse(o=>{if(o.userData.kind==='navigation-chart')charts.push(o as THREE.Mesh<THREE.BufferGeometry>);});
    expect(charts).toHaveLength(2);
    const update=(x:number,z:number)=>{ev.update(0,{...createVillaActivities(),driving:{...createVillaDriving(),x,z}});suv.update(0,{suv:{...createVillaSuv(),x,z}});};
    try {
      const home=charts.map(c=>c.geometry.drawRange.count),buffers=charts.map(c=>c.geometry.getAttribute('position') as THREE.BufferAttribute),cursor=root.getObjectByName('estate-position-on-glass')!;
      const versions=buffers.map(p=>p.version);update(14,120);expect(buffers.map(p=>p.version)).toEqual(versions);
      update(head.x,head.z);for(const [i,c] of charts.entries()){expect(c.geometry.getAttribute('position')).toBe(buffers[i]);expect(c.geometry.drawRange.start).toBe(home[i]);expect(c.geometry.drawRange.count).toBeGreaterThan(40);expect(c.geometry.drawRange.count).toBeLessThan(300);}
      const scale=Math.min((.446-.017)/(overview.maxX-overview.minX),(.209-.013)/(overview.maxZ-overview.minZ));
      expect(cursor.matrix.elements[12]).toBeCloseTo(.004+((overview.maxX+overview.minX)/2-head.x)*scale,9);
      expect(cursor.matrix.elements[13]).toBeCloseTo(.925+((overview.maxZ+overview.minZ)/2-head.z)*scale,9);expect(cursor.children[0]!.rotation.z).toBeCloseTo(Math.PI,9);
      const outside=buffers.map(p=>p.version);update(53,195);expect(buffers.map(p=>p.version)).toEqual(outside);
      update(14,120);expect(charts.map(c=>c.geometry.drawRange.count)).toEqual(home);
    } finally {dispose(root);}
  });
  const cars = [
    { id: 'car', user: 'driving', create: createVillaDriving, advance: advanceVillaDriving, limits: VILLA_CAR_LIMITS, exit: villaCarSafeExit, blocked: villaDrivingPoseBlocked },
    { id: 'pickup', user: 'pickup', create: createVillaPickup, advance: advanceVillaPickup, limits: VILLA_PICKUP_LIMITS, exit: villaPickupSafeExit, blocked: villaPickupPoseBlocked },
    { id: 'suv', user: 'suv', create: createVillaSuv, advance: advanceVillaSuv, limits: VILLA_SUV_LIMITS, exit: villaSuvSafeExit, blocked: villaSuvPoseBlocked },
  ] as const;
  const vehicles = [
    ...cars,
    ...(['roadster','cabriolet'] as const).map(id=>{
      const car=VILLA_ROAD_SPECS[id];
      return { id, user:id, create:car.create, advance:car.advance, limits:car.limits, exit:car.safeExit };
    }),
    { id: 'scooter', user: 'scooter', create: createVillaScooter, advance: advanceVillaScooter, limits: VILLA_SCOOTER_LIMITS, exit: villaScooterSafeExit },
  ] as const;
  const dt = 1 / 30, house = { x: 0, z: 0 };
  const path=[...stations,...DRIVE_LOOP,...stations.slice(0,37).reverse()],dropAt=stations.length+18;

  it.each(vehicles)('$id turns through the private drop-off and returns on the internal road', p => {
    const gateRig = createVillaSouthGate(new THREE.Group());
    try {
      const state = { ...p.create(), ...path[0]!, yaw: Math.PI/2 }, users = { [p.user]: state };
      let i = 1, madeDropoff = false;
      gateRig.update(0, house, {}, 0);
      for (let step = 1; step < 15000 && i < path.length && !state.contact; step++) {
        gateRig.update(step * dt, house, users, 0);
        let q = path[i]!;
        while (Math.hypot(state.x - q.x, state.z - q.z) < 3.0) {
          if (++i === path.length) break;
          q = path[i]!;
        }
        if (i === path.length) break;
        const dx = q.x - state.x, dz = q.z - state.z, right = dx * Math.cos(state.yaw) - dz * Math.sin(state.yaw);
        const curvature = 2 * right / (dx * dx + dz * dz);
        const tune = VILLA_HANDLING[p.id === 'car' ? 'sedan' : p.id === 'scooter' ? 'motorcycle' : p.id];
        const steer = -Math.atan(p.limits.wheelbase * curvature) / villaManualSteerLimit(state.speed,p.limits,tune);
        const stopping = !madeDropoff && i >= dropAt, pace = state.x > 90 && state.x < head.x - 100 ? 9.5 : 3.6;
        p.advance(state, { throttle: state.speed < pace ? .8 : 0, steer, brake: stopping }, dt, gateRig.colliders);
        if (stopping && state.speed === 0) {
          const exit = p.exit(state, gateRig.colliders);
          expect(exit).not.toBeNull();
          expect(villaSupportAt(exit!.x, exit!.z, exit!.y)).toBe(exit!.y);
          madeDropoff = true;
        }
      }
      expect({ vehicle: p.user, contacts: state.collisions, i, madeDropoff }, `${p.user} @${state.x},${state.z}`)
        .toEqual({ vehicle: p.user, contacts: 0, i: path.length, madeDropoff: true });
      expect(state.distance).toBeGreaterThan(125);
      expect(state.x).toBeLessThan(64);
      if (process.env.VILLA_AIRPORT_AUDIT) console.info('manual road return', p.user, { distance: state.distance, contacts: state.collisions });
    } finally { dispose(gateRig.root); }
  });

  describe('physical return from the apron with the closed south gate', () => {
    // Only the fixed estate is shared. Each journey starts with its own gate and clock.
    let obstacles: readonly VillaCollider[];
    beforeAll(() => {
      const root = new THREE.Group();
      obstacles = createVillaEstateModel(root).colliders;
      return () => dispose(root);
    });

    it.each(cars)('$id auto-parks without replacing the estate paths', profile => {
      const powered = createVillaSouthGate(new THREE.Group());
      try {
        const state = { ...profile.create(), x: head.x + 9, z: head.z, yaw: 0 };
        const users = { [profile.user]: state }, run = createVillaParkRun();
        run.active = true; run.points = villaParkRoute(profile.id, state);
        const live = [...obstacles, ...powered.colliders], survey = live.filter(o => !isVillaPoweredGateLeaf(o));
        powered.update(0, house, {}, 0);
        expect(villaParkRouteClear(run.points, pose => profile.blocked(pose, live))).toBe(true);
        expect(villaParkRouteClear(run.points, pose => profile.blocked(pose, survey))).toBe(true);
        let crossed = false, arrived = false, maxStep = 0;
        for (let i = 0; i < (300 + 900 / 3) / dt && !arrived && !run.failed; i++) {
          const { x, z } = state, control = advanceVillaPark(profile.id, state, state.speed, profile.limits, run, dt);
          powered.update(i * dt, house, users, 0);
          profile.advance(state, control.input, dt, live);
          maxStep = Math.max(maxStep, Math.hypot(state.x - x, state.z - z));
          crossed ||= x>62 && state.x<=62 && Math.abs(state.z-13)<1;
          arrived = control.arrived;
        }
        expect({ id: profile.id, failed: run.failed, collisions: state.collisions, crossed, arrived }, `stopped at ${state.x}, ${state.z}`)
          .toEqual({ id: profile.id, failed: '', collisions: 0, crossed: true, arrived: true });
        expect(maxStep).toBeLessThan(4.7 * dt);
        expect(villaVehicleParked(profile.id, state)).toBe(true);
        expect(state.distance).toBeGreaterThan(95);
        if (process.env.VILLA_AIRPORT_AUDIT) console.info('physical garage return', profile.id, { distance: state.distance, seconds: run.elapsed, contacts: state.collisions, maxStep });
      } finally { dispose(powered.root); }
    });
  });
});
