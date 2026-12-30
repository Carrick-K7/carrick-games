import * as THREE from 'three';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { VILLA_CAR, VILLA_SNOOKER } from '../src/villaActivities.js';
import { VILLA_BADMINTON } from '../src/villaBadmintonLayout.js';
import { VILLA_ELEVATOR } from '../src/villaElevator.js';
import { VILLA_GARAGE_EXTENT as G, VILLA_PICKUP, VILLA_SUV } from '../src/villaEstateLayout.js';
import { createVillaEstateModel } from '../src/villaEstateModel.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { createVillaGaming } from '../src/villaGaming.js';
import { VILLA_PET_REST_BOXES, VILLA_PET_REST_SPOTS } from '../src/villaPetRoutine.js';
import { addVillaPetRestPlaces } from '../src/villaPetRestPlaces.js';
import { createVillaPets } from '../src/villaPets.js';
import { VACUUM_SPEED, VillaVacuumMachine } from '../src/villaVacuum.js';
import { VACUUM_BODY as B, VACUUM_CLEARANCE as R, VACUUM_DOCK as D, VillaVacuumFloor, vacuumRampY, vacuumTouchesBox } from '../src/villaVacuumFloor.js';
import { VACUUM_BANDS, VACUUM_LANE, VillaVacuumRoute, vacuumRoom } from '../src/villaVacuumRoute.js';
import { POOL, STAIR_HOLE, VILLA_OPENING_SCHEDULE, VILLA_ROOMS, VILLA_WALL_COLLIDERS, villaRoomAt, type VillaCollider } from '../src/villaWorld.js';
import { vacuumMeshWitness, vacuumRampWitness } from './villaVacuumSection.js';

const scene=new THREE.Scene(),farAway={x:-33,y:0,z:18},base={evening:false,fireplace:true,gaming:true,fedUntil:0};
const parked=[VILLA_CAR.body,VILLA_PICKUP.body,VILLA_SUV.body];
const rooms=['snooker','gaming','east-lounge','garage','cinema','gym','utility','tea-room','kitchen','living','gallery'].sort();
let furniture:ReturnType<typeof furnishVilla>,fixed:THREE.Object3D[],stock:THREE.Object3D[];
beforeFurnishedScene('Vacuum', ()=>{
  const gradient={addColorStop(){}},paint=new Proxy({}, {get:(_,k)=>k==='measureText'?()=>({width:30}):k==='createLinearGradient'||k==='createRadialGradient'?()=>gradient:()=>undefined,set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>paint})});
  try {
    furniture=furnishVilla(scene);createVillaGaming(scene);createVillaEstateModel(scene);addVillaPetRestPlaces(scene,new THREE.MeshStandardMaterial());
  }finally{vi.unstubAllGlobals();}
  fixed=['villaGaming','garage-maintenance-equipment','garage-charging-pedestal'].map(name=>scene.getObjectByName(name)!);
  const beforeBind=performance.now();furniture.bindVacuumWorld({fixed,live:parked});
  if(process.env.CG_VACUUM_TRACE)console.info('1F static graph + external equipment bind (CPU ms):',Math.round(performance.now()-beforeBind));
  stock=[...fixed,...['villa-snooker-table','villa-tea-bar','tea-room/display-wall',
    ...['master','guest'].flatMap(room=>['cover','felt','oak','walnut','brass','linen'].map(k=>'joinery/bed-'+room+'-'+k)),
    ...['dining','upper'].flatMap(tier=>['cover','felt','oak','walnut','ferrule'].map(finish=>'joinery/seats-'+tier+'-'+finish)),
    'salon/table-oak','salon/table-walnut','salon/table-satin','salon/table-pad','Kitchen/fridge-freezer','Villa pet rest furniture/living','Villa pet rest furniture/garage'].map(n=>scene.getObjectByName(n)!),...scene.getObjectsByProperty('name','Batched villa details')];
  scene.updateMatrixWorld(true);
});
afterAll(()=>{
  const g=new Set<THREE.BufferGeometry>(),m=new Set<THREE.Material>(),t=new Set<THREE.Texture>();
  scene.traverse(o=>{if(o instanceof THREE.Mesh){g.add(o.geometry);for(const mat of Array.isArray(o.material)?o.material:[o.material])m.add(mat);}});
  for(const mat of m){for(const v of Object.values(mat))if(v instanceof THREE.Texture)t.add(v);mat.dispose();}for(const v of t)v.dispose();for(const v of g)v.dispose();scene.clear();
});

