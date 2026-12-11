import { afterAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createVillaStairAndGuards } from '../src/villaCirculationModel.js';
import type { VillaSurfaces } from '../src/villaEnvelope.js';
import { ROOM_FINISH_DATA } from '../src/villaInteriorSurfaces.js';
import { moveVillaPlayer, villaCollides, villaSupportAt, VILLA_BLOCKS, VILLA_NORTH_RAMPS, VILLA_RAILS, VILLA_WALL_COLLIDERS, type VillaPosition } from '../src/villaWorld.js';
import { STAIR_TURN, stairSoffitY } from '../src/villaStairLayout.js';
import { roomTracer } from './villaInteriorDaylightBake.js';

// Deliberately NOT the authoring profiles or the walk/soffit functions. Survey
// the delivered, front-sided THREE triangles against world-space datums, then
// exercise the ordinary movement resolver. No renderer, browser, or bake.
type P = [number, number, number];
const scene=new THREE.Scene();
const materials=Object.fromEntries(['oak','stone','plaster','glass','bronze','roof'].map(name=>[name,new THREE.MeshStandardMaterial({name,transparent:name==='glass'})])) as VillaSurfaces;
const stair=createVillaStairAndGuards(scene,materials,()=>{throw Error('a tread requested a luminous stripe');});
const meshes=stair.children as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[];
const opaque=meshes.filter(p=>!p.material.transparent), plaster=meshes.filter(p=>['stair/lime soffit','stair/folded edge'].includes(p.material.name));
const slabs=VILLA_BLOCKS.filter(v=>v.assembly==='storey-slab').map(v=>{
  const p=new THREE.Mesh(new THREE.BoxGeometry(v.w,v.h,v.d),materials.stone);p.position.set(v.x,v.y,v.z);scene.add(p);return p;
});
scene.updateMatrixWorld(true);
for(const mesh of meshes) mesh.geometry.computeBoundingBox();
const ray=(a:P,d:P,far:number,parts:THREE.Object3D[]=meshes)=>new THREE.Raycaster(new THREE.Vector3(...a),new THREE.Vector3(...d).normalize(),0,far).intersectObjects(parts,false);
const material=(hit:THREE.Intersection)=>((hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial);
const up=(x:number,y:number,z:number,r:number,parts:THREE.Object3D[]=plaster)=>ray([x,y,z],[0,1,0],r,parts)[0];
const flights=[0,3.6].flatMap(base=>[
  {x0:-.70,x1:1.08,z0:.5,z1:-5.5,h0:base,h1:base+1.8,b0:base-.20,b1:base+1.64},
  {x0:1.32,x1:3.10,z0:-5.5,z1:.5,h0:base+1.8,h1:base+3.6,b0:base+1.64,b1:base+3.40},
]);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const report=(what:string,v:unknown)=>{if(process.env.VILLA_STAIR_REPORT==='1') console.info(`[stair] ${what}: ${JSON.stringify(v)}`);};
afterAll(()=>{const mats=new Set<THREE.Material>([...Object.values(materials),...meshes.map(p=>p.material)]);for(const p of [...meshes,...slabs])p.geometry.dispose();mats.forEach(m=>m.dispose());scene.clear();});

describe('central stair | measured built fabric',()=>{
  it('closes all 48 former tread gaps, their outer returns and both turns on one inclined plane per flight',()=>{
    const optical=roomTracer(); let surveyed=0;
    for(const f of flights) {
      const slope=(f.b1-f.b0)/(f.z1-f.z0), normal=new THREE.Vector3(0,-1,slope).normalize();
      for(let i=0;i<12;i++) for(const fraction of [.001,.48,.999]) for(const x of [f.x0-.061,f.x0+.015,(f.x0+f.x1)/2,f.x1-.015,f.x1+.061]) {
        const t=(i+fraction)/12,z=mix(f.z0,f.z1,t),h=mix(f.b0,f.b1,t),hit=up(x,h-.03,z,.07);
        expect(hit,`gap at ${x},${z}`).toBeDefined();expect(hit.point.y).toBeCloseTo(h,5);
        expect(hit.face!.normal.dot(normal)).toBeGreaterThan(.9999);
        // Start within the empty air immediately under the skin. At grade and
        // where outer stock meets a storey, another real slab already fills it.
        if(h>.2 && x>f.x0 && x<f.x1) expect(optical.ray([x,h-.012,z],[0,1,0],.03).t).toBeCloseTo(.012,6);
        if(x===(f.x0+f.x1)/2) {
          const line=mix(f.h0,f.h1,t),walk= villaSupportAt(x,z,line)!, wood=ray([x,line+.18,z],[0,-1,0],.20,opaque)[0];
          expect(walk).toBeCloseTo(line,6);expect(wood.point.y-walk).toBeGreaterThanOrEqual(-.001);expect(wood.point.y-walk).toBeLessThan(.151);
        }
        surveyed++;
      }
    }
    for(const f of flights) {
      const t=.43,x=(f.x0+f.x1)/2,z=mix(f.z0,f.z1,t),y=mix(f.b0,f.b1,t);
      for(const d of [[-.41,.86,.30],[.36,.80,-.48]] as P[]) {
        const u=new THREE.Vector3(...d).normalize().toArray(), a:P=[x-u[0]*.13,y-u[1]*.13,z-u[2]*.13];
        const rendered=ray(a,u,.20,plaster)[0],baked=optical.ray(a,u,.20);
        expect(rendered.distance).toBeCloseTo(.13,5);expect(baked.t).toBeCloseTo(rendered.distance,5);expect(baked.normal).toBe(-4);
      }
    }
    for(const h of [1.64,5.24]) for(const x of [-.85,-.70,.10,1.15,1.25,2.7,3.24]) for(const z of [-6.977,-6.93,-6.77,-6.2,-5.5005]) {
      // The branch flight leaves the platform's north edge, so under its
      // eastern half the soffit is the branch's own raking underside, not the
      // flat landing box. Every other station keeps the platform soffit.
      const branches=VILLA_NORTH_RAMPS.filter(r=>x>=r.minX&&x<=r.maxX&&z<STAIR_TURN.walk.minZ&&r.endZ>r.startZ)
        .sort((a,b)=>Math.abs(stairSoffitY(a,z)-h)-Math.abs(stairSoffitY(b,z)-h));
      const branch=branches[0],soffit=branch?stairSoffitY(branch,z):h;
      expect(up(x,h-.07,z,.13)?.point.y).toBeCloseTo(soffit,5);
      expect(optical.ray([x,h-.04,z],[0,1,0],.12).t).toBeCloseTo(soffit-(h-.04),6);
    }
    // Absolute-value stations, independent of the function that built the
    // geometry: where no north branch flight covers the platform, its own
    // underside is 160 mm below the landing level itself - 1.64 under the
    // 1.80 platform and 5.24 under the 5.40 one. These are literal levels.
    for(const h of [1.64,5.24]) for(const x of [-.85,3.24]) {
      expect(up(x,h-.07,-6.77,.13)?.point.y).toBeCloseTo(h,5);
      expect(optical.ray([x,h-.04,-6.77],[0,1,0],.12).t).toBeCloseTo(.04,6);
    }
    for(const f of flights.filter(f=>f.h0>0)) {
      const h=f.z1>.49 ? f.b1 : f.b0,x=(f.x0+f.x1)/2;
      expect(up(x,h-.05,.5004,.10,slabs)?.point.y).toBeCloseTo(h,5);
      expect(up(x,h-.05,.4996,.10)?.point.y).toBeCloseTo(h,3);
    }
    expect(up(1.20,1.55,-5.49,.25)).toBeUndefined(); // not a lid over the inner well
    report('flight probes / minimum-normal dot threshold',{surveyed,minDot:.9999});
  });

  it('beds the cheek splice and guard lights, and hangs both rear rims from solid upper slabs',()=>{
    for(const f of flights) {
      const z=(f.z0+f.z1)/2,top=(f.h0+f.h1)/2,bottom=(f.b0+f.b1)/2;
      for(const [x,sign] of [[f.x0,-1],[f.x1,1]]) {
        const reach=(y:number,delta:number)=>ray([x+sign*.085,y,z+delta],[-sign,0,0],.035,opaque)[0]; // between the gallery glass and the cheek
        const field=reach((top+bottom)/2,.012), joint=reach((top+bottom)/2,0), hem=reach(bottom+.004,0);
        expect(material(field).name).toBe('stair/folded edge');expect((field.point.x-joint.point.x)*sign).toBeCloseTo(.003,6);
        expect((hem.point.x-x)*sign).toBeCloseTo(.066,6);
      }
      // Look right through each 1 m bay above its slope. Crossing both sides
      // must find two real transparent leaves and no masonry, rail or half-wall.
      for(let bay=0;bay<6;bay++) {
        const t=(bay+.46)/6,y=mix(f.h0,f.h1,t),z=mix(f.z0,f.z1,t);
        const hits=ray([f.x0-.11,y+.54,z],[1,0,0],f.x1-f.x0+.22);
        expect(new Set(hits.map(h=>material(h).name))).toEqual(new Set(['stair/low-iron safety glass']));
        for(const [edge,side] of [[f.x0,-1],[f.x1,1]]) {
          expect(hits.some(h=>Math.abs(h.point.x-edge-side*.031)<.007)).toBe(true);
          // The bottom of the pane is actually seated in the 22 mm pocket.
          expect(up(edge+side*.031,y-.028,z,.023,meshes.filter(m=>m.material.name==='stair/low-iron safety glass'))?.point.y).toBeCloseTo(y-.022,5);
        }
      }
    }
    for(const h of [1.8,5.4]) for(const x of [.19,2.21]) {
      // Cut-section probes on opposite sides of the load transfer: the waist's
      // underside sits on the ledge for the full 80 mm, below the oak deck.
      for(const z of [-5.502,-5.54,-5.578]) {
        expect(up(x,h-.12,z,.035)?.point.y).toBeCloseTo(h-.096,6);
        expect(ray([x,h-.07,z],[0,-1,0],.040,plaster)[0]?.point.y).toBeCloseTo(h-.096,6);
      }
    }
    for(const h of [1.8,5.4]) for(const [x,side] of [[-.846,-1],[3.246,1]]) {
      const z=-6.77,ceiling=h+1.60;
      for(const y of [h+.012,h+.028,h+.75,ceiling-.022,ceiling-.009]) expect(ray([x,y,z+.08],[0,0,-1],.10,opaque)[0]).toBeDefined();
      const hanger=meshes.filter(p=>p.material.name==='stair/satin mushroom bronze');
      expect(ray([x,h-.105,z+.05],[0,0,-1],.065,hanger)[0]).toBeDefined(); // extends through the oak and 68 mm into the load-bearing rim
      expect(ray([x,h-.112,z+.05],[0,0,-1],.065,hanger)[0]).toBeUndefined();
      expect(up(x+side*.065,ceiling-.05,z,.08,slabs)?.point.y).toBeCloseTo(ceiling,5);
      expect(ray([x+side*.065,ceiling+.035,z],[0,-1,0],.06,opaque)[0]?.point.y).toBeCloseTo(ceiling,5);
      expect(up(x,h-.4,z,.30,opaque)?.point.y).toBeCloseTo(h-.16,5); // no bearer/column under the platform
    }
    expect(meshes.every(m=>m.material.emissive.getHex()===0)).toBe(true);
    const stock=(s:string)=>meshes.find(m=>m.material.name===`stair/${s}`)!.material;
    expect(stock('lime soffit').roughness).toBeGreaterThan(.90);expect(stock('lime soffit').metalness).toBe(0);
    expect(stock('mineral grip insert').roughness).toBeGreaterThan(.80);expect(stock('low-iron safety glass').map).toBeNull();
    const Y=(c:THREE.Color)=>.2126*c.r+.7152*c.g+.0722*c.b;
    const oak=new THREE.Color(ROOM_FINISH_DATA.oak[2]).multiply(stock('quartered tread').color);
    const contrast=(Y(oak)+.05)/(Y(stock('mineral grip insert').color)+.05); // physical swatch fallback, NOT lit screenshot pixels
    expect(contrast).toBeGreaterThan(1.45);expect(contrast).toBeLessThan(2.20);
    const count=meshes.reduce((n,p)=>n+(p.geometry.index?.count??p.geometry.attributes.position.count)/3,0);
    expect(count).toBeLessThan(34_500);expect(meshes.length).toBeLessThanOrEqual(12);
    report('whole stair + all gallery, balcony and roof guard batches',{triangles:count,batches:meshes.length,insertContrast:contrast});
  });
});

// Exact four standing cameras from the accepted 26ab086236 entrance study.
// Use its real 64°/640×359 projection. This is geometric evidence for the stair,
// not a render of the full furnished house or a replacement for the pinned frames.
const views=[['entry',0,7.4,-.07304056530311916,.02918196883721836],['foot',.40,2.6,-.005555498400692666,.08313995477865965],
  ['oblique',3.95,1.58,.597725940918119,.08650461288364114],['lift',4.65,-1.1,1.1120991724029323,.1168026933842209]] as const;
for(const [name,x,z,yaw,pitch] of views) it(`sees the unobstructed return soffit and reads the oak run from the original ${name} eye`,()=>{
  const camera=new THREE.PerspectiveCamera(64,640/359,.065,200),eye:P=[x,1.65,z];
  camera.position.set(...eye);camera.rotation.set(pitch,yaw,0,'YXZ');camera.updateMatrixWorld();
  const screen=new THREE.Vector3(),dir=new THREE.Vector3();
  let inside=0,first=0,noses=0;
  for(let i=0;i<12;i++) for(const end of [.003,.49,.997]) for(const ax of [.04,.43,.96]) {
    const t=(i+end)/12,target=new THREE.Vector3(mix(1.32,3.10,ax),mix(1.64,3.4,t),mix(-5.5,.5,t));
    screen.copy(target).project(camera); if(Math.abs(screen.x)>1 || Math.abs(screen.y)>1 || screen.z<=-1 || screen.z>=1)continue;
    inside++;dir.copy(target).sub(camera.position);const hits=ray(eye,dir.toArray(),dir.length()+.002,opaque);
    expect(hits.some(h=>h.point.distanceTo(target)<.0003 && material(h).name==='stair/lime soffit'),`open seam in ${name} at z=${target.z}`).toBe(true);
    if(hits[0].point.distanceTo(target)<.0003)first++;
  }
  for(let i=0;i<12;i++) for(const ax of [.1,.4,.77]) {
    const target=new THREE.Vector3(mix(-.70,1.08,ax),.15*(i+1)-.011,.5-i*.5-.0016);
    screen.copy(target).project(camera); if(Math.abs(screen.x)>1 || Math.abs(screen.y)>1 || screen.z<=-1 || screen.z>=1)continue;
    dir.copy(target).sub(camera.position);const hit=ray(eye,dir.toArray(),dir.length()+.004,opaque)[0];
    if(hit && material(hit).name==='stair/end lipping')noses++;
  }
  expect(inside).toBeGreaterThanOrEqual(85);expect(first/inside).toBeGreaterThan(.94);
  expect(noses).toBeGreaterThanOrEqual(name==='foot'?26:30);
  report(name,{inFrameShots:inside,firstSurfaceSoffit:first,visibleOakTips:noses});
});

describe('central stair | occupied headroom and continuous travel',()=>{
  it('admits the measured round footprint below the skin and refuses a head above it, including from the side',()=>{
    const readings: number[]=[];
    for(const [x,z] of [[2.21,-3.96],[2.21,-4.83],[2.21,-5.45],[1.20,-6.22],[3.30,-3.88],[3.35,-3.88],[3.42,-3.88],[-.92,-4.55],[.18,-4.28],[3.39,-7.06],[1.20,-7.14]]) {
      // Find the lowest triangle above a sampled round footprint, independent
      // of the analytic disc/plane intersection in the movement resolver.
      let low=Infinity;
      for(let i=0;i<144;i++) {const a=i*Math.PI/72,hit=up(x+.23*Math.cos(a),.03,z+.23*Math.sin(a),3.59,[...plaster,...slabs]);if(hit)low=Math.min(low,hit.point.y);}
      expect(low).toBeLessThan(3.51);expect(villaSupportAt(x,z,0,low-.005)).toBe(0);expect(villaSupportAt(x,z,0,low+.005)).toBeNull();
      readings.push(Number(low.toFixed(3)));
    }
    report('minimum headroom over 230 mm footprint (m)',readings);
  });
  it('walks every run in both directions, turns on both platforms and through the two floor mouths, without assigning a height',()=>{
    const colliders=[...VILLA_WALL_COLLIDERS,...VILLA_RAILS];let p:VillaPosition={x:.19,y:0,z:1.32},distance=0,largestStep=0;
    function walk(x:number,z:number,endY:number) {
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.083),dx=(x-p.x)/n,dz=(z-p.z)/n;
      for(let k=0;k<n;k++) {
        const next=moveVillaPlayer(p,dx,dz,colliders);distance+=Math.hypot(next.x-p.x,next.z-p.z);largestStep=Math.max(largestStep,Math.abs(next.y-p.y));
        expect(villaCollides(next,colliders,1.75)).toBe(false);p=next;
      }
      expect(p.x).toBeCloseTo(x,6);expect(p.z).toBeCloseTo(z,6);expect(p.y).toBeCloseTo(endY,6);
    }
    for(const base of [0,3.6]) {walk(.19,1.32,base);walk(.19,-6.23,base+1.8);walk(2.21,-6.23,base+1.8);walk(2.21,1.32,base+3.6);}
    const roofGlass=moveVillaPlayer({x:.19,y:7.20,z:1.13},0,-1.2,colliders);
    expect(roofGlass.z).toBeGreaterThanOrEqual(.525+.23-1e-6);expect(roofGlass.z).toBeLessThan(.85);
    expect(villaCollides({x:.19,y:7.20,z:.50},VILLA_WALL_COLLIDERS,1.75)).toBe(true);
    for(const base of [3.6,0]) {walk(2.21,1.32,base+3.6);walk(2.21,-6.23,base+1.8);walk(.19,-6.23,base+1.8);walk(.19,1.32,base);}
    expect(distance).toBeGreaterThan(70);expect(largestStep).toBeLessThan(.026);report('two-storey round trip',{metres:distance,maxVerticalIncrement:largestStep});
  });
});
