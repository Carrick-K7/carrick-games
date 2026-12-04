import * as THREE from 'three';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createVillaPetModel } from '../src/villaPetModel.js';
import { createVillaPetFeederModel } from '../src/villaPetFeederModel.js';
import { isFixedRoomPart, getTriangles } from './villaInteriorContactBake.js';
import { requiredCasters } from './bake-exterior-sun.mjs';
import { mirrorPetFurniture } from './bake-room-mirrors-render.mjs';

// Exercise the real scene graph – not a mock dish which has none of the wheel,
// food, moving eyes, loose hay or shared coat material of this installation.
const scene=new THREE.Scene();const surfaces:THREE.Mesh[]=[];
const bed=(area:string)=>`Villa pet rest furniture/${area}/surface`;
const powder='pet-feeders/feeder-powdercoat',hardware='pet-feeders/feeder-brushed-hardware',glass='pet-feeders/feeder-clear-canisters';
beforeAll(()=>{
  createVillaPetModel(scene,{withRestPlaces:true});createVillaPetFeederModel(scene);scene.updateMatrixWorld(true);
  scene.traverse(o=>{if(o instanceof THREE.Mesh)surfaces.push(o);});
});
afterAll(()=>{
  const used=new Set<THREE.Material>(),maps=new Set<THREE.Texture>();for(const o of surfaces){o.geometry.dispose();if(o instanceof THREE.InstancedMesh)o.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])used.add(m);}
  for(const m of used){for(const v of Object.values(m))if(v instanceof THREE.Texture)maps.add(v);m.dispose();}maps.forEach(m=>m.dispose());scene.clear();
});
const path=(o:THREE.Object3D)=>{const p=[];for(let n:THREE.Object3D|null=o;n&&n!==scene;n=n.parent)p.unshift(n.name);return JSON.stringify(p);};
const sorted=(xs:string[])=>[...xs].sort();
const mesh=(name:string)=>scene.getObjectByName(name) as THREE.Mesh;
it('admits exactly five permanent opaque pet surfaces to the real sunlight allowlist, not an animal or a share-material wheel',()=>{
  const allowed=new Set(requiredCasters.map(p=>JSON.stringify(p)));
  const selected=surfaces.filter(o=>allowed.has(path(o)));
  expect(sorted(selected.map(o=>o.name))).toEqual(sorted([bed('living'),bed('garage'),bed('garden'),powder,hardware]));
  for(const o of selected){expect(o.castShadow && o.receiveShadow && !Array.isArray(o.material) && !o.material.transparent && o.geometry.userData.villaRigidBatch===true).toBe(true);}
  expect(mesh('dog/body/surface').material).toBe(mesh(bed('living')).material);
  expect(mesh('pet-feeders/meter-wheels').material).toBe(mesh(hardware).material);
  expect(surfaces.filter(o=>o.castShadow)).toHaveLength(5); // no material-wide permission changed
});
it('keeps only the two roofed fixed furnishing batches for contact, not outdoor or pet transient geometry',()=>{
  expect(sorted(surfaces.filter(isFixedRoomPart).map(o=>o.name))).toEqual(sorted([bed('living'),bed('garage')]));
  const [downstairs,upstairs]=getTriangles(scene);expect(downstairs.length).toBeGreaterThan(900);expect(upstairs.length).toBe(0);
  let stool=false,garage=false;for(let i=0;i<downstairs.length;i+=3){stool||=downstairs[i]<0&&downstairs[i+1]>.24;garage||=downstairs[i]>40;}
  expect(stool&&garage).toBe(true);
});
it('mirror capture keeps the three opaque rest batches, two chassis finishes and clear jar only, even with future children',()=>{
  const targets=scene.getObjectByName('pet-feeders/fixtures')!, mounted=mesh(hardware);
  const future=new THREE.Group(), child=new THREE.Group();targets.add(future);mounted.add(child);
  try{
    const {roots,excluded}=mirrorPetFurniture(scene),drop=new Set(excluded);
    const kept=surfaces.filter(o=>{for(let n:THREE.Object3D|null=o;n&&n!==scene;n=n.parent){if(drop.has(n))return false;if(n.parent===scene)return roots.has(n);}return false;});
    expect(sorted(kept.map(o=>o.name))).toEqual(sorted([bed('living'),bed('garage'),bed('garden'),powder,hardware,glass]));
    expect(drop.has(future)&&drop.has(child)).toBe(true);
    const jar=mesh(glass), mat=jar.material as THREE.MeshStandardMaterial;expect(mat.transparent&&!jar.castShadow).toBe(true);
    mat.transparent=false;try{expect(()=>mirrorPetFurniture(scene)).toThrow(/Invalid fixed mesh/);}finally{mat.transparent=true;}
    const copy=jar.clone();targets.add(copy);try{expect(()=>mirrorPetFurniture(scene)).toThrow(/ambiguous/);}finally{targets.remove(copy);}
  }finally{targets.remove(future);mounted.remove(child);}
});