it('mates the actual underside lugs to both dock buttons, with tyres supported by the original ramp',()=>{
  const robot=scene.getObjectByName('robot-vacuum')!,brush=scene.getObjectByName('vacuum/side-brush')!,lugs=scene.getObjectByName('vacuum/charging-contacts')!,pads=scene.getObjectByName('vacuum/dock-contacts')!;
  expect(robot.position.y).toBeCloseTo(vacuumRampY(D.z),6);expect(brush.position.toArray()).toEqual([B.brushX,.007,B.brushZ]);
  expect(furniture.vacuumProbe()).toMatchObject({phase:'charging',dock:{contact:true},brushRunning:false,distance:0});
  const ray=(x:number,y:number,z:number,dir:number,objs:THREE.Object3D[])=>new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(0,dir,0),0,.18).intersectObjects(objs,true)[0]!.point.y;
  const fixedDock=scene.getObjectsByProperty('name','Batched villa details');
  for(const side of [-1,1]){
    const x=pads.position.x+side*D.lugX,z=pads.position.z;
    expect(ray(x,0,z,1,[lugs])).toBeCloseTo(ray(x,.11,z,-1,fixedDock),5);
    const wx=robot.position.x+side*.119,wz=robot.position.z-.024;
    expect(ray(wx,-.02,wz,1,[robot])).toBeCloseTo(ray(wx,.12,wz,-1,fixedDock),3);
  }
  // Measure the intrinsic chassis normal, not the world AABB of a tilted machine.
  const chassis=scene.getObjectByName('vacuum/body')!,local=new THREE.Box3(),v=new THREE.Vector3();
  chassis.traverse(o=>{if(o instanceof THREE.Mesh){const p=o.geometry.getAttribute('position');for(let i=0;i<p.count;i++)local.expandByPoint(v.fromBufferAttribute(p,i));}});
  expect(local.max.y).toBeCloseTo(B.height,4);expect(B.tipRadius).toBeGreaterThan(B.radius);
});

it('rolls the actual tyres and nose caster over the ramp without burying the rear brush, front pickups or belly; only an explicit new game resets it',()=>{
  const robot=scene.getObjectByName('robot-vacuum')!,shape=vacuumRampWitness(scene.getObjectsByProperty('name','Batched villa details'));
  const points:{mesh:THREE.Mesh;v:THREE.Vector3}[]=[];robot.traverse(o=>{if(o instanceof THREE.Mesh){const seen=new Set<string>(),p=o.geometry.getAttribute('position');
    for(let i=0;i<p.count;i++){const v=new THREE.Vector3().fromBufferAttribute(p,i),k=v.toArray().join('/');if(!seen.has(k)){seen.add(k);points.push({v,mesh:o});}}}});
  const witness=new THREE.Vector3(),obstacle=furniture.vacuumObstacle;
  let pitch=0,worst=0,source='',closestCaster=0,maxWheel=0;
  for(let i=0;i<=150;i++){
    furniture.update(i*.04,base,farAway);robot.updateWorldMatrix(true,true);pitch=Math.max(pitch,-robot.rotation.x);
    let caster=Infinity,wheel=Infinity;
    for(const pt of points){witness.copy(pt.v).applyMatrix4(pt.mesh.matrixWorld);const gap=witness.y-shape(witness.x,witness.z);
      if(gap<worst){worst=gap;source=`${pt.mesh.name} ${witness.toArray()} t=${i*.04}`;}
      if(pt.mesh.name==='vacuum/front-caster')caster=Math.min(gap,caster);
      if(pt.mesh.name==='vacuum/body/surface'&&Math.abs(Math.abs(pt.v.x)-.119)<.02&&Math.abs(pt.v.z+.024)<.032&&pt.v.y<.010)wheel=Math.min(gap,wheel);
    }
    closestCaster=Math.max(closestCaster,caster);maxWheel=Math.max(maxWheel,wheel);
  }
  expect(worst,source).toBeGreaterThan(-.00015);expect(closestCaster).toBeLessThan(.0006);expect(maxWheel).toBeLessThan(.0008);expect(pitch).toBeGreaterThan(.08);
  const away=furniture.vacuumProbe();expect(away.distance).toBeGreaterThan(.65);furniture.update(0,base);expect(furniture.vacuumProbe()).toEqual(away);
  furniture.resetVacuum();expect(furniture.vacuumObstacle).toBe(obstacle);expect(furniture.vacuumProbe()).toMatchObject({phase:'charging',distance:0,completedTours:0,dock:{contact:true},cleanProgress:{done:0,total:0}});
  expect(robot.position.toArray()).toEqual([D.x,vacuumRampY(D.z),D.z]);
});

