import * as THREE from 'three';
import {afterAll,expect,it} from 'vitest';
import { VILLA_HOME_LIGHTS } from '../src/villaHome.js';
import { createVillaHomeModel } from '../src/villaHomeModel.js';
import { VILLA_ALL_RAMPS, VILLA_BLOCKS } from '../src/villaWorld.js';
import { ceilingStock } from '../src/villaOpalStock.js';
import { opalMeridians } from '../src/villaOpalData.js';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';

const scene=new THREE.Scene(),detail=ceilingStock(),home=createVillaHomeModel(scene,detail);
const lights=scene.getObjectByName('villa-room-light-fixtures')!;
const parts=lights.children.filter(o=>o instanceof THREE.Mesh) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[];
indexVillaRigidSurfaces(scene);
detail.withFine(()=>indexVillaRigidSurfaces(scene));
scene.updateMatrixWorld(true);
const floor=(id:string)=>VILLA_HOME_LIGHTS.find(r=>r.id===id)!;
const domestic=VILLA_HOME_LIGHTS.filter(r=>['living','tea-room','east-lounge','master','guest','reading-hall','study','massage'].includes(r.id));
// Bin the merged near fixture stock in its own XZ plane, once. A vertical
// ray only needs triangles whose projected bounds touch its cell. Use the
// same geometry attributes and Three intersection as a full batch cast.
const cells=new Map<THREE.BufferGeometry,Map<number,THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>>>();
function bin(source:typeof parts[number]){
  const g=source.geometry,p=g.getAttribute('position'),idx=g.index;
  const list=new Map<number,number[]>();
  const count=idx?.count??p.count;
  for(let i=0;i<count;i+=3){
    const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2;
    const x0=Math.floor(Math.min(p.getX(a),p.getX(b),p.getX(c))-1e-6);
    const x1=Math.floor(Math.max(p.getX(a),p.getX(b),p.getX(c))+1e-6);
    const z0=Math.floor(Math.min(p.getZ(a),p.getZ(b),p.getZ(c))-1e-6);
    const z1=Math.floor(Math.max(p.getZ(a),p.getZ(b),p.getZ(c))+1e-6);
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const key=4096*x+z;
      let ids=list.get(key);
      if(!ids){ids=[];list.set(key,ids);}
      ids.push(a,b,c);
    }
  }
  expect(source.matrixWorld.equals(new THREE.Matrix4())).toBe(true);
  const local=new Map<number,typeof source>();
  for(const [key,ids] of list){
    const cell=new THREE.BufferGeometry();
    for(const field of ['position','normal','uv'])cell.setAttribute(field,g.getAttribute(field));
    // The parent sphere encloses every subset. Avoid rescanning the
    // entire position buffer when a ray first reaches a fresh cell.
    if(!g.boundingSphere)g.computeBoundingSphere();
    cell.boundingSphere=g.boundingSphere;
    local.set(key,new THREE.Mesh(cell.setIndex(ids),source.material));
  }
  cells.set(g,local);
  return local;
}

function cast(x:number,y:number,z:number,dy:number,min=0,far=.75){
  const key=4096*Math.floor(x)+Math.floor(z),local:typeof parts=[];
  for(const m of parts){
    const o=(cells.get(m.geometry)??bin(m)).get(key);
    if(o)local.push(o);
  }
  return new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(0,dy,0),min,far).intersectObjects(local,false);
}
afterAll(()=>{
  for(const group of cells.values())for(const m of group.values())m.geometry.dispose();
  cells.clear();
  const materials=new Set<THREE.Material>();
  scene.traverse(o=>{
    if(o instanceof THREE.Mesh){
      o.geometry.dispose();
      for(const m of [o.material].flat())materials.add(m);
    }
  });
  for(const m of materials)m.dispose();
});

it('seats all domestic shoulders in the plaster with the two glass faces still in their original circuit',()=>{
  const distant=parts.map(o=>o.geometry);
  let fixtures=0;
  detail.withFine(()=>{
    for(const room of domestic)for(const p of room.fixtures){
      const s=room.id==='tea-room'?1.13:room.id==='master'||room.id==='guest'?.83:1;
      const underside=(r:number)=>cast(p.x+r*s,p.y-.23,p.z,1)[0]!;
      const rose=underside(.453);
      expect(rose.point.y).toBeCloseTo(room.floor*3.6+3.30-.0217,4);
      expect(rose.object.material.name).toBe('indoor light / fired enamel');
      expect(underside(.4).object.material.name).toBe('indoor light / spun satin');
      expect(underside(.12).object.material).toBe(home.glow(room.id));
      expect(underside(.222).object.material).toBe(home.glow(room.id));
      expect(underside(.151).uv!.x).toBeLessThanOrEqual(-11);
      expect(underside(.235).uv!.y).toBeGreaterThan(5);
      expect(underside(.03).point.y).toBeCloseTo(p.y-.132,3);
      expect(underside(.534)).toBeUndefined();
      fixtures++;
    }
  });
  expect(fixtures).toBe(14);
  const eye=new THREE.PerspectiveCamera();
  eye.position.set(1,1.6,138);
  detail.draw(eye,()=>parts.forEach((o,i)=>expect(o.geometry).toBe(distant[i])));
  parts.forEach((o,i)=>expect(o.geometry).toBe(distant[i]));
});

