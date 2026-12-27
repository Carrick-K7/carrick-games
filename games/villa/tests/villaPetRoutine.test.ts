import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { advanceVillaPets, createVillaPets, feedVillaPet, nearestVillaPet, wakeVillaPet, VILLA_PET_IDS, type VillaPet, type VillaPetsState, type VillaPetFeedingPort } from '../src/villaPets';
import { createVillaPetModel } from '../src/villaPetModel';
import { VillaStaticView } from '../src/villaStaticView';
import { villaPetWantsRest, villaPetRestHint, VILLA_PET_REST_BOXES, VILLA_PET_REST_SPOTS, villaPetRestEntry } from '../src/villaPetRoutine';
import { VILLA_PET_FEEDER_COLLIDERS, VILLA_PET_FEEDER_SITES } from '../src/villaPetFeederLayout';
import { VillaPetFeeders } from '../src/villaPetFeeders';
import { type VillaLifeMoment } from '../src/villaHouseClock';
import { createVillaPathColliders } from '../src/villaPathLights';
import { moveVillaPlayer, PLAYER_RADIUS, VILLA_ENTRANCE, villaCollides, villaSupportAt, VILLA_WALL_COLLIDERS, VILLA_RAILS, type VillaCollider } from '../src/villaWorld';
import { furnishVilla } from '../src/villaFurnishings';
import { createVillaGarden } from '../src/villaGarden';
import { createVillaEstateModel } from '../src/villaEstateModel';
import { createVillaVehicle } from '../src/villaVehicle';
import { createVillaPickupModel } from '../src/villaPickupModel';
import { createVillaSuvModel } from '../src/villaSuvModel';
import { createVillaScooterModel } from '../src/villaScooterModel';
import { createVillaShelterPlanting } from '../src/villaShelterPlanting';
import { createVillaOutdoorModel } from '../src/villaOutdoorModel';
import { createVillaOutdoor } from '../src/villaOutdoor';
import { createVillaDrivingCourse } from '../src/villaDrivingCourse';
import { createVillaGaming } from '../src/villaGaming';