it('drives and brushes the actual furnished 1F through openings, then physically aligns, parks, rests and departs again',()=>{
  furniture.resetVacuum();
  const cuts=[vacuumMeshWitness(stock,.047),vacuumMeshWitness(stock,.079)];expect(cuts.every(c=>c.count>1000)).toBe(true);
  const wall=VILLA_WALL_COLLIDERS.filter(c=>c.minY<.13&&c.maxY>.002),robot=scene.getObjectByName('robot-vacuum')!,brush=scene.getObjectByName('vacuum/side-brush')!;
  const dist:Record<string,number>={},rows:Record<string,Set<number>>={},first:Record<string,number>={},crossed=new Set<string>(),edging=new Set<string>(),under=new Set<string>();
  let t=0,returned=false,docking=false,reversed=false,prev=furniture.vacuumProbe(),minY=Infinity,maxY=0,maxStep=0,totalSteps=0;
  const quilt=VILLA_PET_REST_SPOTS['living-mat'],keep=Object.values(VILLA_PET_REST_BOXES).concat([{minX:quilt.x-.45,maxX:quilt.x+.45,minZ:quilt.z-.47,maxZ:quilt.z+.47,minY:0,maxY:.025}]);
  for(let i=1;i<=24_000;i++){
    t=i*.25;furniture.update(t,base,farAway);const p=furniture.vacuumProbe(),a=prev.position,b=p.position,step=Math.hypot(b.x-a.x,b.z-a.z);
    maxStep=Math.max(step,maxStep);if(step)totalSteps++;
    if(p.room!==villaRoomAt(b).id || p.room!==vacuumRoom(b.x,b.z))throw Error(`non-floor location at ${JSON.stringify(p)}`);
    if(!first[p.room])first[p.room]=t;
    if(Math.hypot(robot.position.x-b.x,robot.position.y-b.y,robot.position.z-b.z)>1e-8 || brush.rotation.y!==p.brushAngle)throw Error('Probe differs from real moving objects');
    if(step && p.brushRunning && p.cleanProgress.stroke && Math.abs(b.z-a.z)<1e-6){dist[p.room]=(dist[p.room]??0)+step;(rows[p.room]??=new Set()).add(Math.round(b.z*100));}
    if(step){
      if(p.cleanProgress.edge)edging.add(p.room);
      if(Math.abs(b.x+7.6)<.7&&Math.abs(b.z-3.55)<.60)under.add('living trestle');
      if(Math.abs(b.x-VILLA_SNOOKER.center.x)<.4&&Math.abs(b.z-VILLA_SNOOKER.center.z)<1.85)under.add('six-leg snooker table');
      for(const c of [...wall,STAIR_HOLE,VILLA_ELEVATOR,...keep,...parked,POOL])if(vacuumTouchesBox(a.x,a.z,b.x,b.z,c,B.tipRadius))throw Error(`solid intersection ${JSON.stringify({t,a,b,c})}`);
      if(b.x>G.minX+.1&&(b.z+B.tipRadius>G.maxZ || b.z-B.tipRadius<G.minZ))throw Error('outside a garage exit');
      if(b.x-B.tipRadius< -24.2 || b.x+B.tipRadius>G.maxX || b.z+B.tipRadius>9 || b.z-B.tipRadius< -18.2)throw Error('outside floor');
      // The bay itself and its ramp are INTENDED contacts ONLY during the two
      // alignment legs. Everywhere else test the real clipped meshes, not markers.
      if(Math.abs(b.x-D.x)>.02 || b.z<D.stageZ-.02 || a.z<D.stageZ-.02){
        for(const cut of cuts)if(!cut.clear(a,b,B.tipRadius-.0005))throw Error(`actual low-stock sweep at ${JSON.stringify({t,a,b,p})}`);
      }
      for(const d of VILLA_OPENING_SCHEDULE.filter(o=>o.base===0&&o.door)){
        const aa=d.axis==='x'?a.z:a.x,bb=d.axis==='x'?b.z:b.x;
        if((aa<d.fixed)===(bb<d.fixed))continue;
        const u=(d.fixed-aa)/(bb-aa),v=d.axis==='x'?a.x+(b.x-a.x)*u:a.z+(b.z-a.z)*u;
        if(v>d.from+B.tipRadius&&v<d.to-B.tipRadius)crossed.add(`${d.axis}:${d.fixed}:${d.from}`);
      }
      if(p.phase==='undocking'&&b.z<a.z&&p.yaw===0)reversed=true;
      if(p.phase==='docking'&&b.z>a.z&&b.y>0&&Math.abs(Math.sin(p.yaw))<1e-5)docking=true;
      minY=Math.min(minY,b.y);maxY=Math.max(maxY,b.y);
    }
    if(p.completedTours&&p.phase==='charging'){returned=true;prev=p;break;}prev=p;
  }
  expect(returned,JSON.stringify(prev)).toBe(true);expect(first.snooker).toBeLessThan(22);expect(reversed&&docking).toBe(true);
  expect(Object.keys(rows).sort()).toEqual(rooms);for(const id of rooms){expect(dist[id],id).toBeGreaterThan(4);expect(rows[id].size,id).toBeGreaterThanOrEqual(2);}
  expect(crossed).toContain('z:28.2:-0.8');expect(crossed).toContain('x:-9:20');expect(crossed).toContain('z:-13:-15.5');
  expect(edging.size).toBeGreaterThanOrEqual(5);expect(under).toContain('living trestle');expect(under).toContain('six-leg snooker table');
  expect(crossed.size).toBeGreaterThanOrEqual(5);expect(maxStep).toBeLessThanOrEqual(.25*VACUUM_SPEED+1e-7);expect(totalSteps).toBeGreaterThan(3000);
  expect(minY).toBe(0);expect(maxY).toBeGreaterThan(.025);expect(maxY).toBeLessThan(.042);expect(prev.dock.padGap).toBeLessThan(1e-7);
  expect(prev.cleanProgress.done).toBe(prev.cleanProgress.total);expect(prev.searches).toBeLessThan(220);
  if(process.env.CG_VACUUM_TRACE)console.info(JSON.stringify({first,dist,edging:[...edging],under:[...under],rows:Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,v.size])),crossed:[...crossed],t,meters:prev.distance,lanes:prev.cleanProgress.total,searches:prev.searches,maxStep,triangles:cuts.map(c=>c.count)}));
  const parkedPose=robot.position.clone(),angle=brush.rotation.y;
  for(let j=0;j<160;j++){t+=.25;furniture.update(t,base,farAway);}
  expect(robot.position.toArray()).toEqual(parkedPose.toArray());expect(brush.rotation.y).toBe(angle);expect(furniture.vacuumProbe().phase).toBe('charging');
  for(let j=0;j<52;j++){t+=.25;furniture.update(t,base,farAway);}
  expect(robot.position.distanceTo(parkedPose)).toBeGreaterThan(.2);expect(furniture.vacuumProbe().completedTours).toBe(1);
},30_000);

