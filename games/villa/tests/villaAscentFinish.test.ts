import {stairReturn} from '../src/villaStairCasting.js';
import {afterEach,expect,it,vi} from 'vitest';
import * as THREE from 'three';
import {createVillaGlassWalkway,VILLA_GLASS_WALKWAY as W,villaGlassWalkwayRoofUnder} from '../src/villaGlassWalkway.js';
import {canopyStock} from '../src/villaGalleryStock.js';
import {stairStock} from '../src/villaStairCarving.js';
import {createVillaStairAndGuards} from '../src/villaCirculationModel.js';
import {type VillaSurfaces} from '../src/villaEnvelope.js';
import {VILLA_RAMPS} from '../src/villaWorld.js';
import {STAIR_JOINERY as J} from '../src/villaStairLayout.js';
import {createVillaElevator,VILLA_ELEVATOR as e,requestVillaElevator,villaElevatorPanelButtons} from '../src/villaElevator.js';
import {createVillaElevatorModel} from '../src/villaElevatorModel.js';
import {liftStock} from '../src/villaLiftTurnery.js';
import {cabinSteel} from '../src/villaCabinDetail.js';
import {satinBronze} from '../src/villaDrawnBronze.js';
import {VillaCloseStock} from '../src/villaCloseStock.js';
import {indexVillaRigidSurfaces} from '../src/villaIndexedSurface.js';

const scene=new THREE.Scene();
const surfaces=()=>Object.fromEntries(['oak','stone','plaster','glass','bronze','roof'].map(k=>
  [k,new THREE.MeshStandardMaterial({transparent:k==='glass'})])) as VillaSurfaces;
const meshes=()=>{const all:THREE.Mesh[]=[];scene.traverse(o=>{if(o instanceof THREE.Mesh)all.push(o);});return all;};
const named=(name:string)=>meshes().find(m=>m.material.name===name)!;
type V=[number,number,number];
const cast=(o:THREE.Mesh,p:V,d:V,far=.25)=>new THREE.Raycaster(
  new THREE.Vector3(...p),new THREE.Vector3(...d),0,far).intersectObject(o,false);
const size=(m:THREE.Mesh)=>(m.geometry.index??m.geometry.attributes.position).count/3;
const eye=(...p:V)=>{const c=new THREE.PerspectiveCamera(54,16/9,.04,4000);c.position.set(...p);return c;};
const owned=new Set<THREE.Material>();
afterEach(()=>{
  const maps=new Set<THREE.Texture>();
  for(const m of meshes()){
    m.geometry.dispose();owned.add(m.material);
    if(m instanceof THREE.InstancedMesh)m.dispose();
  }
  for(const mat of owned){
    for(const value of Object.values(mat))if(value instanceof THREE.Texture)maps.add(value);
    mat.dispose();
  }
  for(const map of maps)map.dispose();
  owned.clear();scene.clear();vi.unstubAllGlobals();
});

it('cuts both glass stacks to the true thickness and fall on both sides of all nine bays',()=>{
  const detail=canopyStock(W.deck);
  createVillaGlassWalkway(scene,detail);scene.updateMatrixWorld(true);
  const deck=named('villa/glass-walkway-deck'),roof=named('villa/glass-walkway-canopy');
  expect(size(deck)).toBe(18*12);
  expect(size(roof)).toBe(18*12);
  for(const x1 of W.hallPostXs)for(const z of [-19.89,-18.92]){
    const x=x1-.31;
    for(const [mesh,y,thickness] of [[roof,villaGlassWalkwayRoofUnder(x),W.canopy.glass],
      [deck,W.deckTop-W.deckGlass,W.deckGlass]] as const){
      const hit=cast(mesh,[x,y-.04,z],[0,1,0]);
      expect(hit).toHaveLength(2);
      expect(hit[0]!.point.y).toBeCloseTo(y,5);
      expect(hit[0]!.face!.normal.y).toBeLessThan(-.999);
      expect(hit[1]!.point.y).toBeCloseTo(y+thickness,5);
      expect(hit[1]!.face!.normal.y).toBeGreaterThan(.999);
    }
  }
  const centre=(W.postZ.house+W.postZ.hall)/2;
  expect(cast(deck,[-5.03,.15,centre],[0,-1,0])).toHaveLength(0);
  expect(cast(roof,[-5.4,3.24,centre+.05],[0,-1,0])).toHaveLength(0);
  const metal=named('villa/walkway-champagne');
  expect(cast(metal,[-5.03,.15,centre],[0,-1,0])[0]!.point.y).toBeCloseTo(W.deckTop-.0014,5);
  const far=metal.geometry;
  detail.draw(eye(-5,1,-19),()=>{
    expect(metal.geometry).not.toBe(far);
    expect(size(metal)).toBeGreaterThan(4500);
    const z=W.postZ.hall,y=W.deckTop+.05;
    expect(cast(metal,[-5.4,y,z+.12],[0,0,-1])[0]!.point.z-z).toBeCloseTo(.0448,5);
    expect(cast(metal,[-5.4,y+.1,z+.12],[0,0,-1])[0]!.point.z-z).toBeCloseTo(.041,5);
  });
  expect(metal.geometry).toBe(far);
});

