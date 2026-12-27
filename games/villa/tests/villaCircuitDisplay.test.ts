import * as THREE from 'three';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createVillaActivities } from '../src/villaActivities.js';
import { createVillaDriving } from '../src/villaDriving.js';
import { createVillaSuv } from '../src/villaSuv.js';
import { createVillaCollection } from '../src/villaCollection.js';
import { createVillaCollectionModel } from '../src/villaCollectionModel.js';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';
import { VILLA_ROAD_SIGHT } from '../src/villaRoadSight.js';
import { CIRCUITS, advanceCircuit, armCircuit, circuitGhostAt, circuitPose,
  createCircuitTrial, type CircuitId } from '../src/villaCircuit.js';

const scene=new THREE.Scene();
const cars=['car','suv'] as const;
type Car=typeof cars[number];
const specifications={
  car:{name:'villa-vehicle',cx:.004,cy:.925,cz:.609,rake:.32,toe:.085,w:.446,h:.209},
  suv:{name:'villa-suv',cx:-.124,cy:1.19,cz:.634,rake:.57,toe:.19,w:.425,h:.135},
};
const poses={...createVillaActivities(),driving:createVillaDriving(),suv:createVillaSuv(),trial:createCircuitTrial()};
const collection=createVillaCollection(null);
let update:(id:Car)=>void;

beforeAll(()=>{
  const car=createVillaVehicle(scene),suv=createVillaSuvModel(scene);
  indexVillaRigidSurfaces(scene);
  const exhibition=createVillaCollectionModel(scene);
  update=(id)=>{
    car.update(1,poses);suv.update(1,poses);
    exhibition.update(1,{collection,poses,active:id});
    scene.updateMatrixWorld(true);
  };
  update('car');
},10000);
afterAll(()=>{
  const materials=new Set<THREE.Material>();
  scene.traverse(o=>{
    if(!(o instanceof THREE.Mesh))return;
    o.geometry.dispose();
    for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
  });
  for(const m of materials){
    for(const x of Object.values(m))if(x instanceof THREE.Texture)x.dispose();
    m.dispose();
  }
  scene.clear();
});

function move(id:Car,track:CircuitId,s:number) {
  Object.assign(id==='car'?poses.driving:poses.suv,circuitPose(track,s));
  update(id);
}

function countTint(g:THREE.BufferGeometry,hex:number){
  const c=g.getAttribute('color'), ink=new THREE.Color(hex);
  let count=0;
  for(let i=0;i<g.drawRange.count;i++){
    if(Math.abs(c.getX(i)-ink.r)+Math.abs(c.getY(i)-ink.g)+Math.abs(c.getZ(i)-ink.b)<1e-5)count++;
  }
  return count;
}

describe.each(cars)('%s installed circuit display',id=>{
  const spec=specifications[id];
  it('keeps both surveyed routes on physical glass and the gold pointer visible from the actual driver seat',()=>{
    const root=scene.getObjectByName(spec.name)!;
    const chart=root.getObjectsByProperty('isMesh',true).find(o=>o.userData.kind==='navigation-chart') as THREE.Mesh<THREE.BufferGeometry>;
    const cursor=root.getObjectByName('estate-position-on-glass');
    const home=chart.geometry, range={...home.drawRange}, material=chart.material;
    const old=home.getAttribute('position') as THREE.BufferAttribute, version=old.version;
    const visible=()=>{
      let n=0;root.traverseVisible(o=>{if(o instanceof THREE.Mesh)n++;});return n;
    };
    const before=visible();
    for(const track of ['shanghai','nordschleife'] as const){
      move(id,track,-45);
      const g=chart.geometry;
      expect(g).not.toBe(home);expect(chart.material).toBe(material);
      expect(visible()).toBeLessThanOrEqual(before);
      if(cursor)expect(cursor.visible).toBe(false);
      const p=g.getAttribute('position') as THREE.BufferAttribute;
      expect(countTint(g,0xffbd59)).toBe(12);
      expect(countTint(g,0x4de7ec)).toBe(0);
      const eye=VILLA_ROAD_SIGHT[id],from=root.localToWorld(new THREE.Vector3(eye.x,eye.y,eye.z));
      // Target the inside of the local heading arrow, close to its tip.
      const point=chart.localToWorld(new THREE.Vector3().fromBufferAttribute(p,g.drawRange.count-6));
      const target=chart.localToWorld(new THREE.Vector3().fromBufferAttribute(p,g.drawRange.count-5));
      point.lerp(target,.27);
      const v=chart.localToWorld(new THREE.Vector3().fromBufferAttribute(p,g.drawRange.count-4));
      point.lerp(v,.14);
      const hit=new THREE.Raycaster(from,point.sub(from).normalize()).intersectObject(root,true).find(h=>h.object.visible);
      expect(hit?.object===chart).toBe(true);
      expect(hit!.faceIndex!).toBeGreaterThanOrEqual(g.drawRange.count/3-2);
      const steady=p.version;update(id);expect(p.version).toBe(steady);
      for(const s of [0,360,700,1630,3201,CIRCUITS[track].metres-.1]){
        move(id,track,s);
        expect(chart.geometry===g).toBe(true);
        expect(g.getAttribute('position')===p).toBe(true);
        expect(g.drawRange.count).toBeLessThanOrEqual(p.count);
        expect(p.updateRanges[0].count).toBeLessThan(3600);
        expect(p.updateRanges[0].start).toBeGreaterThan(0);
        let escape=0;
        for(let i=0;i<g.drawRange.count;i++){
          const x=p.getX(i)-spec.cx,y=p.getY(i)-spec.cy;
          const z=p.getZ(i)-spec.cz-spec.rake*y-spec.toe*x;
          escape=Math.max(escape,Math.abs(x)-spec.w/2,Math.abs(y)-spec.h/2,z,-.0024-z);
        }
        expect(escape).toBeLessThan(1e-6);
      }
    }
    Object.assign(poses.driving,createVillaDriving());Object.assign(poses.suv,createVillaSuv());update(id);
    expect(chart.geometry===home).toBe(true);expect(home.drawRange).toEqual(range);
    expect(home.getAttribute('position')===old).toBe(true);expect(old.version).toBe(version);
    if(cursor)expect(cursor.visible).toBe(true);
  });
});

it('follows the best lap at the live clock, respecting car and replay visibility',()=>{
  const track='shanghai',trial=poses.trial;
  armCircuit(trial,track,'car');
  let s=-.5;
  while(s<CIRCUITS[track].metres+1){
    const a=circuitPose(track,s),b=circuitPose(track,s+1.5);
    advanceCircuit(trial,'car',a,b,.05);s+=1.5;
  }
  expect(trial.best).toBeTruthy();expect(circuitGhostAt(trial)).toBeTruthy();
  trial.ghost=true;
  move('suv',track,0);move('car',track,0);
  const mapped=(id:Car)=>(scene.getObjectByName(specifications[id].name)!.getObjectsByProperty('isMesh',true).find(o=>o.userData.kind==='navigation-chart') as THREE.Mesh).geometry;
  const g=mapped('car');
  expect(countTint(g,0x4de7ec)).toBe(12);
  expect(countTint(mapped('suv'),0x4de7ec)).toBe(0);
  trial.elapsed=85;update('car');expect(countTint(g,0x4de7ec)).toBe(6);
  trial.ghost=false;update('car');expect(countTint(g,0x4de7ec)).toBe(0);
  trial.ghost=true;trial.phase='invalid';update('car');expect(countTint(g,0x4de7ec)).toBe(0);
});
