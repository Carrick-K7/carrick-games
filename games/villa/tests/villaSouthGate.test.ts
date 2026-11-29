import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createVillaSouthGate } from '../src/villaSouthGate.js';
import { VILLA_SOUTH_GATE as G, isVillaPoweredGateLeaf } from '../src/villaSouthGateLayout.js';
import { VILLA_ESTATE_BOUNDS as B, villaTerrainGroundHeight } from '../src/villaEstateLayout.js';
import { createVillaEstateFence } from '../src/villaTerrainModel.js';
import { VILLA_SOUTH_ROAD_SAMPLES } from '../src/villaDrivingCourse.js';
import { VILLA_ROAD_SPECS } from '../src/villaFleet.js';
import { villaCollides } from '../src/villaWorld.js';

const scene=new THREE.Group(), wood=new THREE.MeshStandardMaterial();
let gate:ReturnType<typeof createVillaSouthGate>,fence:ReturnType<typeof createVillaEstateFence>;
const far={x:0,z:10}, people={x:G.x,z:G.z-4}, y0=()=>villaTerrainGroundHeight(G.x,G.z);
const ray=(x:number,y:number,z:number,dx:number,dy:number,dz:number,target:THREE.Object3D)=>new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,dy,dz),0,200).intersectObject(target,true)[0];
const reset=()=>{gate.update(0,far,{},0);gate.update(6,far,{},0);gate.update(0,far,{},0);scene.updateMatrixWorld(true);};
beforeAll(()=>{gate=createVillaSouthGate(scene);fence=createVillaEstateFence(scene,wood);scene.updateMatrixWorld(true);});
afterAll(()=>{const mats=new Set<THREE.Material>();scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);}});for(const m of mats)m.dispose();scene.clear();});

