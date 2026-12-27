import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createVillaPetFeederModel } from '../src/villaPetFeederModel';
import { VILLA_PET_FEEDER_COLLIDERS as bodies, VILLA_PET_FEEDER_SITES as sites } from '../src/villaPetFeederLayout';
import { VillaPetFeeders } from '../src/villaPetFeeders';
import { advanceVillaPets, createVillaPets, feedVillaPet, VILLA_PET_LAWN, VILLA_PET_RADIUS as R, VILLA_PET_VISIT_ROUTE, type VillaPetFeedingPort, type VillaPetId } from '../src/villaPets';
import { VILLA_PET_REST_BOXES } from '../src/villaPetRoutine';
import { createVillaPetModel } from '../src/villaPetModel';
import { createVillaGarden } from '../src/villaGarden';
import { furnishVilla } from '../src/villaFurnishings';
import { villaDistanceToRoad } from '../src/villaDrivingCourse';
import { villaTerrainHeight } from '../src/villaEstateLayout';
import { createVillaPathColliders } from '../src/villaPathLights';
import { moveVillaPlayer, VILLA_SPAWN, VILLA_WALL_COLLIDERS, VILLA_RAILS, type VillaCollider } from '../src/villaWorld';
import type { VillaLifeMoment } from '../src/villaHouseClock';

const t=(minute:number,dayKey=400):VillaLifeMoment=>({mode:'custom',minute,dayKey,discontinuity:0});
function cross(f:VillaPetFeeders,minute:number) {f.advance(t(minute-1),-10);f.advance(t(minute),-9);}
const touches=(x:number,z:number,r:number,c:VillaCollider)=>c.minY<1.65&&c.maxY>.025&&x+r>=c.minX&&x-r<=c.maxX&&z+r>=c.minZ&&z-r<=c.maxZ;
function clear(scene:THREE.Scene) {
  const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>(),ts=new Set<THREE.Texture>();
  scene.traverse(o=>{if(o instanceof THREE.InstancedMesh)o.dispose();if(o instanceof THREE.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m);}});
  for(const m of ms){for(const v of Object.values(m))if(v instanceof THREE.Texture)ts.add(v);m.dispose();}ts.forEach(x=>x.dispose());gs.forEach(g=>g.dispose());scene.clear();
}

