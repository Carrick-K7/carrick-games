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

describe('one surveyed airport approach and its public turning head',()=>{
  it('mounts a single finite textured batch; its first sealed road touches the old loop and its last stone stops before the actual terminal',()=>{
    const parent=new THREE.Group(),root=addVillaAirportApproach(parent),mesh=root.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    expect(parent.getObjectByName('villa-airport-approach')).toBe(root);expect(root.children).toHaveLength(1);
    const p=mesh.geometry.getAttribute('position');expect(p.count).toBeLessThan(6500);
    let mouth=0, headEdge=0;
    for(let i=0;i<p.count;i++) {const x=p.getX(i),y=p.getY(i),z=p.getZ(i);expect(Number.isFinite(x+y+z)).toBe(true);
      if(z>148&&z<155.5&&Math.abs(x-gate.x)<11.2)mouth++;
      if(Math.abs(x-head.x)<10&&z<66&&y>=VILLA_AIRFIELD.benchY)headEdge++;
      if(x>95) {expect(z).toBeGreaterThan(VILLA_AIRFIELD.terminal.z+VILLA_AIRFIELD.terminal.depth/2);expect(x).toBeLessThan(VILLA_AIRFIELD.runway.minX);}
    }
    expect(mouth).toBeGreaterThan(25);expect(headEdge).toBeGreaterThan(12);expect(mesh.geometry.index).not.toBeNull();
    mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose();
  });
  it('withholds actual grass blades from the flared junction, not the lawn on either side of it',()=>{
    const parent=new THREE.Group(),turf=createCultivatedGround(parent,new THREE.MeshStandardMaterial()),pavement=addVillaAirportApproach(parent);
    const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));let poking=0,nearby=0;
    try {
      turf.traverse(o=>{if(!(o instanceof THREE.Mesh)||o.material.name!=='rooted-verge-blades')return;const p=o.geometry.getAttribute('position'),drawn=new Set<number>(o.geometry.index!.array);
        for(const i of drawn){const x=p.getX(i),z=p.getZ(i),y=p.getY(i);if(z<148||z>162||Math.abs(x-gate.x)>16)continue;nearby++;
          if(y<villaTerrainGroundHeight(x,z)+.045)continue;ray.ray.origin.set(x,4,z);const hit=ray.intersectObject(pavement,true)[0];
          if(hit&&hit.point.y>villaTerrainGroundHeight(x,z)+.04&&y>hit.point.y+.002)poking++;
        }});
      expect(poking).toBe(0);expect(nearby).toBeGreaterThan(0);expect(villaAirportMouthExcludesPlant(14,157)).toBe(true);
      expect(villaAirportMouthExcludesPlant(4.6,159)).toBe(false);expect(villaAirportMouthExcludesPlant(23.4,159)).toBe(false);
    }finally{dispose(parent);}
  });
  it('holds the old gate plane, a continuous modest grade and a level landside arrival',()=>{
    const y=(p:{x:number;z:number})=>villaAirportRoadbedHeight(p.x,p.z,villaTerrainGroundHeight);
    const g=stations.find(p=>p.z===gate.z)!;expect(g.x).toBe(gate.x);expect(g.nx).toBe(1);expect(g.nz).toBeCloseTo(0);expect(g.half*2).toBe(10.2);
    for(const o of [-gate.clearHalf,0,gate.clearHalf]){const p=villaApproachOffset(g,o);expect(y(p)).toBe(villaTerrainGroundHeight(p.x,p.z));}
    for(let i=1;i<stations.length;i++)for(const fraction of [-1,0,1]){const a=villaApproachOffset(stations[i-1]!,stations[i-1]!.half*fraction),b=villaApproachOffset(stations[i]!,stations[i]!.half*fraction);
      expect(Math.abs(y(b)-y(a))/Math.hypot(b.x-a.x,b.z-a.z)).toBeLessThan(.085);}
    expect(y(head)).toBe(VILLA_AIRFIELD.pavementY);expect(stations.at(-1)!.s).toBeGreaterThan(1080);expect(stations.at(-1)!.s).toBeLessThan(1140);
    expect(outline.every(p=>p.x<VILLA_AIRFIELD.runway.minX&&p.z>63.2)).toBe(true);
  });
  it('rejects the rest of the world, airside and under-building ground for every chassis and the standing walker',()=>{
    for(const [x,z] of [[75,133],[14,195],[65,110],[-12,170],[head.x,63.2],[head.x,59],[head.x,54],[villaAirfieldX(101.4),9.4],[villaAirfieldX(102),-54],[villaAirfieldX(134),40],[villaAirfieldX(140),0],[6.6,163],[110,75]]) {
      const pose={x,z,yaw:0},y=villaTerrainHeight(x,z);
      expect(villaAirportApproachContains(x,z,0,true)).toBe(false);expect(villaSupportAt(x,z,y)).toBeNull();
      for(const blocked of [villaDrivingPoseBlocked,villaPickupPoseBlocked,villaSuvPoseBlocked,villaScooterPoseBlocked])expect(blocked(pose,[])).toBe(true);
    }
    expect(villaSupportAt(head.x,75,10)).toBeNull();
    const from={x:head.x,z:70,y:villaTerrainHeight(head.x,70)},stopped=moveVillaPlayer(from,0,-15,[]);
    expect(stopped.z).toBeGreaterThan(63.2+PLAYER_RADIUS);expect(stopped.z).toBeLessThan(64.1);
    expect(villaRoomAt(stopped).id).toBe('airport-terminal');
    expect(villaSupportAt(-17,50,villaTerrainGroundHeight(-17,50))).not.toBeNull();
  });
  it('walks both ways around the terminal to a private boarding spot without opening the apron to cars or feet',()=>{
    let person={x:head.x,z:head.z,y:VILLA_AIRFIELD.pavementY};
    const path=[head,...VILLA_PRIVATE_WALK];
    for(const q of [...path,...path.slice(0,-1).reverse()]){
      person=moveVillaPlayer(person,q.x-person.x,q.z-person.z,[]);
      expect(Math.hypot(person.x-q.x,person.z-q.z)).toBeLessThan(.00001);expect(person.y).toBeCloseTo(VILLA_AIRFIELD.pavementY,4);
      if(villaPrivateWalkContains(q.x,q.z,PLAYER_RADIUS)&&!villaAirportApproachContains(q.x,q.z)){
        expect(villaRoomAt(person).id).toBe('private-stand');
        for(const blocked of [villaDrivingPoseBlocked,villaPickupPoseBlocked,villaSuvPoseBlocked,villaScooterPoseBlocked])expect(blocked({...q,yaw:0},[])).toBe(true);
      }
    }
    // The promenade is bounded: it runs north to south, so a walker cannot stray sideways off the painted strip, in either direction.
    const mid={x:(VILLA_PRIVATE_PROMENADE.minX+VILLA_PRIVATE_PROMENADE.maxX)/2,z:(VILLA_PRIVATE_PROMENADE.minZ+VILLA_PRIVATE_PROMENADE.maxZ)/2,y:person.y};
    for(const side of [-1,1]){const stray=moveVillaPlayer(mid,side*8,0,[]);
      expect(Math.abs(stray.x-mid.x)).toBeLessThan(VILLA_PRIVATE_WALK_HALF+.01);
      expect(Math.abs(stray.x-mid.x)).toBeGreaterThan(1);}
    expect(villaSupportAt(VILLA_AIRFIELD.privateStand.x,VILLA_AIRFIELD.privateStand.z,person.y)).toBeNull();
  });
  it('does not catch an oblique front bumper on the estate/road seam in either direction (native steering repro)',()=>{
    const x=10.5515447846,z=159.6837003774,yaw=-.3688983933,rig=createVillaSouthGate(new THREE.Group());
    try {rig.update(0,{x,z},{driving:{x,z}},0);expect(rig.openFraction).toBe(1);
      // Only the top cap of this standing footprint needs the gravel shoulder.
      expect(villaVehicleGroundClear(8.4,161.82,1.75,PLAYER_RADIUS)).toBe(true);
      expect(villaVehicleGroundClear(8.32,161.82,1.75,PLAYER_RADIUS)).toBe(false);
      for(const heading of [yaw,yaw+Math.PI]) {
        for(const dz of [-.05,0,.001,.1,.3])expect(villaDrivingPoseBlocked({x,z:z+dz,yaw:heading},rig.colliders)).toBe(false);
        // Farther on with this steering angle, a real front corner WOULD leave the paved parcel.
        for(const [dx,dz] of [[0,.45],[-.35,.35]])expect(villaDrivingPoseBlocked({x:x+dx,z:z+dz,yaw:heading},[])).toBe(true);
      }
    }finally{dispose(rig.root);}
  });
  it('supports both full lanes continuously including all four chassis corners, a full pickup U-turn and passenger exits',()=>{
    const checks=[villaDrivingPoseBlocked,villaPickupPoseBlocked,villaSuvPoseBlocked,villaScooterPoseBlocked];
    for(const p of stations)for(const side of [-1,1]) {
      const lane=villaApproachOffset(p,side*2.45),pose={...lane,yaw:Math.atan2(-p.nz,p.nx)+(side<0?0:Math.PI)};
      for(const blocked of checks)expect(blocked(pose,[]),`illegal lane at ${p.s}, ${side}`).toBe(false);
      expect(villaSupportAt(pose.x,pose.z,villaTerrainHeight(pose.x,pose.z))).not.toBeNull();
    }
    // Arrive northbound on the east side, arc across the terminal face and
    // return southbound on the west. R=6.7 exceeds even the pickup's full-lock minimum.
    for(let i=0;i<=64;i++) {const a=Math.PI*i/64,pose={x:head.x+6.7*Math.cos(a),z:head.z-6.7*Math.sin(a),yaw:Math.PI+a};
      for(const blocked of checks)expect(blocked(pose,[])).toBe(false);}
    for(const exit of [villaCarSafeExit,villaPickupSafeExit,villaSuvSafeExit,villaScooterSafeExit]) {
      for(const pose of [{x:head.x+2.3,z:head.z,yaw:Math.PI},{x:head.x,z:head.z-6.7,yaw:-Math.PI/2}]) {
        const standing=exit(pose,[]);expect(standing).not.toBeNull();expect(villaSupportAt(standing!.x,standing!.z,standing!.y)).toBe(standing!.y);
      }
    }
    const outside={...createVillaScooter(),x:head.x,z:111,yaw:0};
    // Five metres east of the turning head is the apron service road now, and
    // the road is a legal standing place; the grass beyond its east edge is not.
    const serviceX=(VILLA_APRON_SERVICE_ROAD.minX+VILLA_APRON_SERVICE_ROAD.maxX)/2;
    expect(villaScooterPoseBlocked({...outside,x:serviceX},[])).toBe(false);
    expect(villaScooterPoseBlocked({...outside,x:VILLA_APRON_SERVICE_ROAD.maxX+2},[])).toBe(true);
  });
  it('walks a shoulder from the original lawn to the terminal and back through the actual moving gate',()=>{
    const rig=createVillaSouthGate(new THREE.Group()),path=stations.map(p=>villaApproachOffset(p,p.half+.25)),first=path[0]!;
    let walker={...first,y:villaTerrainHeight(first.x,first.z)},clock=0,distance=0;
    try{rig.update(0,walker,{},0);
      for(const goal of [...path.slice(1),...path.slice(0,-1).reverse()]){
        const start=walker,n=Math.ceil(Math.hypot(goal.x-start.x,goal.z-start.z)/.3),dx=(goal.x-start.x)/n,dz=(goal.z-start.z)/n;
        for(let i=0;i<n;i++){
          clock+=Math.hypot(dx,dz)/2;rig.update(clock,walker,{},0);const next=moveVillaPlayer(walker,dx,dz,rig.colliders);distance+=Math.hypot(next.x-walker.x,next.z-walker.z);walker=next;
        }
        expect(Math.hypot(goal.x-walker.x,goal.z-walker.z)).toBeLessThan(.00002);
      }
      expect(distance).toBeGreaterThan(2180);
    }finally{dispose(rig.root);}
  });
  it('plots the actual route, landside destination and live position inside both desktop and phone overview frames',()=>{
    const position={x:head.x,z:head.z,y:.84};expect(villaDefaultMapFloor(position)).toBe(-1);
    const state={driving:createVillaDriving(),pickup:createVillaPickup(),suv:createVillaSuv(),scooter:createVillaScooter(),pets:createVillaPets(),bathDoors:createVillaBathDoors()};
    const min=outline.reduce((a,b)=>a.z<b.z?a:b);
    for(const [w,h,compact,zh] of [[1000,700,false,false],[300,260,true,true]] as const){
      const paths:number[][]=[],translations:number[][]=[],rects:number[][]=[],labels:string[]=[];
      const ctx=new Proxy({}, {get:(_,k)=>k==='rect'?(...n:number[])=>rects.push(n):k==='lineTo'?(...n:number[])=>paths.push(n):k==='translate'?(...n:number[])=>translations.push(n):k==='fillText'?(label:string)=>labels.push(label):()=>{}}) as CanvasRenderingContext2D;
      drawVillaMapPanel(ctx,w,h,{compact,zh,dark:false,scale:1,touchMode:compact,panel:{x:0,y:0,w,h},close:{x:w-44,y:4,w:40,h:40},tabs:[],mapFloor:-1,position,yaw:0,state});
      const [x,z,width,depth]=rects[0]!,scale=width/(overview.maxX-overview.minX),mx=(a:number)=>x+(a-overview.minX)*scale,mz=(a:number)=>z+(a-overview.minZ)*scale;
      expect(depth/(overview.maxZ-overview.minZ)).toBeCloseTo(scale,10);expect(translations.at(-1)).toEqual([mx(position.x),mz(position.z)]);
      expect(paths.some(p=>Math.hypot(p[0]!-mx(min.x),p[1]!-mz(min.z))<1e-7)).toBe(true);expect(labels).toContain(zh?'机场航站楼':'Airport terminal');
      const before=rects.length;expect(villaDefaultMapFloor(VILLA_BADMINTON.centre)).toBe(-1);
      drawVillaMapPanel(ctx,w,h,{compact,zh,dark:false,scale:1,touchMode:compact,panel:{x:0,y:0,w,h},close:{x:w-44,y:4,w:40,h:40},tabs:[],mapFloor:-1,position:VILLA_BADMINTON.centre,yaw:0,state});
      expect(rects[before]![3]/236).toBeGreaterThan(scale*2.5);expect(labels).toContain(zh?'室内羽毛球馆':'Badminton hall');
    }
  });
  it('puts tyre patches and ambient contact on actual rendered throat, rolling asphalt and forecourt triangles',()=>{
    const root=new THREE.Group(),ev=createVillaVehicle(root),paving=addVillaAirportApproach(root); // Same late mount as the game.
    const asphalt=(x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,villaTerrainHeight(x,z)+5,z),new THREE.Vector3(0,-1,0)).intersectObject(paving,true)[0]!.point.y;
    const wheels:THREE.Mesh[]=[];root.traverse(o=>{if(o instanceof THREE.Mesh&&o.geometry.morphAttributes.position?.length&&o.material.name.startsWith('vulcanised-'))wheels.push(o);});
    const contact=root.getObjectByName('villa-vehicle/moving-contact') as THREE.Mesh;
    try {
      expect(wheels).toHaveLength(4);
      const mid=stations[Math.floor(stations.length*.54)]!;
      for(const [x,z,yaw] of [[14,157,0],[53,195,Math.PI/2],[mid.x,mid.z,Math.atan2(-mid.nz,mid.nx)],[head.x,75,Math.PI]]){
        ev.update(0,{...createVillaActivities(),driving:{...createVillaDriving(),x,z,yaw}});root.updateMatrixWorld(true);
        const shadow=contact.geometry.getAttribute('position'),v=new THREE.Vector3();
        for(const i of [11,13,21,22,23,31,33]){v.fromBufferAttribute(shadow,i).applyMatrix4(contact.matrixWorld);
          expect(Math.abs(v.y-asphalt(v.x,v.z)-.004)).toBeLessThan(.0001);}
        for(const skin of wheels){const p=skin.geometry.getAttribute('position');let low=-1;
          for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))<.0001&&Math.abs(p.getZ(i))<.0001&&p.getY(i)<-.2){low=i;break;}
          expect(low).toBeGreaterThanOrEqual(0);skin.getVertexPosition(low,v).applyMatrix4(skin.matrixWorld);
          expect(Math.abs(v.y-asphalt(v.x,v.z))).toBeLessThan(.002);}
      }
    }finally{dispose(root);}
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
  it('indexes the polygon honestly, including its taper, exact point/radius erosion and long-horizon landscape survey',()=>{
    const brute=(x:number,z:number)=>{let inside=false,d2=Infinity;
      for(let i=0;i<outline.length;i++){const a=outline[i]!,b=outline[(i+1)%outline.length]!,dx=b.x-a.x,dz=b.z-a.z;
        if((a.z>z)!==(b.z>z)&&x<a.x+(z-a.z)*dx/dz)inside=!inside;
        const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));d2=Math.min(d2,(x-a.x-t*dx)**2+(z-a.z-t*dz)**2);}
      return (inside?-1:1)*Math.sqrt(d2);};
    // Dense seam/head sweeps plus probes across the full interurban alignment.
    const xs=[...Array.from({length:47},(_,i)=>-17.19+3.51*i),...Array.from({length:54},(_,i)=>156.71+17.31*i),...Array.from({length:23},(_,i)=>head.x-39.29+3.51*i)];
    for(const x of xs)for(let z=35.2;z<239;z+=3.63) {
      const d=brute(x,z);expect(villaAirportApproachContains(x,z)).toBe(d<=0);expect(villaAirportApproachContains(x,z,1.3)).toBe(d<=-1.3);
      for(const horizon of [20,65]) {const actual=villaAirportApproachEdgeDistance(x,z,horizon);if(d<=horizon)expect(actual).toBeCloseTo(d,10);else expect(actual).toBe(Infinity);}
    }
  });

  const cars = [
    { id: 'car', user: 'driving', create: createVillaDriving, advance: advanceVillaDriving, limits: VILLA_CAR_LIMITS, exit: villaCarSafeExit, blocked: villaDrivingPoseBlocked },
    { id: 'pickup', user: 'pickup', create: createVillaPickup, advance: advanceVillaPickup, limits: VILLA_PICKUP_LIMITS, exit: villaPickupSafeExit, blocked: villaPickupPoseBlocked },
    { id: 'suv', user: 'suv', create: createVillaSuv, advance: advanceVillaSuv, limits: VILLA_SUV_LIMITS, exit: villaSuvSafeExit, blocked: villaSuvPoseBlocked },
  ] as const;
  const vehicles = [
    ...cars,
    { id: 'scooter', user: 'scooter', create: createVillaScooter, advance: advanceVillaScooter, limits: VILLA_SCOOTER_LIMITS, exit: villaScooterSafeExit },
  ] as const;
  const dt = 1 / 30, house = { x: 0, z: 0 };
  const lane = (side: number) => stations.map(p => {
    const u = Math.max(0, Math.min(1, (97 - p.z) / 22));
    return villaApproachOffset(p, side * (2.45 + 4.25 * u * u * (3 - 2 * u)));
  });
  const sweep = Array.from({ length: 31 }, (_, i) => {
    const a = Math.PI * (i + 1) / 32;
    return { x: head.x + 6.7 * Math.cos(a), z: head.z - 6.7 * Math.sin(a) };
  });
  const path = [...lane(-1), ...sweep, ...lane(1).reverse()], dropAt = stations.length + 15;

  it.each(vehicles)('$id drives from the old loop, turns at the terminal and returns in the other lane through live gate leaves', p => {
    const gateRig = createVillaSouthGate(new THREE.Group());
    try {
      const state = { ...p.create(), ...path[0]!, yaw: 0 }, users = { [p.user]: state };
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
        const curvature = 2 * right / (dx * dx + dz * dz), scooterFactor = p.id === 'scooter' ? 1 + Math.abs(state.speed) * .13 : 1;
        const steer = -Math.atan(p.limits.wheelbase * curvature * scooterFactor) / p.limits.maxSteer;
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
      expect(state.distance).toBeGreaterThan(2160);
      expect(state.z).toBeLessThan(155);
      if (process.env.VILLA_AIRPORT_AUDIT) console.info('manual road return', p.user, { distance: state.distance, contacts: state.collisions });
    } finally { dispose(gateRig.root); }
  });

  describe('physical return from the terminal via the gate', () => {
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
        const state = { ...profile.create(), x: head.x + 2, z: head.z, yaw: profile.id === 'suv' ? 0 : Math.PI };
        const users = { [profile.user]: state }, run = createVillaParkRun();
        run.active = true; run.points = villaParkRoute(profile.id, state);
        const live = [...obstacles, ...powered.colliders], survey = live.filter(o => !isVillaPoweredGateLeaf(o));
        powered.update(0, house, {}, 0);
        expect(villaParkRouteClear(run.points, pose => profile.blocked(pose, live))).toBe(false);
        expect(villaParkRouteClear(run.points, pose => profile.blocked(pose, survey))).toBe(true);
        let crossed = false, arrived = false, maxStep = 0;
        for (let i = 0; i < (300 + 900 / 3) / dt && !arrived && !run.failed; i++) {
          const { x, z } = state, control = advanceVillaPark(profile.id, state, state.speed, profile.limits, run, dt);
          powered.update(i * dt, house, users, 0);
          profile.advance(state, control.input, dt, live);
          maxStep = Math.max(maxStep, Math.hypot(state.x - x, state.z - z));
          crossed ||= z > VILLA_ESTATE_BOUNDS.maxZ && state.z <= VILLA_ESTATE_BOUNDS.maxZ && Math.abs(state.x - gate.x) < 4;
          arrived = control.arrived;
        }
        expect({ id: profile.id, failed: run.failed, collisions: state.collisions, crossed, arrived }, `stopped at ${state.x}, ${state.z}`)
          .toEqual({ id: profile.id, failed: '', collisions: 0, crossed: true, arrived: true });
        expect(maxStep).toBeLessThan(4.7 * dt);
        expect(villaVehicleParked(profile.id, state)).toBe(true);
        expect(state.distance).toBeGreaterThan(1100);
        if (process.env.VILLA_AIRPORT_AUDIT) console.info('physical garage return', profile.id, { distance: state.distance, seconds: run.elapsed, contacts: state.collisions, maxStep });
      } finally { dispose(powered.root); }
    });
  });
});