describe('robot-only section and controller',()=>{
  it('rejects window sills, exterior doors, the detached sports hall, pool and stair/lift mouths while fitting real radius through the lounge-to-garage sill',()=>{
    const floor=new VillaVacuumFloor();floor.seal();
    for(const [ax,az,bx,bz] of [[-22,-3,-26,-3],[0,8,0,11],[0,-17,0,-20],[-20,8,-20,10],[5,8,5,10],[42,1,42,4],[-25,0,-34,0],[1,1,1,-1],[4.55,-4.1,4.55,-5.1],[38,-25.4,38,-26.4]])expect(floor.clear(ax,az,bx,bz)).toBe(false);
    // The detached sports hall is outside the robot's own grid: it cannot
    // reach the hall's floor, nor the threshold in front of its door.
    expect(floor.clear(VILLA_BADMINTON.centre.x,VILLA_BADMINTON.centre.z,VILLA_BADMINTON.entrance.x,VILLA_BADMINTON.entrance.z)).toBe(false);
    expect(floor.clear(26,.4,30,.4)).toBe(true);expect(floor.height(29,.4)).toBe(.015);
    expect(floor.clear(28,-1.6,28.5,-1.6)).toBe(false);expect(floor.clear(28,-.6-R/2,28.6,-.6-R/2)).toBe(false);
    expect(floor.clear(21,-10,21,-8)).toBe(true);expect(floor.clear(24,-10,24,-8)).toBe(false);
  });
  it('takes the low section of a real, transformed table: between feet under .22 m rails, but not under an 80 mm panel or through a foot',()=>{
    const floor=new VillaVacuumFloor();floor.fixedRoot(scene.getObjectByName('villa-snooker-table')!);
    const panel=new THREE.Mesh(new THREE.BoxGeometry(1,.12,.5));panel.position.set(-12,.14,3);floor.fixedRoot(panel);floor.seal();
    const {x,z}=VILLA_SNOOKER.center;
    expect(floor.clear(x,z-1.98,x,z+1.98)).toBe(true);expect(floor.clear(x+.70,z-1.98,x+.70,z+1.98)).toBe(false);expect(floor.clear(-13,3,-11,3)).toBe(false);
    const corner={minX:0,maxX:1,minZ:0,maxZ:1};expect(vacuumTouchesBox(-.21,-.21,-.21,-.18,corner,R)).toBe(false);expect(vacuumTouchesBox(-1,.6,.6,-1,corner,.29)).toBe(true);
    panel.geometry.dispose();(panel.material as THREE.Material).dispose();
  });
  it('rotates adjacent overlapping bands across all reachable room cells over nine tours instead of orbiting a perimeter',()=>{
    const lattice=new VillaVacuumRoute(new VillaVacuumFloor()),covered=new Map<string,Set<string>>();
    for(let cycle=0;cycle<VACUUM_BANDS;cycle++)for(const lane of lattice.lanes(cycle,()=>true)){
      if(lane.edge)continue;const set=covered.get(lane.room)??new Set<string>();covered.set(lane.room,set);
      for(let x=-24.2+VACUUM_LANE/2;x<=Math.max(lane.from.x,lane.to.x)+1e-6;x+=VACUUM_LANE)if(x>=Math.min(lane.from.x,lane.to.x)-1e-6)set.add(`${x.toFixed(2)},${lane.from.z.toFixed(2)}`);
    }
    for(const [id,count] of lattice.nodesByRoom)expect(covered.get(id)?.size,id).toBe(count);
    expect([...covered.keys()].sort()).toEqual(rooms);expect(VACUUM_LANE).toBeLessThan(2*B.radius);
  });
  it('waits for a real visitor or dog, separates 2F/airborne bodies, and resumes after duplicate, stale or jumped timestamps without integrating their gaps',()=>{
    const m=new VillaVacuumMachine(new VillaVacuumFloor());m.bind({fixed:[],live:[]});const pets=createVillaPets();let t=0;
    const tick=()=>{t+=.05;m.update(t,farAway,pets);};while(m.distance<.24)tick();
    const p={...m.position};const near={x:p.x+.03,y:0,z:p.z-.39};for(let i=0;i<18;i++){t+=.05;m.update(t,near,pets);}
    expect(m.position).toEqual(p);expect(m.probe().phase).toBe('yielding');
    Object.assign(pets.pets[0],{x:p.x+.01,z:p.z-.54,y:0});const brush=m.brushAngle;
    for(let i=0;i<25;i++)tick();expect(m.position).toEqual(p);expect(m.brushAngle).toBe(brush);
    Object.assign(pets.pets[0],{x:farAway.x,z:farAway.z});t+=.1;m.update(t,{...near,y:3.6},pets);expect(p.z-m.position.z).toBeGreaterThan(.014);
    const snap=m.probe();m.update(t,undefined);m.update(t-.02);m.update(t,farAway);m.update(t+86400);m.update(t+86400);m.update(t);expect(m.probe()).toEqual(snap);
    t+=.1;m.update(t,farAway);expect(snap.position.z-m.position.z).toBeGreaterThan(.014);expect(Math.abs(m.position.z-snap.position.z)).toBeLessThan(.024);
  });
  it('steers round a chair left across an active lane, and still reaches the far side',()=>{
    const chair:VillaCollider={minX:100,maxX:101,minZ:100,maxZ:101,minY:0,maxY:1.05};
    const m=new VillaVacuumMachine(new VillaVacuumFloor());m.bind({fixed:[],live:[chair]});let t=0;
    const tick=()=>{t+=.1;m.update(t,farAway);};let start=m.probe();
    while(t<100){tick();start=m.probe();if(start.cleanProgress.stroke&&start.target&&Math.abs(start.position.z-start.target.z)<.005&&Math.abs(start.target.x-start.position.x)>3)break;}
    expect(start.cleanProgress.stroke).toBe(true);const dir=Math.sign(start.target!.x-start.position.x);const original=start.position.x;
    while(Math.abs(m.position.x-original)<.30)tick();const cx=m.position.x+dir*1.5,cz=m.position.z;
    Object.assign(chair,{minX:cx-.43,maxX:cx+.43,minZ:cz-.40,maxZ:cz+.40});
    let yielded=false,wentAround=false,otherSide=false;
    for(let j=0;j<550;j++){
      const a={...m.position};tick();const b=m.position,p=m.probe();if(vacuumTouchesBox(a.x,a.z,b.x,b.z,chair,B.tipRadius))throw Error('crossed chair');
      yielded||=p.phase==='yielding';wentAround||=Math.abs(b.x-cx)<.42 && Math.abs(b.z-cz)>.40+R-.001;otherSide||=(b.x-cx)*dir>.70;
      if(otherSide&&wentAround)break;
    }
    expect({yielded,wentAround,otherSide}).toEqual({yielded:true,wentAround:true,otherSide:true});expect(m.probe().searches).toBeLessThan(10);
  });
});