describe('actual lawn-to-food journey, not an abstract timer or a fabricated hand feed',()=>{
  let colliders: VillaCollider[], animals: ReturnType<typeof createVillaPetModel>, equipment: ReturnType<typeof createVillaPetFeederModel>;
  const stage=new THREE.Scene();
  beforeAll(()=>{
    // Extract the same kitchen beds, orchard trunks and patio furniture used by the world. No browser/WebGL.
    const yard=new THREE.Scene(), paint=new Proxy({}, {get:()=>()=>undefined,set:()=>true});
    vi.stubGlobal('document',{createElement:()=>({getContext:()=>paint})});
    try { colliders=[...VILLA_WALL_COLLIDERS,...VILLA_RAILS,...furnishVilla(yard).colliders,...createVillaGarden(yard).colliders,
      ...Object.values(VILLA_PET_REST_BOXES),...createVillaPathColliders(),...bodies]; }
    finally{vi.unstubAllGlobals();clear(yard);}
    animals=createVillaPetModel(stage);equipment=createVillaPetFeederModel(stage);
  },20_000);
  afterAll(()=>clear(stage));
  it('leaves spawn, the road, real beds, the established entrance route and all seven approach discs clear',()=>{
    const front=sites.flatMap(s=>s.hay?[s.bowl,s.hay]:[s.bowl]);
    expect(bodies).toHaveLength(7);expect(colliders.length).toBeGreaterThan(100);
    for(const [i,s] of sites.entries()) {
      for(const p of [s.bowl,...s.hay?[s.hay]:[]]){
        expect(p.approachX-R).toBeGreaterThan(VILLA_PET_LAWN.minX);expect(p.approachZ+R).toBeLessThan(VILLA_PET_LAWN.maxZ);
        expect(colliders.filter(c=>touches(p.approachX,p.approachZ,R,c)),s.id).toEqual([]);
        expect(Math.abs(villaTerrainHeight(p.approachX,p.approachZ))).toBeLessThan(.001);
      }
      const body=bodies[i];expect(colliders.filter(c=>c!==body && c.maxY>.025 && c.minY<body.maxY && c.maxX>body.minX && c.minX<body.maxX && c.maxZ>body.minZ && c.minZ<body.maxZ),s.id).toEqual([]);
      expect(villaDistanceToRoad(s.bowl.x,s.bowl.z)).toBeGreaterThan(5.5);expect(touches(VILLA_SPAWN.x,VILLA_SPAWN.z,R,body)).toBe(false);
      // Actual walking capsule, from spawn through the gap beside each installation to its +Z service side.
      const lane=s.bowl.x+.50, rear=s.bowl.z+s.binZ+s.binRadius+.42;let walker={...VILLA_SPAWN};
      for(const [x,z] of [[lane,20],[lane,rear],[s.bowl.x,rear]]) walker=moveVillaPlayer(walker,x-walker.x,z-walker.z,colliders);
      expect(Math.hypot(walker.x-s.bowl.x,walker.z-rear),s.id).toBeLessThan(.001);
      for(let j=1;j<VILLA_PET_VISIT_ROUTE.length;j++)for(let k=0;k<=12;k++){
        const a=VILLA_PET_VISIT_ROUTE[j-1],b=VILLA_PET_VISIT_ROUTE[j];
        expect(touches(a[0]+(b[0]-a[0])*k/12,a[1]+(b[1]-a[1])*k/12,R,body)).toBe(false);
      }
    }
    for(let i=0;i<front.length;i++)for(let j=i+1;j<front.length;j++) {
      if(sites.some(s=>s.hay && [s.hay,s.bowl].includes(front[i]) && [s.hay,s.bowl].includes(front[j]))) continue;
      expect(Math.hypot(front[i].approachX-front[j].approachX,front[i].approachZ-front[j].approachZ)).toBeGreaterThan(2*R+.08);
    }
  });
  it('seven pets walk/hop/land and put actual rendered muzzles into their own food, with no interpenetration or extra hand dishes',()=>{
    const f=new VillaPetFeeders(null),pets=createVillaPets(),clock=t(1110),visits=new Set<VillaPetId>();
    // Delay consumption, not dispatch. All seven now have a pre-existing, independently persisted serving.
    for(const m of [960,1080,1095,1110])cross(f,m);
    for(const s of sites)expect(f.offer(s.id),s.id).not.toBeNull();
    const port:VillaPetFeedingPort={offer:(id,hay)=>f.offer(id,hay),take:(id,meal)=>{
      const p=pets.pets.find(p=>p.id===id)!;expect(p.mode).toBe('bowl-eating');expect(p.y).toBeLessThan(.004);expect(p.wingFold).toBeLessThan(.02);
      expect(Math.hypot(p.x-meal.approachX,p.z-meal.approachZ)).toBeLessThan(.026);
      if(meal.food==='hay')return f.take(id,meal);
      expect(visits.has(id)).toBe(false);animals.update(pets.time,pets);equipment.update(f,pets.time);stage.updateMatrixWorld(true);
      expect(stage.getObjectByName(`${id}/food-plate`)!.visible).toBe(false);
      const served=stage.getObjectByName(`pet-feeders/${id}/serving`) as THREE.Mesh, head=stage.getObjectByName(`${id}/head/surface`) as THREE.Mesh;
      expect(served.visible).toBe(true);
      // Real mesh vertices in world coordinates, NOT authored target/pivot metadata. Restrict to the
      // beak/muzzle (the front midline of the head); that surface must be within 2 cm of an edible piece.
      const food=served.geometry.getAttribute('position'),skin=head.geometry.getAttribute('position'),v=new THREE.Vector3();
      const points=Array.from({length:food.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(food,i).applyMatrix4(served.matrixWorld));let best=Infinity;
      for(let i=0;i<skin.count;i++){
        if(skin.getZ(i)<(p.kind==='dog'?.110:.077)||Math.abs(skin.getX(i))>.032)continue;
        v.fromBufferAttribute(skin,i).applyMatrix4(head.matrixWorld);for(const q of points)best=Math.min(best,v.distanceToSquared(q));
      }
      expect(Math.sqrt(best),`${id} mouth-to-food`).toBeLessThan(.020);
      const ok=f.take(id,meal);if(ok)visits.add(id);return ok;
    }};
    for(let n=0;n<1300&&visits.size<sites.length;n++){
      const prior=pets.pets.map(p=>[p.x,p.z]);advanceVillaPets(pets,.20,colliders,undefined,{raining:false},clock,port);
      for(const [i,p] of pets.pets.entries()){
        expect(Math.hypot(prior[i][0]-p.x,prior[i][1]-p.z)).toBeLessThanOrEqual(.66*.20+1e-8);
        expect(bodies.some(c=>touches(p.x,p.z,R,c))).toBe(false);
        for(const other of pets.pets.slice(i+1))expect(Math.hypot(p.x-other.x,p.z-other.z)).toBeGreaterThanOrEqual(2*R+.05-1e-8);
      }
    }
    expect([...visits].sort(),JSON.stringify(pets.pets.map(p=>[p.id,p.x,p.z,p.routine,p.mode,p.shelterRoute,p.shelterReplan]))).toEqual(sites.map(s=>s.id).sort());
    expect(Object.values(f.snapshot().bowls).every(q=>!q)).toBe(true);expect(Object.values(f.snapshot().stocks)).toEqual(Array(7).fill(7));
    expect(pets.pets.every(p=>p.bowlFeedCount>=1 && p.feedCount===0)).toBe(true);
  },20_000);
  it('does not consume from a distance, through a hairline barrier, in rain or during sleep; the same waiting bowl survives',()=>{
    const f=new VillaPetFeeders(null),pets=createVillaPets(),dog=pets.pets[0];pets.pets=[dog];cross(f,450);const first=f.offer('dog');
    const wall:VillaCollider={minX:-20.9,maxX:-3,minZ:20.12,maxZ:20.121,minY:0,maxY:2};
    for(let n=0;n<50;n++)advanceVillaPets(pets,.2,[...colliders,wall],undefined,{raining:false},t(450),f);
    expect(f.offer('dog')).toBe(first);expect(dog.bowlFeedCount).toBe(0);
    for(let n=0;n<100;n++)advanceVillaPets(pets,.2,colliders,undefined,{raining:true},t(450),f);
    expect(f.offer('dog')).toBe(first);expect(dog.bowlFeedCount).toBe(0);
    for(let n=0;n<120;n++)advanceVillaPets(pets,.2,colliders,undefined,{raining:false},t(1380),f);
    expect(f.offer('dog')).toBe(first);expect(dog.bowlFeedCount).toBe(0);
    for(let n=0;n<1500&&f.offer('dog');n++)advanceVillaPets(pets,.2,colliders,undefined,{raining:false},t(450),f);
    expect(dog.bowlFeedCount).toBe(1);expect(f.offer('dog')).toBeNull();expect(dog.feedCount).toBe(0);
  },15_000);
  it('allows an actual rabbit to graze outside both the pellet schedule and the enabled state; nearby hand feeding remains independent',()=>{
    const f=new VillaPetFeeders(null),pets=createVillaPets(),rabbit=pets.pets.find(p=>p.id==='rabbit')!,clock=t(6*60+7);pets.pets=[rabbit];
    f.setEnabled(false);f.advance(clock);
    expect(f.offer(rabbit.id)).toBeNull();expect(f.offer(rabbit.id,true)?.food).toBe('hay');
    for(let n=0;n<700&&rabbit.bowlFeedCount===0;n++)advanceVillaPets(pets,.2,colliders,undefined,undefined,clock,f);
    expect(rabbit.bowlFeedCount).toBe(1);expect(f.station(rabbit.id).hayLevel).toBeCloseTo(.72);
    expect(f.snapshot().last).toBeNull();expect(f.snapshot().stocks.rabbit).toBe(8);expect(f.offer('rabbit-female',true)).not.toBeNull();
    for(let n=0;n<30;n++)advanceVillaPets(pets,.2,colliders,undefined,undefined,clock,f);
    const visitor={x:rabbit.x,y:0,z:rabbit.z-.42};advanceVillaPets(pets,.02,colliders,visitor,undefined,clock,f);
    expect(feedVillaPet(pets,'rabbit')).toBe(true);expect(rabbit.feedCount).toBe(1);expect(rabbit.bowlFeedCount).toBe(1);expect(f.snapshot().last).toBeNull();
  });
});