describe('far end of the historic south drive',()=>{
  it('cuts precisely one opening in both the old structural timber and its real collision chunks',()=>{
    const furthest=VILLA_SOUTH_ROAD_SAMPLES.reduce((a,b)=>a.z>b.z?a:b);
    expect(Math.abs(furthest.x-G.x)).toBeLessThan(.06);expect(G.z-furthest.z).toBeGreaterThan(10);expect(G.z-B.maxZ).toBeCloseTo(.3,6);
    const fenceMesh=scene.getObjectByName('villa-estate-fence')!;
    for(const x of [G.x,G.x-5,G.x+5]){
      expect(ray(x,villaTerrainGroundHeight(x,G.z)+.9,G.z-1,0,0,1,fenceMesh)).toBeUndefined();
      expect(fence.colliders.some(c=>x>=c.minX&&x<=c.maxX&&G.z>=c.minZ&&G.z<=c.maxZ)).toBe(false);
    }
    for(const sign of [-1,1]){const x=G.x+sign*(G.fenceHalf+1.20);expect(ray(x,villaTerrainGroundHeight(x,G.z)+.9,G.z-1,0,0,1,fenceMesh)).toBeDefined();}
  });
  it('spans the actual two lanes with a curved intrados, grounded piers and front-to-back arch thickness',()=>{
    const fixed=gate.root.getObjectByName('gate/masonry-and-fittings')!, y=y0();
    const heights=[-5.5,-3,0,3,5.5].map(dx=>ray(G.x+dx,y+2.4,G.z,0,1,0,fixed)?.point.y??0);
    expect(heights[2]-y).toBeGreaterThan(4.7);expect(heights[2]-heights[4]).toBeGreaterThan(.8);
    expect(heights[3]).toBeCloseTo(heights[1],4);expect(heights[4]).toBeCloseTo(heights[0],4);
    const head=heights[2]+.25;
    const front=ray(G.x,head,G.z-3,0,0,1,fixed)!,back=ray(G.x,head,G.z+3,0,0,-1,fixed)!;
    expect(back.point.z-front.point.z).toBeGreaterThan(1.2);
    for(const sign of [-1,1]){const hi=ray(G.x+sign*6.86,y+6,G.z+.52,0,-1,0,fixed)!;expect(hi.point.y-y).toBeGreaterThan(3.99);
      expect(ray(G.x+sign*6.86,y+.03,G.z-2,0,0,1,fixed)).toBeDefined();}
  });
  it('shows openwork through the closed gate and has an actually raised jointed bronze medallion',()=>{
    reset();const leaves=gate.root.children.filter(o=>o.name.endsWith('sliding-wing'));
    const see=(dx:number,h:number)=>new THREE.Raycaster(new THREE.Vector3(G.x+dx,y0()+h,G.z-2),new THREE.Vector3(0,0,1),0,3).intersectObjects(leaves,true)[0];
    let air=0,metal=0;for(let i=0;i<400;i++){if(see(-5.5+11*(i+.41)/400,1.0))metal++;else air++;}expect(air).toBeGreaterThan(275);expect(metal).toBeGreaterThan(32);
    const crest=see(.47,1.21);expect(crest).toBeDefined();const mat=(crest.object as THREE.Mesh).material as THREE.Material;
    expect(mat.name).toMatch(/bronze/);expect(crest.point.z).toBeLessThan(G.z-.095);
  });
  it('beds both roller guides on the actual crossfall, with no level rail floating above one lane',()=>{
    const fixed=gate.root.getObjectByName('gate/masonry-and-fittings')!;
    for(const dx of [-4,-2,0,2,4]){const x=G.x+dx,y=villaTerrainGroundHeight(x,G.z);
      const top=ray(x,y+.27,G.z,0,-1,0,fixed)!.point.y;
      expect(top-y).toBeGreaterThan(.055);expect(top-y).toBeLessThan(.075);
    }
  });
  it('opens continuously from either approach, holds for stopped road users and closes only after the crossing clears',()=>{
    for(const dir of [-1,1]){
      reset();const ids=gate.colliders.slice(),near={x:G.x,z:G.z+dir*16,speed:3},contact=gate.colliders.filter(isVillaPoweredGateLeaf);expect(contact).toHaveLength(2);
      for(const spec of Object.values(VILLA_ROAD_SPECS))expect(spec.blocked({x:G.x,z:G.z,yaw:0},gate.colliders)).toBe(true);
      let previous=0;
      for(let k=1;k<=120;k++){gate.update(k/40,far,{suv:near},0);const v=gate.openFraction;expect(v).toBeGreaterThanOrEqual(previous);expect(v-previous).toBeLessThan(.018);previous=v;}
      expect(gate.openFraction).toBe(1);scene.updateMatrixWorld(true);
      for(const leaf of gate.root.children.filter(o=>o.name.endsWith('sliding-wing'))){
        const box=new THREE.Box3().setFromObject(leaf,true),c=leaf.userData.collider;expect(c.minX).toBeCloseTo(box.min.x,4);expect(c.maxY).toBeCloseTo(box.max.y,4);
      }
      expect(contact.every(c=>c.maxX<G.x-6.1||c.minX>G.x+6.1)).toBe(true);
      for(const spec of Object.values(VILLA_ROAD_SPECS))for(const x of [G.x-2.5,G.x,G.x+2.5])expect(spec.blocked({x,z:G.z,yaw:0},[...gate.colliders,...fence.colliders])).toBe(false);
      for(let k=121;k<=240;k++)gate.update(k/40,people,{},1);
      expect(gate.openFraction).toBe(1);expect(villaCollides({...people,z:G.z,y:y0()},gate.colliders,1.75)).toBe(false);
      for(let k=241;k<=311;k++)gate.update(k/40,far,{},1);expect(gate.openFraction).toBe(1);
      for(let k=312;k<=535;k++)gate.update(k/40,far,{},1);expect(gate.openFraction).toBe(0);
      expect(gate.colliders.every((v,i)=>v===ids[i])).toBe(true);
    }
  });
});