it('secures the recessed twin and its two support points to solid slab, never to an opening',()=>{
  detail.withFine(()=>{
    for(const id of ['gallery-0','gallery-1','cinema']){
      const room=floor(id),h=room.floor*3.6+3.30;
      for(const p of room.fixtures)for(const d of [-.148,.148]){
        const x=p.x+d;
        const panel=VILLA_BLOCKS.some(v=>v.assembly==='storey-slab'&&Math.abs(v.y-v.h/2-h-.1)<1e-5&&
           Math.abs(x-v.x)+.051<v.w/2&&Math.abs(p.z-v.z)+.051<v.d/2);
        expect(panel,id).toBe(true);
        const hole=VILLA_ALL_RAMPS.some(r=>x>r.minX-.051&&x<r.maxX+.051&&p.z>Math.min(r.startZ,r.endZ)&&p.z<Math.max(r.startZ,r.endZ));
        expect(hole).toBe(false);
        const socket=cast(x+.036,h-.05,p.z,1,0,.054)[0]!;
        expect(socket.object.material.name).toBe('indoor light / fired enamel');
        expect(socket.point.y).toBeGreaterThan(h-.026);
        const opening=cast(x+.006,p.y-.13,p.z,1)[0]!;
        expect(opening.object.material).toBe(home.glow(id));
        expect(opening.point.y).toBeCloseTo(p.y+.004,3);
      }
    }
  });
});

it('keeps a captive fluted lens across all four widths, including the five garage lamps',()=>{
  detail.withFine(()=>{
    for(const [id,w] of [['kitchen',.94],['gym',1.18],['snooker',1.90],['garage',2.45]] as const){
      for(const p of floor(id).fixtures){
        const bottom=(x:number,z:number)=>cast(p.x+x,p.y-.16,p.z+z,1)[0]!;
        const glass=bottom(0,.00525);
        expect(glass.object.material).toBe(home.glow(id));
        expect(glass.uv!.x).toBeCloseTo(-13.5);
        expect(bottom(0,0).point.y-glass.point.y).toBeGreaterThan(.003);
        expect(bottom(w/2-.003,0).object.material.name).toBe('indoor light / spun satin');
        const y=id==='garage'?7.4055:3.3;
        const socket=cast(p.x+w*.31+.019,y-.04,p.z,1,0,.042)[0]!;
        expect(socket.object.material.name).toBe('indoor light / spun satin');
        expect(socket.point.y).toBeGreaterThan(y-.029);
      }
    }
  });
});

it('joins the adaptive meridians exactly, once per circuit, and applies fluting only in the lens chart',()=>{
  for(let i=1;i<opalMeridians.length;i++)expect(opalMeridians[i-1]![1].at(-1)).toEqual(opalMeridians[i]![1][0]);
  for(const id of ['living','kitchen','master','garage']){
    const material=home.glow(id);
    const s={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <emissivemap_fragment>'};
    material.onBeforeCompile(s,{});expect(s.fragmentShader.match(/float flute=/g)).toHaveLength(1);
    expect(s.fragmentShader).toContain('fwidth(flute)');
    expect(s.fragmentShader).toContain('totalEmissiveRadiance*=');
    expect(s.fragmentShader).not.toContain('totalEmissiveRadiance+=');
  }
  expect(home.glow('garden').customProgramCacheKey()).not.toContain('opal-rib-1');
});

it('agrees with all unpartitioned hits through glass, metal, ribs and a clear gap',()=>{
  detail.withFine(()=>{
    for(const [id,u] of [['living',.221],['tea-room',.453],['gallery-0',-.148],['garage',.309],['living',.62]] as const){
      const p=floor(id).fixtures[0],x=p.x+u,y=p.y-.23,z=p.z;
      const full=new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(0,1,0),0,.75).intersectObjects(parts,false);
      const local=cast(x,y,z,1);
      expect(local.length).toBe(full.length);
      for(let i=0;i<full.length;i++){
        expect(local[i]!.point).toEqual(full[i]!.point);
        expect(local[i]!.uv).toEqual(full[i]!.uv);
        expect(local[i]!.object.material).toBe(full[i]!.object.material);
      }
    }
  });
});