const moment=(minute:number, mode:VillaLifeMoment['mode']='custom', discontinuity=0):VillaLifeMoment=>({minute,mode,dayKey:20712,discontinuity});
const night=moment(155), dusk=moment(1080);
const box=(x:number,z:number,w:number,d:number):VillaCollider=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:0,maxY:3});
let scene:THREE.Scene, rig:ReturnType<typeof createVillaPetModel>, boxes:VillaCollider[];
beforeAll(()=>{
  scene=new THREE.Scene();
  const paint=new Proxy({}, {get:(_,name)=>name==='createLinearGradient'?()=>({addColorStop(){}}):()=>undefined,set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>paint})});
  try {
    rig=createVillaPetModel(scene,{withRestPlaces:true});
    const outdoor=createVillaOutdoorModel(scene); outdoor.update(createVillaOutdoor(),{x:0,y:0,z:0},0);
    // Each occupied part of the journey uses the real arrangement, including the SUV, movable chair, machines,
    // shade tree and indoor furnishings. No graphics context, baked snapshots, or mock walkable corridor.
    boxes=[...VILLA_WALL_COLLIDERS,...VILLA_RAILS,...furnishVilla(scene).colliders,...createVillaGarden(scene).colliders,
      ...createVillaEstateModel(scene).colliders,...createVillaShelterPlanting(scene).colliders,...createVillaDrivingCourse(scene).colliders,
      ...createVillaVehicle(scene).colliders,...createVillaPickupModel(scene).colliders,...createVillaSuvModel(scene).colliders,
      ...createVillaScooterModel(scene).colliders,...createVillaGaming(scene).colliders,...outdoor.colliders,...createVillaPathColliders(),...VILLA_PET_FEEDER_COLLIDERS,...rig.restColliders];
  } finally {vi.unstubAllGlobals();}
},25_000);
afterAll(()=>{const g=new Set<THREE.BufferGeometry>(), m=new Set<THREE.Material>(), t=new Set<THREE.Texture>();
  scene.traverse(o=>{if(o instanceof THREE.Mesh){g.add(o.geometry);for(const a of Array.isArray(o.material)?o.material:[o.material])m.add(a);}});
  for(const a of m)for(const v of Object.values(a))if(v instanceof THREE.Texture)t.add(v); g.forEach(g=>g.dispose()); m.forEach(m=>m.dispose()); t.forEach(t=>t.dispose()); scene.clear();
});
const report=(s:VillaPetsState)=>JSON.stringify(s.pets.map(({id,x,y,z,routine,restSpot,shelterPhase,dailyRoute,shelterRoute,bowlFeedCount})=>({id,x,y,z,routine,restSpot,shelterPhase,dailyRoute,shelterRoute,bowlFeedCount})));
function advance(s:VillaPetsState,c:VillaLifeMoment,rain:boolean,activeBoxes:readonly VillaCollider[]=boxes,feeder?:VillaPetFeedingPort,dt=.25) {
  const before=s.pets.map(p=>[p.x,p.y,p.z]); advanceVillaPets(s,dt,activeBoxes,undefined,{raining:rain},c,feeder);
  for(const [i,p] of s.pets.entries()) {
    if(Math.hypot(p.x-before[i][0],p.z-before[i][2])>.66*dt+1e-7 || Math.abs(p.y-before[i][1])>1.01*dt+1e-6)throw Error(`discontinuous ${report(s)}`);
    const own=p.restSpot && (p.routine==='settling'||p.routine==='asleep'||p.routine==='waking')?VILLA_PET_REST_BOXES[p.restSpot]:null;
    const hit=activeBoxes.find(b=>b!==own && b.minY<p.y+.61 && b.maxY>p.y+.025 && p.x+.4>=b.minX && p.x-.4<=b.maxX && p.z+.4>=b.minZ && p.z-.4<=b.maxZ);
    if(hit)throw Error(`${p.id} intersects ${JSON.stringify(hit)} at ${p.x},${p.y},${p.z}`);
    if(s.pets.some(q=>q!==p && Math.hypot(q.x-p.x,q.z-p.z)<.85-1e-8))throw Error(`pet overlap ${report(s)}`);
  }
}
function until(s:VillaPetsState,c:VillaLifeMoment,rain:boolean,done:()=>boolean,seconds:number,obstacles:readonly VillaCollider[]=boxes,feed?:VillaPetFeedingPort) {
  for(let i=0;i<seconds*4 && !done();i++)advance(s,c,rain,obstacles,feed);
  const trapped=done()?[]:s.pets.filter(p=>p.restSpot).map(p=>{const [x,z]=villaPetRestEntry(VILLA_PET_REST_SPOTS[p.restSpot!]);const hits=(x:number,z:number)=>obstacles.filter(c=>c.minY<1.65&&c.maxY>.025&&x+.4>=c.minX&&x-.4<=c.maxX&&z+.4>=c.minZ&&z-.4<=c.maxZ);return [p.id,hits(p.x,p.z),hits(x,z)];});
  expect(done(),`${report(s)}; start/entry blockers ${JSON.stringify(trapped)}`).toBe(true);
}
const asleep=(s:VillaPetsState)=>s.pets.every(p=>p.routine==='asleep');
function foodForAll(){
  const feeder=new VillaPetFeeders(null); for(const m of [420,450,465,1110]) {feeder.advance(moment(m-1)); feeder.advance(moment(m));} return feeder;
}
function mesh(path:string) {return scene.getObjectByName(path)! as THREE.Mesh;}
function eyeHeight(p:VillaPet) {
  const m=mesh(`${p.id}/head/surface`), g=m.geometry, uv=g.getAttribute('uv'), pos=g.getAttribute('position');
  const heights:number[]=[], out=new THREE.Vector3();
  for(let i=0;i<pos.count;i++)if(uv.getX(i)>.67 && uv.getY(i)>.91 && pos.getX(i)>.035 && pos.getZ(i)>.024 && pos.getZ(i)<.08)heights.push(m.getVertexPosition(i,out).y);
  expect(heights.length).toBeGreaterThan(25);return Math.max(...heights)-Math.min(...heights);
}

