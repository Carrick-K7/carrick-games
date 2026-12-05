import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createVillaBrookWalk } from '../src/villaBrookWalk.js';
import { BROOK_WALK_CUTS, BROOK_WALK_GRAVEL_JOIN as join, VILLA_BROOK_WALK_LINE, brookWalkContains, brookWalkEdges } from '../src/villaBrookWalkLayout.js';
import { VILLA_NORTH_WALL } from '../src/villaEstateLayout.js';
import { VILLA_BADMINTON_COLLIDERS } from '../src/villaBadmintonLayout.js';
import { createVillaGarden } from '../src/villaGarden.js';
import { createCultivatedGround } from '../src/villaGardenFloor.js';
import { createVillaTerrainGeometry } from '../src/villaTerrainModel.js';
import { villaDistanceToRoad } from '../src/villaDrivingCourse.js';
import { VILLA_SCENIC_ROAD } from '../src/villaDriving.js';
import { VILLA_PATH_LIGHTS, createVillaPathColliders, villaPathCircuit, villaPathLobe } from '../src/villaPathLights.js';
import { receivesVillaPathLight } from '../src/villaPathIrradiance.js';
import { createVillaStreamModel } from '../src/villaStreamModel.js';
import { VILLA_STREAM_BRIDGE as bridge, villaStreamBridgeHeight, villaStreamContains } from '../src/villaStream.js';
import { PLAYER_RADIUS,EYE_HEIGHT,VILLA_OPENING_SCHEDULE,VILLA_RAILS,VILLA_WALL_COLLIDERS,moveVillaPlayer,villaCollides,villaSupportAt,type VillaCollider } from '../src/villaWorld.js';

const scene=new THREE.Group(), down=new THREE.Vector3(0,-1,0), cast=new THREE.Raycaster(new THREE.Vector3(),down);
type Mesh=THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
let walk:THREE.Group,flags:Mesh,bed:Mesh,plants:Mesh,grass:Mesh,tillers:Mesh,gravel:Mesh,timber:Mesh[],colliders:VillaCollider[];
const faces=(root:THREE.Object3D)=>{const out:Mesh[]=[];root.traverse(o=>{if(o instanceof THREE.Mesh)out.push(o as Mesh);});return out;};
const hit=(o:THREE.Object3D,x:number,z:number)=>{cast.ray.origin.set(x,1.8,z);return cast.intersectObject(o,false)[0]?.point.y??-Infinity;};
function stonePieces(mesh:Mesh){
  const g=mesh.geometry,p=g.getAttribute('position'),ids=g.index!,parent=Array.from({length:p.count},(_,i)=>i);
  const rep=(i:number):number=>parent[i]===i?i:(parent[i]=rep(parent[i]!));
  for(let i=0;i<ids.count;i+=3){const a=rep(ids.getX(i)),b=rep(ids.getX(i+1)),c=rep(ids.getX(i+2));parent[b]=a;parent[c]=a;}
  const parts=new Map<number,THREE.Vector3[]>();for(let i=0;i<p.count;i++){const id=rep(i),part=parts.get(id)??[];part.push(new THREE.Vector3().fromBufferAttribute(p,i));parts.set(id,part);}return [...parts.values()];
}
type P={x:number;z:number};
function overlap(subject:P[],cut:P[]){
  for(let i=0;i<cut.length&&subject.length;i++){
    const a=cut[i]!,b=cut[(i+1)%cut.length]!,ds=(p:P)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x),next:P[]=[];
    for(let j=0;j<subject.length;j++){const p=subject[j]!,q=subject[(j+1)%subject.length]!,u=ds(p),v=ds(q);if(u>=0)next.push(p);if((u>=0)!==(v>=0)){const t=u/(u-v);next.push({x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t});}}
    subject=next;
  }
  return Math.abs(subject.reduce((s,p,j)=>{const q=subject[(j+1)%subject.length]!;return s+p.x*q.z-p.z*q.x;},0))*.5;
}
beforeAll(()=>{
  const stream=createVillaStreamModel(scene);walk=createVillaBrookWalk(scene);
  [bed,flags,plants]=walk.children as Mesh[];gravel=faces(stream.root).find(m=>m.material.name==='stream-walking-gravel')!;
  timber=faces(stream.root).filter(m=>/^stream-bridge-/.test(m.material.name));
  grass=new THREE.Mesh(createVillaTerrainGeometry('shared'),new THREE.MeshStandardMaterial());scene.add(grass);
  const g=createCultivatedGround(scene,new THREE.MeshStandardMaterial());tillers=g.getObjectByName('garden-substrate/grass-tillers') as Mesh;
  colliders=[...VILLA_WALL_COLLIDERS,...VILLA_RAILS,...VILLA_BADMINTON_COLLIDERS,...stream.colliders,...createVillaPathColliders(),...createVillaGarden(scene).colliders];
  scene.updateMatrixWorld(true);
});
afterAll(()=>{const mats=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();for(const m of faces(scene)){m.geometry.dispose();mats.add(m.material);}for(const m of mats){for(const t of Object.values(m))if(t instanceof THREE.Texture)textures.add(t);m.dispose();}textures.forEach(t=>t.dispose());scene.clear();});