it('keeps anti-slip dots subpixel filtered on the walking side only and preserves the canopy field',()=>{
  createVillaGlassWalkway(scene);
  for(const type of ['deck','canopy']){
    const m=named('villa/glass-walkway-'+type).material;
    const s={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>\n#include <opaque_fragment>'};
    m.onBeforeCompile(s,{});expect(s.fragmentShader).toContain('if(!gl_FrontFacing)discard;');
    expect(s.fragmentShader.includes('fwidth(uv.x)')).toBe(type==='deck');
    expect(s.fragmentShader.includes('gardenLight')).toBe(type==='canopy');
    expect(s.fragmentShader.match(/#include <opaque_fragment>/g)).toHaveLength(1);
  }
});

// The 408 vertical probes run along two exact x-planes. Exclude triangles whose
// x bounds miss that plane before using Three's ordinary front/back ray test.
// Keep the full mesh for the gap, crown and first sample of every section.
function sliceAtX(mesh:THREE.Mesh,x:number){
  expect(mesh.matrixWorld.equals(new THREE.Matrix4())).toBe(true);
  const g=mesh.geometry,p=g.getAttribute('position'),idx=g.index!,indices:number[]=[];
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    const xa=p.getX(a),xb=p.getX(b),xc=p.getX(c);
    if(Math.min(xa,xb,xc)<=x+.000001&&Math.max(xa,xb,xc)>=x-.000001)indices.push(a,b,c);
  }
  const section=new THREE.BufferGeometry().setAttribute('position',p).setIndex(indices);
  return new THREE.Mesh(section,mesh.material);
}

it('mills the 16 mm grip below the oak and refines all fastenings without changing a distant eye',()=>{
  const detail=stairStock(),sceneDetail=new VillaCloseStock(),rails=new VillaCloseStock();
  createVillaStairAndGuards(scene,surfaces(),undefined,rails,detail);
  sceneDetail.include(rails);sceneDetail.include(detail);
  indexVillaRigidSurfaces(scene);
  sceneDetail.withFine(()=>indexVillaRigidSurfaces(scene));
  scene.updateMatrixWorld(true);
  const strip=named('stair/mineral grip insert'),arm=named('stair/brushed saddle'),grip=named('stair/oiled grip');
  const shapes=[strip,arm,grip],old=shapes.map(m=>m.geometry),counts=shapes.map(size);
  const first=VILLA_RAMPS[0],y=first.bottom+(first.top-first.bottom)/J.steps;
  const height=(u:number)=>cast(strip,[first.minX+.36,y+.05,first.startZ+Math.sign(first.endZ-first.startZ)*(J.insertFromNose+u)],[0,-1,0])[0]!.point.y-y;
  expect(height(.004)).toBeCloseTo(-.0006,5);
  let freed=0;
  sceneDetail.draw(eye(.3,1.6,1),()=>{
    for(const [i,m] of shapes.entries()){
      expect(m.geometry).not.toBe(old[i]);expect(size(m)).toBeGreaterThan(counts[i]);
      expect(m.geometry.index).not.toBeNull();
      if(i===0)m.geometry.addEventListener('dispose',()=>freed++);
    }
    for(const u of [.004,.008,.012])expect(height(u)).toBeCloseTo(-.00143,5);
    for(const u of [.002,.006,.010,.014])expect(height(u)).toBeCloseTo(-.0006,5);
    const sections=[1.20-.11,1.20+.11].map(x=>[arm,grip].map(m=>sliceAtX(m,x)));
    for(const dir of [-1,1])for(const y of [2.825,6.425]){
      const z=dir<0?-5.5:-6.9;
      const down:V=[0,-1,0];
      const hand=cast(grip,[1.20,y+.086,z+dir*.072],down);
      expect(hand).toHaveLength(0);
      const bridge=cast(arm,[1.20,y+.086,z+dir*.072],down);
      expect(bridge[0]?.point.y).toBeCloseTo(y+.024,4);
      for(const side of [1,-1])for(let i=-18;i<=32;i++){
        const a=i*.005+.00043,axis=y-.30*dir*side*Math.min(a,0);
        const start:V=[1.20-side*.11,axis+.082,z+dir*a];
        const heights=sections[side===1?0:1].map(m=>cast(m,start,down)[0]?.point.y??-Infinity);
        if(i===-18)expect(heights).toEqual([arm,grip].map(m=>cast(m,start,down)[0]?.point.y??-Infinity));
        const rise=Math.max(...heights)-axis;
        expect(rise).toBeGreaterThan(.019);
        expect(rise).toBeLessThan(.033);
      }
    }
    for(const m of sections.flat())m.geometry.dispose();
  });
  sceneDetail.draw(eye(0,125,80),()=>shapes.forEach((m,i)=>expect(m.geometry).toBe(old[i])));
  strip.geometry.dispose();expect(freed).toBe(1);
});

function cabin(){
  const ctx=new Proxy({},{get:()=>()=>undefined,set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  const detail=liftStock(),base=satinBronze(),steel=cabinSteel(base.normalMap);
  owned.add(base);
  const lift=createVillaElevatorModel(scene,steel,detail);
  const state=createVillaElevator();
  lift.update(state);
  scene.updateMatrixWorld(true);
  return {detail,state,steel,base,lift};
}

it('keeps the turned key, steel collar and engraving aligned through the 4 mm stroke, including the top landing',()=>{
  const {detail,state,steel,base,lift}=cabin();
  const faces=scene.getObjectByName('elevator-car / button plungers') as THREE.InstancedMesh;
  const legend=scene.getObjectByName('elevator-car / key engravings')!.children[0] as THREE.Mesh;
  const cap=faces.geometry,ink=legend.geometry,atlas=legend.material.map.image;
  expect([atlas.width,atlas.height]).toEqual([1024,1024]);
  expect(steel.normalMap).toBe(base.normalMap);
  expect(faces.count).toBe(5);
  const depth=(o:THREE.Mesh)=>villaElevatorPanelButtons(state).map(p=>cast(o,[p.x,p.y,p.z-.092],[0,0,1],.13)[0]!.point.z);
  const rest=depth(faces);
  expect(requestVillaElevator(state,2,true)).toBe(true);
  for(const floor of [0,1,2]){
    state.y=e.floors[floor];
    lift.update(state);scene.updateMatrixWorld(true);
    detail.draw(eye(5,state.y+1.4,-5),()=>{
      expect(faces.geometry).not.toBe(cap);
      expect(legend.geometry).toBe(ink);
      expect(size(faces)).toBeGreaterThan(2000);
      const plunge=depth(faces),engraved=depth(legend);
      for(let i=0;i<5;i++){
        expect(plunge[i]-rest[i]).toBeCloseTo(i===0?.004:0,5);
        expect(engraved[i]-plunge[i]).toBeCloseTo(-.0003,5);
      }
    });
    expect(faces.geometry).toBe(cap);
  }
});

it('cuts the sixteen in-car stones inside their footprint, with matching rail projection and two real track grooves',()=>{
  const {detail}=cabin();
  const m=named('cabin / honed terrazzo'),box=new THREE.Box3().setFromObject(m);
  expect(m.material.userData.villaInteriorFinish).toBe('limestone');
  expect(box.max.y).toBeCloseTo(.007,5);
  expect(box.min.x).toBeGreaterThan(e.carMinX);expect(box.max.x).toBeLessThan(e.carMaxX);
  expect(box.min.z).toBeGreaterThan(e.carMinZ);expect(box.max.z).toBeLessThan(e.carMaxZ);
  const unique=new Set<string>();
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const hit=cast(m,[box.min.x+.3+.68*col,.1,box.min.z+.22+.55*row],[0,-1,0]);
    expect(hit[0]!.point.y).toBeCloseTo(.007,5);
    unique.add(hit[0]!.uv!.toArray().map(x=>x.toFixed(3)).join(','));
  }
  expect(unique.size).toBe(16);
  const parts=meshes(), steel=parts.find(o=>o.parent?.name==='elevator-car'&&o.material.name==='cabin / satin folded stainless')!;
  const sample=()=>{
    const hit=new THREE.Raycaster(new THREE.Vector3(e.centerX,1.02,-6.62),new THREE.Vector3(0,0,-1),0,.24)
      .intersectObjects(parts,false)[0]!;
    const tracks=(z:number)=>cast(steel,[e.centerX+.12,.042,e.centerZ+6.3+z],[0,-1,0],.065)[0]!.point.y;
    for(const z of [-5.114,-5.100])expect(tracks(z+.0045)-tracks(z)).toBeGreaterThan(.006);
    return hit.point.z;
  };
  const reference=sample();
  detail.draw(eye(e.centerX,1.62,-5.8),()=>expect(Math.abs(sample()-reference)).toBeLessThan(.002));
});

it('joins the bridge with a continuous rolled shoulder and only four hidden socket edges',()=>{
  for(const dir of [-1,1]){
    const g=stairReturn(dir),p=g.getAttribute('position'),n=g.getAttribute('normal'),idx=g.index!;
    const key=(j:number)=>[p.getX(j),p.getY(j),p.getZ(j)].map(v=>Math.round(v*1e6)).join('/');
    const edges=new Map<string,[number,number,number]>();
    let minArea=Infinity,minOrientation=Infinity;
    for(let i=0;i<idx.count;i+=3){
      const [a,b,c]=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
      const point=(k:number)=>new THREE.Vector3().fromBufferAttribute(p,k);
      const cross=point(b).sub(point(a)).cross(point(c).sub(point(a)));
      minArea=Math.min(minArea,cross.length());
      const normals=new THREE.Vector3().fromBufferAttribute(n,a);
      for(const j of [b,c])normals.add(new THREE.Vector3().fromBufferAttribute(n,j));
      minOrientation=Math.min(minOrientation,cross.normalize().dot(normals.normalize()));
      for(const [u,v] of [[a,b],[b,c],[c,a]]){
        const ua=key(u),ub=key(v),id=ua<ub?ua+':'+ub:ub+':'+ua;
        const e=edges.get(id)??[u,0,0];
        e[1]++; e[2]+=ua<ub?1:-1;edges.set(id,e);
      }
    }
    expect(minArea).toBeGreaterThan(1e-10);
    expect(minOrientation).toBeGreaterThan(.74);
    let rim=0,invalid=0;
    for(const [a,count,direction] of edges.values()){
      if(count===2&&direction===0)continue;
      const z=dir*p.getZ(a);
      if(count===1 && Math.abs(Math.abs(p.getX(a))-.11)<.0111 &&
         Math.min(Math.abs(z+.0566),Math.abs(z-.1526))<.00001)rim++;
      else invalid++;
    }
    expect(invalid).toBe(0);
    expect(rim).toBe(4*(32+42));
    g.dispose();
  }
});

it('provides a non-singular brushing chart on every visible steel triangle including all sliding stops',()=>{
  const {detail,steel}=cabin();
  const surfaces=meshes().filter(o=>o.material===steel);
  expect(surfaces.length).toBeGreaterThan(8);
  const check=()=>{
    let flat=0,seen=0;
    for(const mesh of surfaces){
      const g=mesh.geometry,p=g.getAttribute('position'),uv=g.getAttribute('uv');
      const where=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
      const pair=(i:number)=>new THREE.Vector2().fromBufferAttribute(uv,i);
      for(let i=0;i<(g.index?.count??p.count);i+=3){
        const [a,b,c]=[i,i+1,i+2].map(j=>g.index?g.index.getX(j):j);
        if(where(b).sub(where(a)).cross(where(c).sub(where(a))).length()<1e-11)continue;
        if(!(Math.abs(pair(b).sub(pair(a)).cross(pair(c).sub(pair(a))))>1e-13))flat++;
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(1500);
    expect(flat).toBe(0);
  };
  check();detail.withFine(check);
});