describe('seven local-clock lives in a furnished villa',()=> {
  it('has split naps and individual offsets, not a night-mode switch or fixed UTC schedule',()=>{
    const sleeping=(m:number)=>VILLA_PET_IDS.filter(id=>villaPetWantsRest(id,moment(m)));
    expect(sleeping(155)).toEqual(VILLA_PET_IDS); expect(sleeping(735)).toEqual(['dog','cat','rabbit','rabbit-female']);
    expect(sleeping(1080)).toEqual([]); expect(sleeping(19*60+42)).toContain('parrot'); expect(sleeping(19*60+42)).not.toContain('parrot-blue');
    expect(sleeping(10*60+45)).toContain('rabbit'); expect(sleeping(10*60+45)).not.toContain('rabbit-female');
    for(const m of [330,490,660,805,1080])expect(sleeping(m)).not.toContain('cat');
    for(const m of [30,160,560,740,920,1265])expect(sleeping(m)).toContain('cat');
    for(const id of VILLA_PET_IDS)expect(villaPetWantsRest(id,moment(735,'real',18))).toBe(villaPetWantsRest(id,moment(735,'custom',2)));
  });
  it('opens a NEW midnight house already occupied, at the real dry/wet supports, without crediting a delivery or fabricating an excursion',()=>{
    for(const rain of [false,true])for(const c of [moment(0,'real'),night]) {
      const s=createVillaPets(c,rain); expect(s.time).toBe(0); expect(s.visitor).toBe(null); expect(s.feedSequence).toBe(0);
      rig.update(0,s); scene.updateMatrixWorld(true);
      for(const p of s.pets) {
        const sleeping=villaPetWantsRest(p.id,c);expect(p.routine).toBe(sleeping?'asleep':'active');expect(p.restProgress).toBe(sleeping?1:0);expect(p.restBlend).toBe(sleeping?1:0);
        expect(p.feedCount+p.bowlFeedCount+p.cooldown).toBe(0);expect(p.fed).toBe(false);expect(p.shelterPhase).toBe(rain?'resting':'none');
        expect(mesh(`villa-pet-${p.id}`).position.toArray()).toEqual([p.x,p.y,p.z]);expect(p.shelterRoute).toEqual([]);
        if(sleeping) {
          const k=VILLA_PET_REST_SPOTS[p.restSpot!];expect([p.x,p.y,p.z,p.yaw]).toEqual([k.x,k.y,k.z,k.yaw]);expect([p.launchX,p.launchZ]).toEqual(villaPetRestEntry(k));
          if(p.kind==='parrot'||p.kind==='rabbit')expect(k.area).toBe(rain?'garage':'garden');
        }
        expect(p.sheltered).toBe(rain || (sleeping && (p.kind==='dog'||p.kind==='cat')));
      }
      // This is an already visible state now. A wall-clock resync or explicit edit only changes intent.
      const before=s.pets.map(p=>[p.x,p.y,p.z]);advance(s,{...c,discontinuity:30},rain);
      s.pets.forEach((p,i)=>{if(p.routine==='asleep')expect([p.x,p.y,p.z]).toEqual(before[i]);});
      until(s,{...dusk,discontinuity:31},false,()=>s.pets.every(p=>p.routine==='active' && !p.sheltered && p.shelterPhase==='none'),330);
    }
    const bare=createVillaPets();expect(bare.pets.every(p=>p.routine==='active' && p.y===0 && !p.restSpot && !p.sheltered)).toBe(true);
  },30_000);
  it('keeps all wet and dry initial occupancies across a leap year clear of real objects and neighbours’ exit lanes',()=>{
    // A leap year's 366 local days use 13 distinct drift phases. Enumerate the minute boundaries
    // of those 13 schedules, then exercise each distinct six-bit occupancy on real geometry once.
    const phases=new Set(Array.from({length:366},(_,day)=>day%13));
    const moments=new Map<number,VillaLifeMoment>(),sample=moment(0);
    for(const d of phases)for(let m=0;m<1440;m++) {
      sample.dayKey=20712+d;sample.minute=m;let mask=0;
      for(let i=0;i<VILLA_PET_IDS.length;i++)if(villaPetWantsRest(VILLA_PET_IDS[i],sample))mask|=1<<i;
      if(!moments.has(mask))moments.set(mask,{...sample});
    }
    expect(moments.has(0) && moments.has((1<<VILLA_PET_IDS.length)-1)).toBe(true);
    expect(new Set([...moments.keys()].map(mask=>mask&20)).size).toBe(4); // green only, blue only, both, neither
    for(const [mask,c] of moments)for(const rainy of [false,true]) {
      const s=createVillaPets(c,rainy),minute=c.minute;
      for(const [i,p] of s.pets.entries()) {
        expect(p.routine==='asleep').toBe(!!(mask&(1<<i)));
        const own=p.restSpot?VILLA_PET_REST_BOXES[p.restSpot]:null;
        const hit=boxes.find(c=>c!==own && c.maxY>p.y+.025 && c.minY<p.y+.61 && p.x+.4>=c.minX && p.x-.4<=c.maxX && p.z+.4>=c.minZ && p.z-.4<=c.maxZ);
        if(hit)throw Error(`${p.id} born inside ${JSON.stringify(hit)} at minute ${minute}`);
        for(const q of s.pets)if(p!==q){
          const dx=q.launchX-q.x,dz=q.launchZ-q.z,den=dx*dx+dz*dz;
          const a=q.restSpot && den?Math.max(0,Math.min(1,((p.x-q.x)*dx+(p.z-q.z)*dz)/den)):0;
          if(Math.hypot(p.x-q.x-a*dx,p.z-q.z-a*dz)<.85-1e-8)throw Error(`${p.id} obstructs ${q.id} at minute ${minute}`);
        }
      }
    }
  });
  it('describes the current/next real local window and dry or rainy destination even when the pet is awake',()=>{
    for(const id of VILLA_PET_IDS) for(const dayKey of [20712,20713]) for(let minute=0;minute<1440;minute+=3) {
      const c={...moment(minute),dayKey}, text=villaPetRestHint(id,c,false,true);
      if(text.startsWith('这段时间')!==villaPetWantsRest(id,c) || !/\d{2}:\d{2}–\d{2}:\d{2}/.test(text))throw Error(`${id} ${dayKey} ${minute}: ${text}`);
    }
    const before=moment(23*60+55), next={...before,dayKey:before.dayKey+1,minute:2*60};
    expect(villaPetRestHint('parrot',before,false,false)).toBe(villaPetRestHint('parrot',next,false,false));
    expect(villaPetRestHint('rabbit',before,true,true)).toMatch(/^明天.*避雨间柳条通道窝$/);
    expect(villaPetRestHint('cat',dusk,false,false)).toMatch(/Padded window stool$/);
  });
  it('walks/hops/flies from the lawn to seven actual beds; open tunnel ends, folded lids and load-bearing rails are submitted geometry',()=>{
    const s=createVillaPets(); rig.update(0,s); const openEye=eyeHeight(s.pets[2]);
    until(s,night,false,()=>asleep(s),160); rig.update(s.time,s); scene.updateMatrixWorld(true);
    expect(s.pets.filter(p=>p.sheltered).map(p=>p.id)).toEqual(['dog','cat','dog-teddy']);
    const staticMeshes=scene.children.filter(o=>o.name.startsWith('Villa pet rest furniture/')).map(o=>o.children[0] as THREE.Mesh);
    expect(staticMeshes).toHaveLength(3); const tris=staticMeshes.reduce((n,m)=>n+(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3,0);
    expect(tris).toBeLessThan(9500); expect(staticMeshes.every(m=>m.castShadow && m.receiveShadow && !Array.isArray(m.material) && !m.material.transparent)).toBe(true);
    expect(new Set(staticMeshes.map(o=>o.material)).size).toBe(1); expect(rig.drivingColliders).toHaveLength(7); expect(rig.restColliders).toHaveLength(11);
    for(const p of s.pets) {
      const k=VILLA_PET_REST_SPOTS[p.restSpot!]; expect([p.x,p.y,p.z]).toEqual([k.x,k.y,k.z]); expect(p.restBlend).toBe(1);
      const shape=new THREE.Box3().setFromObject(mesh(`villa-pet-${p.id}`),true);
      expect(shape.min.x).toBeGreaterThan(p.x-.4); expect(shape.max.x).toBeLessThan(p.x+.4);
      expect(shape.min.z).toBeGreaterThan(p.z-.4); expect(shape.max.z).toBeLessThan(p.z+.4);
      expect(shape.min.y).toBeGreaterThan(p.y-(p.kind==='parrot'?.026:.005)); expect(shape.max.y).toBeLessThan(p.y+.61);
      const furniture=mesh(`Villa pet rest furniture/${k.area}/surface`);
      const down=(x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,1.8,z),new THREE.Vector3(0,-1,0),0,1.85).intersectObject(furniture);
      if(p.kind==='parrot') {
        expect(p.wingFold).toBe(0); expect(mesh(`${p.id}/wing-left`).rotation.z).toBeCloseTo(0); expect(eyeHeight(p)).toBeLessThan(openEye*.28);
        for(const side of [-1,1]) {
          const hit=down(p.x+side*.042,p.z+.02)[0]; expect(hit).toBeTruthy(); expect(hit.point.y).toBeCloseTo(p.y+.019,2);
          const foot=mesh(`${p.id}/foot-${side<0?'left':'right'}/surface`), sole=new THREE.Vector3(); let front=0,back=0;
          for(let i=0;i<foot.geometry.getAttribute('position').count;i++) {
            foot.getVertexPosition(i,sole).applyMatrix4(foot.matrixWorld);
            if(sole.y<p.y+.003 && Math.abs(sole.x-(p.x+side*.042))<.04) { if(sole.z>p.z+.032)front++; if(sole.z<p.z+.007)back++; }
          }
          expect(front).toBeGreaterThan(2);expect(back).toBeGreaterThan(2);
        }
      } else if(p.kind==='rabbit') {
        expect(down(p.x,p.z)[0]?.point.y).toBeGreaterThan(.61);
        for(const sign of [-1,1]) expect(new THREE.Raycaster(new THREE.Vector3(p.x,.25,p.z+sign*.75),new THREE.Vector3(0,0,-sign),0,1.5).intersectObject(furniture)).toEqual([]);
      } else { const hit=down(p.x,p.z)[0]; expect(hit).toBeTruthy();expect(hit.point.y).toBeCloseTo(p.y,2); }
    }
    expect(s.pets.every(p=>p.mode==='resting' && !p.fed && p.bowlFeedCount===0)).toBe(true);
    until(s,dusk,false,()=>s.pets.every(p=>p.routine==='active' && !p.sheltered),120);
  },25_000);
  it('submits both the sleeping bird and its rail in the low-spec camera path on the very first view (no extra light)',()=>{
    const s=createVillaPets(night),p=s.pets[2];rig.update(0,s);
    const stage=new THREE.Scene(),animal=mesh('villa-pet-parrot').clone(true), furniture=mesh('Villa pet rest furniture/garden').clone(true);
    stage.add(animal,furniture);stage.updateMatrixWorld(true);
    const camera=new THREE.PerspectiveCamera(55,16/9,.05,90);camera.position.set(p.x-.27,p.y+.41,p.z-1.35);camera.lookAt(p.x,p.y+.19,p.z);camera.updateMatrixWorld(true);
    const low=new VillaStaticView(stage,true);low.sealEstateFinishes();let visited=false;
    const renderer={shadowMap:{enabled:false,autoUpdate:false,needsUpdate:false},clippingPlanes:[],localClippingEnabled:false,
      getCurrentViewport:(v:THREE.Vector4)=>v.set(0,0,480,270),getRenderTarget:()=>({depthBuffer:true}),render(){
        visited=true; const drawn=new Set<THREE.Object3D>(); stage.traverseVisible(o=>{expect(o).not.toBeInstanceOf(THREE.Light);drawn.add(o);});
        const hit=(x:number,y:number,z:number,root:THREE.Object3D)=>{const target=new THREE.Vector3(x,y,z), projected=target.clone().project(camera);
          expect(Math.abs(projected.x)).toBeLessThan(.7);expect(Math.abs(projected.y)).toBeLessThan(.7);
          return new THREE.Raycaster(camera.position,target.sub(camera.position).normalize()).intersectObject(root,true).some(h=>drawn.has(h.object));};
        expect(hit(p.x,p.y+.21,p.z,animal)).toBe(true);expect(hit(p.x+.22,p.y+.006,p.z+.027,furniture)).toBe(true);
      }};
    try {low.draw(renderer as unknown as THREE.WebGLRenderer,stage,camera);expect(visited).toBe(true);} finally {low.dispose();stage.clear();}
  });
  it('walks out of the real pot/bed pocket after an ordinary roam instead of freezing there at a new bedtime or rain',()=>{
    // The actual 12 s / 71 s lawn excursions enter the pocket without writing any animal position.
    // Its shelf is walkable between 16.650 and 16.825 once the .40m animal footprint is reserved.
    for(const [id,seconds,rain] of [['dog',12,false],['rabbit',71,true]] as const) {
      const s=createVillaPets(),p=s.pets.find(q=>q.id===id)!;
      for(let i=0;i<seconds*4;i++)advance(s,dusk,false);
      expect(p.x).toBeGreaterThan(-10.7);expect(p.x).toBeLessThan(-10.25);expect(p.z).toBeGreaterThan(16.65);expect(p.z).toBeLessThan(16.825);
      const near=boxes.filter(c=>c.minY<.61 && c.maxY>.025 && c.maxX>=-11.75 && c.minX<=-9.4 && c.minZ<=17.65 && c.maxZ>=15.7);
      expect(near.length).toBeGreaterThanOrEqual(3);
      for(let i=0;i<60 && p.x>=-11.72;i++) {
        const x=p.x,z=p.z;advance(s,night,rain);
        // A stronger conservative check over the entire .25 s progress, not an endpoint-only test:
        // the complete swept box stays clear of BOTH original terracotta pots and the raised bed.
        const overlap=near.find(c=>Math.max(x,p.x)+.4>=c.minX&&Math.min(x,p.x)-.4<=c.maxX&&Math.max(z,p.z)+.4>=c.minZ&&Math.min(z,p.z)-.4<=c.maxZ);
        expect(overlap).toBeUndefined();
      }
      expect(p.x,`${id} remained in the otherwise reachable pocket`).toBeLessThan(-11.72);
      until(s,night,rain,()=>s.pets.every(q=>q.routine==='asleep'),rain?355:155);
    }
  },30_000);
  it('waits behind a closed front door, then uses the open passage instead of sleeping outdoors by label',()=>{
    const s=createVillaPets();s.pets=s.pets.slice(0,2);const closed=[...boxes,box(0,9,2.9,.03)];
    for(let i=0;i<60;i++)advance(s,night,false,closed);
    expect(s.pets.every(p=>p.routine==='to-rest' && !p.sheltered && p.z>9.4 && p.restProgress===0)).toBe(true);
    until(s,night,false,()=>asleep(s),150);
  },25_000);
  it('preserves all seven awake rain journeys and real visitor hand feeds with the new furniture and full trays installed',()=>{
    const s=createVillaPets(),f=foodForAll();
    until(s,dusk,true,()=>s.pets.every(p=>p.sheltered && p.shelterPhase==='resting'),360,boxes,f);
    expect(s.pets.every(p=>p.routine==='active' && p.restProgress===0 && p.bowlFeedCount===0)).toBe(true);
    const dog=s.pets[0],visitor={x:dog.x+.75,y:0,z:dog.z};
    advanceVillaPets(s,.1,boxes,visitor,{raining:true},dusk,f); expect(nearestVillaPet(s,visitor)?.id).toBe('dog');expect(feedVillaPet(s,'dog')).toBe(true);
    expect(dog.feedCount).toBe(1);expect(f.offer('dog')).not.toBeNull();
    until(s,dusk,false,()=>s.pets.every(p=>!p.sheltered && p.shelterPhase==='none'),360,boxes);
  },30_000);
  it('reverses a half-finished landing on clock change; reaches covered rooms on a rain night and uses the reserve perches/hides',()=>{
    const s=createVillaPets(), bird=s.pets[2];
    until(s,night,false,()=>bird.restProgress>.35 && bird.restProgress<.75,60);
    const q=bird.restProgress; advance(s,{...dusk,discontinuity:1},false);expect(bird.restProgress).toBeLessThan(q);expect(bird.restProgress).toBeGreaterThan(0);
    until(s,{...night,discontinuity:2},true,()=>asleep(s) && s.pets.every(p=>p.sheltered),350);
    expect(s.pets.every(p=>p.shelterPhase==='resting')).toBe(true);
    for(const p of s.pets)expect(VILLA_PET_REST_SPOTS[p.restSpot!].area).toBe(p.kind==='dog'||p.kind==='cat'?'living':'garage');
    until(s,night,false,()=>asleep(s) && s.pets.every(p=>VILLA_PET_REST_SPOTS[p.restSpot!].area!=='garage'),340);
  },35_000);
  it('lets a nearby visitor call a perched bird without inventing a hand feed, teleporting down or waking its neighbour',()=>{
    const s=createVillaPets();s.pets=s.pets.filter(p=>p.kind==='parrot');until(s,night,false,()=>asleep(s),100);
    const p=s.pets[0], other=s.pets[1], visitor={x:p.x,y:0,z:p.z-1.45}, feeder=foodForAll();
    advanceVillaPets(s,.25,boxes,visitor,{raining:false},night,feeder);expect(p.mode).toBe('resting');expect(feeder.offer(p.id)).not.toBeNull();
    expect(nearestVillaPet(s,visitor)).toBe(p);expect(feedVillaPet(s,p.id)).toBe(false);
    advanceVillaPets(s,.25,[...boxes,box(p.x,p.z-.75,3,.02)],visitor,{raining:false},night,feeder);expect(wakeVillaPet(s,p.id)).toBe(false);
    advanceVillaPets(s,.25,boxes,visitor,{raining:false},night,feeder);expect(wakeVillaPet(s,p.id)).toBe(true);expect(wakeVillaPet(s,p.id)).toBe(false);
    for(let i=0;i<40;i++)advanceVillaPets(s,.25,boxes,visitor,{raining:false},night,feeder);
    expect(p.y).toBe(0);expect(p.bowlFeedCount).toBe(0);expect(p.feedCount).toBe(0);expect(s.feedSequence).toBe(0);expect(other.routine).toBe('asleep');
    expect(feedVillaPet(s,p.id)).toBe(true);expect(p.feedCount).toBe(1);expect(feeder.offer(p.id)).not.toBeNull();
  });
  it('removes a real portion only after the individual reaches its own outlet and lowers its actual mouth; no phantom hand plate',()=>{
    const s=createVillaPets(), c=moment(1110), feeder=foodForAll(), consumed=new Set<string>(), held=feeder.snapshot();
    expect(Object.values(held.bowls).every(Boolean)).toBe(true);
    const port:VillaPetFeedingPort={offer:(id,hay)=>feeder.offer(id,hay),take:(id,f)=>{
      const p=s.pets.find(p=>p.id===id)!;expect(p.mode).toBe('bowl-eating');expect(p.y).toBe(0);
      expect(Math.hypot(p.x-f.approachX,p.z-f.approachZ)).toBeLessThan(.026);expect(Math.abs(Math.sin(p.yaw))).toBeLessThan(.13);
      rig.update(s.time,s);scene.updateMatrixWorld(true);expect(mesh(`${id}/food-plate`).visible).toBe(false);
      // The terminal lip plane includes the real chin/mandible vertices from each different head shape.
      const head=mesh(`${id}/head/surface`), positions=head.geometry.getAttribute('position'), v=new THREE.Vector3();let distance=Infinity;
      for(let i=0;i<positions.count;i++){head.getVertexPosition(i,v).applyMatrix4(head.matrixWorld);distance=Math.min(distance,Math.hypot(v.x-f.x,v.y-f.y,v.z-f.z));}
      expect(distance,id).toBeLessThan(.027);expect(consumed.has(id)).toBe(false);consumed.add(id);return feeder.take(id,f);
    }};
    until(s,c,false,()=>consumed.size===VILLA_PET_IDS.length,150,boxes,port);
    expect(Object.values(feeder.snapshot().bowls).every(v=>!v)).toBe(true);expect(feeder.snapshot().stocks).toEqual(held.stocks);
    expect(s.feedSequence).toBe(0);expect(s.pets.every(p=>!p.fed && p.feedCount===0 && p.bowlFeedCount===1)).toBe(true);
  },20_000);
  it('leaves a blocked tray full; cancelling/replacing a serving after approach cannot consume its replacement',()=>{
    const s=createVillaPets();s.pets=s.pets.slice(0,1);const p=s.pets[0],feeder=foodForAll(),f=feeder.offer('dog')!,c=moment(1110);
    const blocked=[...boxes,box(f.approachX,f.approachZ,.36,.3)];
    for(let i=0;i<50;i++) advance(s,c,false,blocked,feeder);expect(p.routine).toBe('to-bowl');expect(feeder.offer('dog')).toBe(f);
    until(s,c,false,()=>p.mode==='bowl-eating',90,boxes,feeder);expect(p.bowlFeedCount).toBe(0);
    const newServing={...f,token:f.token+1}; let takes=0;
    const replaced:VillaPetFeedingPort={offer:()=>newServing,take:()=>{takes++;return true;}};
    for(let i=0;i<5;i++)advance(s,c,false,boxes,replaced);
    expect(takes).toBe(0);expect(p.bowlFeedCount).toBe(0);expect(p.feedCount).toBe(0);expect(feeder.offer('dog')).toBe(f);
  });
  it('walks the entire original kitchen-garden cross, including the northbound west aisle, with BOTH roosts still solid',()=>{
    // Same H/entrance location, X-then-Z legs and exact destinations as the original WASD journey.
    const walk=[[-12.6,11.5],[-12.6,15.3],[-7.8,15.3],[-7.8,22.3],[-7.8,19.4],[-12.6,19.4],[-12.6,13.8]] as const;
    const stands=[VILLA_PET_REST_BOXES['green-bough'],VILLA_PET_REST_BOXES['blue-bough']];
    for(const c of stands)expect(villaCollides({x:(c.minX+c.maxX)/2,y:0,z:(c.minZ+c.maxZ)/2},boxes,1.75)).toBe(true);
    let p={...VILLA_ENTRANCE},minimum=Infinity;
    for(const [x,z] of walk)for(const axis of ['x','z'] as const){
      const goal=axis==='x'?x:z;
      while(Math.abs(p[axis]-goal)>.000001){
        const step=Math.sign(goal-p[axis])*Math.min(.055,Math.abs(goal-p[axis]));
        const next=moveVillaPlayer(p,axis==='x'?step:0,axis==='z'?step:0,boxes,(xx,zz,y)=>villaSupportAt(xx,zz,y,1.75),1.75);
        expect(next[axis],`blocked walking to ${x}/${z}, from ${p.x}/${p.z}`).toBeCloseTo(p[axis]+step,6);p=next;
        for(const c of stands){const dx=Math.max(c.minX-p.x,0,p.x-c.maxX),dz=Math.max(c.minZ-p.z,0,p.z-c.maxZ);minimum=Math.min(minimum,Math.hypot(dx,dz)-PLAYER_RADIUS);}
      }
      expect(p[axis]).toBeCloseTo(goal,6);
    }
    expect(minimum).toBeGreaterThanOrEqual(.15);
  });
  it('provides a clear approach and separated grounding footprints at every station and resting place',()=>{
    for(const id of Object.keys(VILLA_PET_REST_SPOTS) as (keyof typeof VILLA_PET_REST_SPOTS)[]) {
      const k=VILLA_PET_REST_SPOTS[id],prop=VILLA_PET_REST_BOXES[id];
      expect(boxes.filter(b=>b!==prop && b.maxY>.025 && b.minY<prop.maxY && b.minX<prop.maxX && b.maxX>prop.minX && b.minZ<prop.maxZ && b.maxZ>prop.minZ),k.name).toEqual([]);
      const [x,z]=villaPetRestEntry(k);expect(boxes.filter(b=>b.minY<1.65 && b.maxY>.025 && x+.4>=b.minX && x-.4<=b.maxX && z+.4>=b.minZ && z-.4<=b.maxZ),k.name).toEqual([]);
    }
    for(const {bowl:b} of VILLA_PET_FEEDER_SITES)expect(boxes.some(c=>c.minY<.61 && c.maxY>.025 && c.minX<=b.approachX+.4 && c.maxX>=b.approachX-.4 && c.minZ<=b.approachZ+.4 && c.maxZ>=b.approachZ-.4)).toBe(false);
  });
});