describe('riven back-door walk on its own subgrade',()=>{
  it('has separate keyed, chipped stones seated through actual grit, with finite weathered lips and real narrow gaps',()=>{
    const pieces=stonePieces(flags),widths=new Set<number>(),cornerCounts=new Set<number>();let leastDepth=Infinity;
    expect(pieces).toHaveLength(35);
    for(const part of pieces){const box=new THREE.Box3().setFromPoints(part),centre=part.reduce((a,b)=>b.y>a.y?b:a);
      expect(centre.y).toBeCloseTo(0,7);expect(hit(flags,centre.x+.0001,centre.z)).toBeCloseTo(0,3);
      const depth=hit(bed,centre.x,centre.z)-box.min.y;leastDepth=Math.min(leastDepth,depth);
      expect(box.max.z-box.min.z).toBeLessThan(1.4);expect(part.filter(v=>v.y<-.003&&v.y>-.023).length).toBeGreaterThan(8);
      widths.add(Math.round((box.max.x-box.min.x)*100));cornerCounts.add(part.length);
      for(const v of part)expect(brookWalkContains(v.x,v.z,.00001)).toBe(true);
    }
    expect(leastDepth).toBeGreaterThan(.043);expect(widths.size).toBeGreaterThan(20);expect(cornerCounts.size).toBeGreaterThan(9);
    let samples=0,bare=0,minJoint=Infinity,maxJoint=-Infinity;
    for(let z=join+.19;z<VILLA_NORTH_WALL.outer-.03;z+=.09){const {left,right}=brookWalkEdges(z);
      for(let x=left+.13;x<right-.13;x+=.101){samples++;if(Number.isFinite(hit(flags,x,z)))continue;bare++;const y=hit(bed,x,z);minJoint=Math.min(minJoint,y);maxJoint=Math.max(maxJoint,y);}}
    expect(bare/samples).toBeGreaterThan(.05);expect(bare/samples).toBeLessThan(.25);expect(minJoint).toBeGreaterThan(-.020);expect(maxJoint).toBeLessThan(0);
    if(process.env.VILLA_BLOOM_AUDIT)console.info('brook flags',{pieces:pieces.length,widths:widths.size,cornerCounts:cornerCounts.size,leastDepth,samples,bare,minJoint,maxJoint});
  });
  it('removes the grass and leaning tiller triangles, with the bed (not invisible turf) filling the cut right to each edge',()=>{
    for(const mesh of [grass,tillers]){
      const g=mesh.geometry,p=g.getAttribute('position'),idx=g.index!,at=(k:number)=>({x:p.getX(k),z:p.getZ(k)});let worst=0;
      for(let i=0;i<idx.count;i+=3){const t=[at(idx.getX(i)),at(idx.getX(i+1)),at(idx.getX(i+2))];if(t.every(v=>v.x< -2)||t.every(v=>v.x>2)||t.every(v=>v.z<join)||t.every(v=>v.z>VILLA_NORTH_WALL.outer))continue;
        for(const cut of BROOK_WALK_CUTS)worst=Math.max(worst,overlap(t,cut.polygon));}
      expect(worst).toBeLessThan(.000002); // m²; float32 clipping vertices on the millimetre-scale seams
    }
    for(const cut of BROOK_WALK_CUTS){const z=(cut.bounds.minZ+cut.bounds.maxZ)*.5,{left,right}=brookWalkEdges(z);
      for(const [x,s] of [[left,1],[right,-1]]){
        expect(hit(grass,x+s*.003,z)).toBe(-Infinity);expect(hit(grass,x-s*.003,z)).toBeCloseTo(-.022,5);
        expect(hit(bed,x+s*.003,z)).toBeGreaterThan(-.023);expect(hit(bed,x-s*.003,z)).toBe(-Infinity);
      }}
  });
  it('meets the original gravel cross section and both widths; the full 3 m timber ramps and north path remain exposed',()=>{
    expect([bridge.minZ-bridge.approachMinZ,bridge.approachMaxZ-bridge.maxZ]).toEqual([3,3]);
    const cap=(x:number,z:number)=>Math.max(...timber.map(m=>hit(m,x,z)));
    for(const s of [-.99,-.89,-.78,-.41,0,.29,.66,.79,.99]){
      const x=s*1.1;expect(Math.abs(hit(bed,x,join+.0001)-hit(gravel,x,join-.0001))).toBeLessThan(.00004);
      expect(hit(gravel,x,join+.015)).toBe(-Infinity);expect(hit(bed,x,join-.015)).toBe(-Infinity);
      const xx=s*2.4;expect(Math.abs(hit(gravel,xx,bridge.approachMaxZ+.0003)-cap(xx,bridge.approachMaxZ-.0003))).toBeLessThan(.00005);
      expect(hit(gravel,xx,bridge.approachMaxZ-.008)).toBe(-Infinity);
    }
    expect(hit(gravel,1.14,join-.007)).toBe(-Infinity);expect(hit(gravel,2.32,bridge.approachMaxZ+.024)).toBeGreaterThan(-.022);
    for(const z of [-32.25,-34.73,-36.38,-39.14,-41.52,-43.26])expect(Math.abs(cap(0,z)-villaStreamBridgeHeight(0,z)!),`ramp/deck at ${z}`).toBeLessThan(.008);
    // Under the genuine 6 mm gap between deck boards the existing continuous
    // dark wood plate, NOT grass or the water, must be the first surface.
    expect(Math.max(...faces(scene.getObjectByName('villa-north-stream')!).map(m=>hit(m,0,bridge.minZ+15*(bridge.maxZ-bridge.minZ)/32)))).toBeCloseTo(.020,4);
    for(const z of [-44.2,-46,-50.81,-53.98])expect(hit(gravel,0,z)).toBeGreaterThan(-.004);
  });
  it('sweeps the real standing body from the rear hall through both approaches onto the north trail, in both directions',()=>{
    const doorway=VILLA_OPENING_SCHEDULE.find(s=>s.door&&s.base===0&&s.axis==='x'&&s.fixed===VILLA_NORTH_WALL.inner&&s.from<0&&s.to>0)!;
    expect(doorway.to-doorway.from).toBeCloseTo(2.9);
    const stations=[{x:0,z:-17.35},...[...VILLA_BROOK_WALK_LINE].reverse(),{x:0,z:bridge.approachMaxZ},{x:0,z:bridge.maxZ},{x:0,z:bridge.minZ},{x:0,z:bridge.approachMinZ},{x:0,z:-53.55}];
    for(const bend of [true,false])for(const lane of [-.34,0,.34]){let feet={x:lane,y:0,z:-17.35};
      for(const end of [...stations,...[...stations].reverse()]){const start=feet,x=(bend?end.x:0)+lane,n=Math.ceil(Math.hypot(x-start.x,end.z-start.z)/.083);
        for(let i=1;i<=n;i++){const t=i/n,tx=start.x+(x-start.x)*t,tz=start.z+(end.z-start.z)*t;feet=moveVillaPlayer(feet,tx-feet.x,tz-feet.z,colliders,villaSupportAt,EYE_HEIGHT+.1);
          expect(Math.hypot(feet.x-tx,feet.z-tz)).toBeLessThan(1e-7);expect(villaStreamContains(tx,tz,PLAYER_RADIUS)).toBe(false);expect(villaCollides(feet,colliders,EYE_HEIGHT+.1)).toBe(false);
        }}
    }
    const p=plants.geometry.getAttribute('position');let clear=Infinity,lights=Infinity,road=Infinity;
    for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),e=brookWalkEdges(z);clear=Math.min(clear,Math.max(x-e.right,e.left-x));
      for(const l of VILLA_PATH_LIGHTS)lights=Math.min(lights,Math.hypot(x-l.x,z-l.z));if(i%41===0)road=Math.min(road,villaDistanceToRoad(x,z));}
    expect(clear).toBeGreaterThan(PLAYER_RADIUS);expect(lights).toBeGreaterThan(.47);expect(road).toBeGreaterThan(VILLA_SCENIC_ROAD.width/2+1);
    expect(plants.geometry.boundingBox!.min.y).toBeLessThan(-.022);expect(plants.geometry.boundingBox!.max.y).toBeLessThan(.43);
    if(process.env.VILLA_BLOOM_AUDIT)console.info('brook clearances',{clear,lights,road,plantTop:plants.geometry.boundingBox!.max.y});
  });
  it('uses three opaque physical batches and the existing switched lamp lobes, with no material or light per slab',()=>{
    const ms=faces(walk),n=ms.reduce((s,m)=>s+m.geometry.index!.count/3,0);
    expect(ms.map(m=>m.name)).toEqual(['brook-walk/bedded-joints-and-shoulders','brook-walk/riven-flags','brook-walk/broken-herbaceous-margin']);
    expect(n).toBeLessThan(17500);expect(ms.every(m=>m.frustumCulled&&m.receiveShadow&&!m.matrixAutoUpdate&&m.material.isMeshStandardMaterial&&m.material.emissive.getHex()===0&&m.material.metalness===0&&m.material.roughness>=.9&&!m.material.transparent&&!m.material.polygonOffset&&receivesVillaPathLight(m.material))).toBe(true);
    expect(flags.material.bumpMap).toBe(flags.material.map);expect(flags.material.map!.generateMipmaps).toBe(true);expect(ms.filter(m=>m.castShadow)).toEqual([plants]);
    const l=VILLA_PATH_LIGHTS.find(l=>l.id==='north-door')!,x=l.bulb.x+l.dx*l.throw,z=l.bulb.z+l.dz*l.throw;
    expect(hit(flags,x,z)).toBeGreaterThan(-.008);expect(villaPathLobe(l,x,z)).toBeGreaterThan(1);expect(villaPathCircuit(0)).toBeLessThan(villaPathCircuit(.43));expect(villaPathCircuit(.43)).toBeLessThan(villaPathCircuit(1));
    if(process.env.VILLA_BLOOM_AUDIT)console.info('brook budget',{triangles:n,draws:ms.length,perMesh:ms.map(m=>[m.name,m.geometry.index!.count/3]),litPoint:[x,z]});
  });
});
