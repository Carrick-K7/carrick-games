import {afterAll, expect,it,vi} from 'vitest';
import * as THREE from 'three';
import {createVillaEnvelope,type VillaSurfaces} from '../src/villaEnvelope.js';
import {createVillaStairAndGuards} from '../src/villaCirculationModel.js';
import {villaGuardStock} from '../src/villaTerraceGuard.js';
import {VillaCloseStock} from '../src/villaCloseStock.js';
import {VillaModelBuilder} from '../src/villaModel.js';
import {createVillaGarden} from '../src/villaGarden.js';
import {indexVillaRigidSurfaces} from '../src/villaIndexedSurface.js';

const scene=new THREE.Scene();
const materials=Object.fromEntries(['oak','stone','plaster','glass','bronze','roof'].map(name=>
  [name,new THREE.MeshStandardMaterial({name,transparent:name==='glass'})])) as VillaSurfaces;
const shell=createVillaEnvelope(scene,materials);
const stock=new VillaCloseStock(),rails=villaGuardStock();
const stair=createVillaStairAndGuards(scene,materials,undefined,rails);
const b=new VillaModelBuilder(scene,'local-fixture',stock);
stock.model(()=>b.box(-8,1,4,.01,.05,.1,materials.roof,0),()=>b.box(-8,1,4,.02,.05,.1,materials.roof));
const test=b.finish().children[0] as THREE.Mesh;
stock.include(rails);
scene.updateMatrixWorld(true);
indexVillaRigidSurfaces(scene);stock.withFine(()=>indexVillaRigidSurfaces(scene));
const guard=stair.children.find(c=>(c as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.name==='guard/aged-bronze') as THREE.Mesh;
const glass=stair.children.find(c=>(c as THREE.Mesh).material===materials.glass) as THREE.Mesh;
const camera=new THREE.PerspectiveCamera(68,16/9);
type XYZ=[number,number,number];
const hits=(root:THREE.Object3D,p:XYZ,d:XYZ,far=1)=>new THREE.Raycaster(new THREE.Vector3(...p),new THREE.Vector3(...d),0,far).intersectObject(root,true);
const front=(x:number,y:number,z=11.63)=>hits(guard,[x,y,z],[0,0,-1])[0]?.point.z;
const down=(x:number,z:number,y=7.45)=>hits(shell,[x,y,z],[0,-1,0],.6)[0]?.point.y;
const tris=(g:THREE.BufferGeometry)=>(g.index?.count??g.getAttribute('position').count)/3;
const released=vi.fn();
stock.withFine(parts=>parts.forEach(({near})=>near.addEventListener('dispose',released)));
afterAll(()=>{
  const mats=new Set<THREE.Material>(Object.values(materials)), textures=new Set<THREE.Texture>();
  scene.traverse(c=>{if(c instanceof THREE.Mesh){
    c.geometry.dispose();for(const m of Array.isArray(c.material)?c.material:[c.material])mats.add(m);
  }});
  mats.forEach(m=>{for(const p of Object.values(m))if(p instanceof THREE.Texture)textures.add(p);m.dispose();});
  textures.forEach(t=>t.dispose());scene.clear();
  expect(released).toHaveBeenCalledTimes(3);
});

it('retains a real 18 mm ply on both LODs with an open 17 mm daylight joint and no floating plates',()=>{
  const glassline=(x:number,z:number,d:number)=>hits(glass,[x,4.06,z],[0,0,d],.45)[0];
  const probe=()=>{
    const a=glassline(-6.746,11.65,-1),b=glassline(-6.746,11.23,1);
    expect(a.point.z-b.point.z).toBeCloseTo(.018,5);
    expect(a.uv!.x).toBeCloseTo(-1,4);expect(b.uv!.x).toBeCloseTo(-1,4);
    expect(glassline(-6.612,11.65,-1)).toBeUndefined();
    expect(glassline(-6.638,11.65,-1)).toBeDefined();
    for(const y of [3.655,3.669,3.68,3.708,3.74,3.755])expect(front(-6.523,y)).toBeGreaterThan(11.464);
  };
  probe();stock.withFine(probe);
});

it('places a real recessed socket inside each of the opposed retaining buttons',()=>{
  stock.withFine(()=>{
    const x=-6.5175;
    for(const side of [1,-1]){
      const z=(a:number)=>side*(hits(guard,[a,3.726,11.45+side*.16],[0,0,-side])[0].point.z-11.45);
      expect(z(x+.00024)).toBeCloseTo(.02550,5);
      expect(z(x+.006)).toBeCloseTo(.02905,5);
      expect(z(x-.016)).toBeCloseTo(.024,5);
    }
    const p=guard.geometry.getAttribute('position');
    expect(guard.geometry.getAttribute('color').count).toBe(p.count);
    if(process.env.VILLA_ROOF_REPORT)console.log({metal:tris(guard.geometry),laminate:tris(glass.geometry)});
    expect(tris(guard.geometry)).toBeGreaterThan(100000);
    expect(tris(guard.geometry)).toBeLessThan(250000);
  });
});

it('lands the roof and balcony return mitres at matched heights within 0.1 mm',()=>{
  const top=(x:number,z:number,y:number)=>hits(guard,[x,y+.12,z],[0,-1,0],.22)[0].point.y;
  stock.withFine(()=>{
    for(const [x,z,y,s,t] of [[1.45,11.45,4.7,1,1],[-11.45,11.45,4.7,-1,1],
      [-24.15,-18.15,8.30,-1,-1],[28.15,-18.15,8.30,1,-1],[28.15,8.95,8.30,1,1],[-24.15,8.95,8.30,-1,1]]){
      for(const d of [-.016,-.003,.002,.011,.027]){
        const u=top(x+s*(d-.0001),z+t*d,y),v=top(x+s*d,z+t*(d-.0001),y);
        expect(Math.abs(u-v)).toBeLessThan(.0001);expect(u-y).toBeGreaterThan(.012);
      }
    }
  });
});

it('uses the correct local stock per eye and restores all original indexed geometry even if drawing fails',()=>{
  const distant=[guard,glass,test].map(m=>m.geometry);
  const selected=()=>[guard,glass,test].map((m,i)=>m.geometry!==distant[i]);
  camera.position.set(28,8.85,-12.4);
  expect(()=>stock.draw(camera,()=>{expect(selected()).toEqual([true,true,false]);throw Error('pass aborted');})).toThrow('pass aborted');
  expect(selected()).toEqual([false,false,false]);
  camera.position.set(2,3.96,10.943);
  stock.draw(camera,()=>expect(selected()).toEqual([true,true,true]));
  camera.position.set(28,9,-42);
  stock.draw(camera,()=>expect(selected()).toEqual([false,false,false]));
  camera.setFocalLength(74);
  stock.draw(camera,()=>expect(selected()).toEqual([true,true,false]));
  expect(selected()).toEqual([false,false,false]);
  expect(()=>stock.include(rails)).toThrow('Duplicate stock');
});

it('cuts real channels inside the guard without disturbing finished levels, stair and elevator voids',()=>{
  for(const [x,z,top] of [[-2.34,11.365,3.60],[4.64,-18.065,7.20],[15.94,8.865,7.20]]){
    expect(down(x,z,top+.16)).toBeCloseTo(top-.00665,5);
    expect(down(x,z+.016,top+.16)).toBeCloseTo(top-.0003,5);
    expect(down(x,z-.091,top+.16)).toBeCloseTo(top,4);
  }
  expect(down(28.065,1.79)).toBeCloseTo(7.19335,5);
  expect(down(-24.065,-6.45)).toBeCloseTo(7.19335,5);
  expect(down(1.04,-4.84)).toBeUndefined();
  expect(down(4.65,-4.84)).toBeUndefined();
  const foot=hits(shell,[-4.5,3.508,12],[0,0,-1])[0];
  expect(foot.point.z).toBeCloseTo(11.524,5);
  expect(hits(shell,[-4.5,3.396,12],[0,0,-1])[0].point.z).toBeCloseTo(11.514,5);
});

it('closes the stair lantern in stone, preserving the actual north door and both window reveals',()=>{
  expect(hits(shell,[-1.8,8.45,-13.34],[1,0,0])[0].point.x).toBeCloseTo(-1.286,5);
  expect(hits(shell,[3.97,8.83,-13.78],[-1,0,0])[0].point.x).toBeCloseTo(3.406,5);
  expect(hits(shell,[3.034,8.82,-14.86],[0,0,1])[0].point.z).toBeCloseTo(-14.436,5);
  for(const x of [-.68,-.22,.52,1.061])expect(hits(shell,[x,8.81,-14.78],[0,0,1])).toHaveLength(0);
  expect((hits(shell,[-1.8,8.47,-8],[1,0,0])[0].object as THREE.Mesh).material).toBe(materials.glass);
});

it('keeps the actual climbing cherry, including leaves and fruit stalks, clear of the projecting balcony',()=>{
  const garden=new THREE.Group();
  scene.add(garden);createVillaGarden(garden);
  let count=0,nearest=Infinity;
  garden.updateMatrixWorld(true);
  garden.traverse(m=>{
    if(!(m instanceof THREE.Mesh))return;
    const p=m.geometry.getAttribute('position'),v=new THREE.Vector3();
    for(let k=0;k<p.count;k++){
      v.fromBufferAttribute(p,k).applyMatrix4(m.matrixWorld);
      if(v.x<=-11||v.x>=-4.8||v.y<3.25||v.y>5.75||v.z<9||v.z>15)continue;
      nearest=Math.min(nearest,v.z);count++;
    }
  });
  expect(count).toBeGreaterThan(1000);
  if(process.env.VILLA_ROOF_REPORT)console.log({count,nearest});
  expect(nearest).toBeGreaterThan(11.62);
});

it('carries the stone course through the outside corners, including the return under the landing',()=>{
  for(const [x,z,s,t] of [[-24.4,-18.4,-1,-1],[-24.4,9.2,-1,1],[28.4,9.2,1,1]]){
    for(const d of [.025,.098,.205])for(const e of [-.0002,.0002])
      expect(down(x+d*s,z+(d+e)*t)).toBeCloseTo(7.115,4);
  }
  const sight=hits(shell,[-1.27,7.305,-14.71],[0,0,1],.46)[0];
  expect(sight.point.z).toBeCloseTo(-14.449,4);
  expect(hits(shell,[-5.12,3.1,10.23],[0,1,0],.5)[0].point.y).toBeCloseTo(3.386,4);
  expect(hits(shell,[-5.12,3.1,10.185],[0,1,0],.5)[0].point.y).toBeCloseTo(3.39825,4);
});
