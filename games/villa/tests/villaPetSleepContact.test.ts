import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createVillaPetModel } from '../src/villaPetModel';
import { createVillaPets, type VillaPet } from '../src/villaPets';

// Independent first-frame anatomy check. Read actual transformed triangles (including morphs),
// not rig offsets, behavioural labels or a single convenient lowest vertex. Cast onto the actual
// quilt / stool cushion at each sampled XZ: neither is a perfectly flat plane.
const scene=new THREE.Scene();let rig:ReturnType<typeof createVillaPetModel>;
const state=createVillaPets({mode:'real',dayKey:20792,minute:155,discontinuity:0});
beforeAll(()=>{rig=createVillaPetModel(scene,{withRestPlaces:true});scene.updateMatrixWorld(true);indexBedTriangles();});
afterAll(()=>{const materials=new Set<THREE.Material>();scene.traverse(n=>{if(n instanceof THREE.Mesh){n.geometry.dispose();for(const m of Array.isArray(n.material)?n.material:[n.material])materials.add(m);}});
  for(const m of materials){if(m instanceof THREE.MeshStandardMaterial)m.map?.dispose();m.dispose();}scene.clear();});
type Point={src:THREE.Vector3;local:THREE.Vector3;world:THREE.Vector3};
const lo=(v:number[])=>Math.min(...v), hi=(v:number[])=>Math.max(...v);
const quantile=(v:number[],t:number)=>v.sort((a,b)=>a-b)[Math.floor((v.length-1)*t)];
function points(p:VillaPet,name:string):Point[] {
  const root=scene.getObjectByName('villa-pet-'+p.id)!, inverse=root.matrixWorld.clone().invert(), m=scene.getObjectByName(`${p.id}/${name}/surface`) as THREE.Mesh;
  const g=m.geometry,src=g.getAttribute('position'), vertices=Array.from({length:src.count},(_,i)=>{const world=m.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(m.matrixWorld);
    return {src:new THREE.Vector3().fromBufferAttribute(src,i),world,local:world.clone().applyMatrix4(inverse)};});
  // The same triangle-corner population regardless of lossless rigid indexing before morph setup.
  return g.index?Array.from(g.index.array,i=>vertices[i]):vertices;
}
function samplePet(p:VillaPet) {
  const torso=points(p,'body'),head=points(p,'head'),tail=points(p,'tail'),feet:Point[][]=[],elbows:Point[][]=[];
  for(const front of [true,false])for(const side of [-1,1]) {
    const pair=front===(side>0)?0:1,limb=points(p,'legs-'+pair).filter(v=>Math.sign(v.src.x)===side);
    feet.push(limb.filter(v=>v.src.y<.041));if(front)elbows.push(limb.filter(v=>v.src.y>.105 && v.src.y<.17));
  }
  const chest=torso.filter(v=>v.src.y<.225 && v.src.z>=.05 && v.src.z<=.115),belly=torso.filter(v=>v.src.y<.225 && v.src.z>=-.13 && v.src.z<=.018);
  const chin=head.filter(v=>Math.abs(v.src.x)<.044 && v.src.y<-.02 && v.src.z>(p.kind==='dog'?.11:.075));return{torso,head,tail,feet,elbows,chest,belly,chin};
}
const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
type BedFace={a:THREE.Vector3; b:THREE.Vector3; c:THREE.Vector3; det:number};
const bedFaces=new Map<number,BedFace[]>(),grid=(x:number,z:number)=>Math.floor(x*8)*1024+Math.floor(z*8);
// Exact vertical ray / upward triangle intersections. Index each REAL furniture triangle once;
// asking Three to rescan both entire stools for every duplicate triangle corner costs seconds.
function indexBedTriangles(){
  const m=scene.getObjectByName('Villa pet rest furniture/living/surface') as THREE.Mesh,g=m.geometry,ix=g.index;
  const vertex=(i:number)=>m.getVertexPosition(ix?ix.getX(i):i,new THREE.Vector3()).applyMatrix4(m.matrixWorld);
  for(let i=0;i<(ix?.count??g.getAttribute('position').count);i+=3){
    const a=vertex(i),b=vertex(i+1).sub(a),c=vertex(i+2).sub(a),det=b.x*c.z-b.z*c.x;if(det>=-1e-11)continue;
    for(let x=Math.floor(8*(a.x+Math.min(0,b.x,c.x)));x<=Math.floor(8*(a.x+Math.max(0,b.x,c.x)));x++)
      for(let z=Math.floor(8*(a.z+Math.min(0,b.z,c.z)));z<=Math.floor(8*(a.z+Math.max(0,b.z,c.z)));z++){
        const k=x*1024+z,cell=bedFaces.get(k)??[];cell.push({a,b,c,det});bedFaces.set(k,cell);
      }
  }
}
function aboveSupport(p:VillaPet,v:Point):number {
  if(p.kind==='rabbit')return v.world.y;
  let height=-Infinity;
  for(const {a,b,c,det} of bedFaces.get(grid(v.world.x,v.world.z))??[]){
    const x=v.world.x-a.x,z=v.world.z-a.z,u=(x*c.z-z*c.x)/det,t=(b.x*z-b.z*x)/det;
    if(u>=-1e-9&&t>=-1e-9&&u+t<=1+1e-9)height=Math.max(height,a.y+u*b.y+t*c.y);
  }
  if(!Number.isFinite(height))throw Error(`No real bedding below ${p.id} at ${v.local.toArray()}`);
  return v.world.y-height;
}
// Can see an actual toe rather than counting a paw wholly hidden inside the ribcage. Front tip / side
// rays cast at the distal vertices may of course hit a neighbour's elbow, head or body first.
function visibleDigits(p:VillaPet,paw:Point[],front:boolean,side:number) {
  const root=scene.getObjectByName('villa-pet-'+p.id)!, toward=new THREE.Vector3(front?side*.20:side, .17, front?1:-.14).transformDirection(root.matrixWorld);
  let visible=0; const unique=new Set(paw.filter(v=>v.src.y<.027));
  for(const v of unique) {
    ray.set(v.world.clone().addScaledVector(toward,.56),toward.clone().negate());ray.near=.04;ray.far=.565;
    const hit=ray.intersectObject(root,true)[0];if(hit?.object.name.includes('/legs-') && hit.point.distanceTo(v.world)<.026)visible++;
    if(visible>=3)break;
  }return visible;
}
describe('bedding supports the actual resting mammals',()=>{
  it.each(['dog','cat','rabbit','rabbit-female'] as const)('%s rests on the sternum and belly; four intact paws still bear and are not swallowed by the body',id=>{
    const p=state.pets.find(p=>p.id===id)!;
    for(const phase of [-Math.PI/2,Math.PI/2]) { // both ends of a quiet breath
      p.gait=phase;rig.update(1,state);scene.updateMatrixWorld(true);
      const {torso,head,feet,elbows,chest,belly,chin,tail}=samplePet(p);
      const clearance=(s:Point[])=>s.map(v=>aboveSupport(p,v));
      if(p.kind!=='rabbit')for(const v of [chest[0],belly[0],feet[0][0],feet[3][0]]){
        ray.set(new THREE.Vector3(v.world.x,p.y+.16,v.world.z),down);ray.near=0;ray.far=.26;
        const hit=ray.intersectObject(scene.getObjectByName('Villa pet rest furniture/living/surface')!)[0];
        expect(v.world.y-aboveSupport(p,v)).toBeCloseTo(hit.point.y,6);
      }
      for(const band of [chest,belly]){const c=clearance(band);expect(c.length).toBeGreaterThan(100);
        expect(lo(c)).toBeGreaterThan(-.002); expect(quantile(c,.10),`${id}: unsupported ventral surface`).toBeLessThan(.013);
        expect(quantile(c,.25)).toBeLessThan(p.kind==='rabbit'?.029:.021);
        // A patch extending longitudinally and to either side of centre, not one sunk collar.
        const touching=band.filter((_,i)=>c[i]<.018);expect(hi(touching.map(v=>v.local.z))-lo(touching.map(v=>v.local.z))).toBeGreaterThan(.037);
        expect(hi(touching.map(v=>v.local.x))-lo(touching.map(v=>v.local.x))).toBeGreaterThan(.065);
      }
      for(const [i,paw] of feet.entries()) {
        const c=clearance(paw),x=paw.map(v=>v.local.x),z=paw.map(v=>v.local.z);
        expect(lo(c),`${id} sole`).toBeGreaterThan(-.002);expect(lo(c)).toBeLessThan(.008);
        expect(hi(x)-lo(x)).toBeGreaterThan(.044);expect(hi(z)-lo(z)).toBeGreaterThan(.065); // retain pad + digits, never scale them to zero
        expect(visibleDigits(p,paw,i<2,i%2?1:-1),`${id}: genuinely exposed ${i<2?'front':'rear'} digits`).toBeGreaterThanOrEqual(2);
      }
      expect(lo(clearance(head))).toBeGreaterThan(.008); // ears, chin and nose clear the actual support
      expect(lo(clearance(torso))).toBeGreaterThan(-.0025);expect(lo(clearance(tail))).toBeGreaterThan(-.0025);
      const front=feet.slice(0,2).flat(), gap=Math.sqrt(Math.min(...chin.map(a=>Math.min(...front.map(b=>a.world.distanceToSquared(b.world))))));
      if(p.kind==='dog') {
        expect(gap,'jaw is beside/on forepaw').toBeLessThan(.012);expect(lo(clearance(chin))).toBeLessThan(.036);
        for(const [j,arm] of elbows.entries()) {
          const elbow=quantile(arm.map(v=>v.local.z),.5),wrist=quantile(feet[j].map(v=>v.local.z),.5);
          expect(wrist-elbow).toBeGreaterThan(.14);expect(quantile(clearance(arm),.50)).toBeLessThan(.058);
        }
        expect(hi(tail.filter(v=>v.src.y>.085).map(v=>v.local.y))).toBeLessThan(.095);
      }else if(p.kind==='cat') {
        expect(gap).toBeLessThan(.041);expect(hi(front.map(v=>Math.abs(v.local.x)))).toBeLessThan(.084);
        const tip=tail.filter(v=>v.src.y>.145);expect(tip.length).toBeGreaterThan(15);
        expect(quantile(tip.map(v=>v.local.y),.5)).toBeLessThan(.065);
        expect(quantile(tip.map(v=>Math.abs(v.local.x)),.5)).toBeGreaterThan(.080);expect(hi(tip.map(v=>Math.abs(v.local.x)))).toBeLessThan(.162);
      }
    }
  });
});
