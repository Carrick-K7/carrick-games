import * as THREE from 'three';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { addVillaAirportApproach } from '../src/villaAirportApproach.js';
import { VILLA_AIRPORT_APPROACH_STATIONS as stations, villaApproachOffset } from '../src/villaAirportApproachLayout.js';
import { VILLA_AIRFIELD,VILLA_AIRPORT_DROPOFF as head,VILLA_PRIVATE_WALK } from '../src/villaAirfieldLayout.js';
import { VILLA_FLIGHT_LAND_BOUNDS as box,VILLA_REGION_MESH_BOUNDS as rim,villaFlightGroundHeight,villaGrassTriangleHeight,villaRegionalGrassSurvey } from '../src/villaDownlandRelief.js';
import { villaTerrainHeight } from '../src/villaEstateLayout.js';
import { createVillaDrivingCourse } from '../src/villaDrivingCourse.js';
import { addVillaRegionalGround,addVillaRollingDowns,villaRegionalGrassColor } from '../src/villaRollingDowns.js';
import { VILLA_SOUTH_GATE } from '../src/villaSouthGateLayout.js';

type Land=THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
const scene=new THREE.Group(),cast=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
let base:Land[],trees:Land,mouth:THREE.Group,original:THREE.Group,oldRoad:Land[];
const hits=(mesh:THREE.Object3D[],x:number,z:number)=>{cast.ray.origin.set(x,360,z);return cast.intersectObjects(mesh,false);};
function bytes(g:THREE.BufferGeometry){return (g.index?.array.byteLength??0)+Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,0);}
beforeAll(()=>{
  createVillaDrivingCourse(scene);oldRoad=(scene.getObjectByName('garden-road')!.children as Land[]).filter(m=>['estate-road-asphalt','estate-road-shoulder'].includes(m.material.name));
  const region=addVillaRegionalGround(scene);base=region.children.filter(c=>c.name.startsWith('region/pasture-')) as Land[];
  trees=region.getObjectByName('regional field-edge coppices') as Land;mouth=addVillaAirportApproach(scene);original=addVillaRollingDowns(scene);scene.updateMatrixWorld(true);
});
afterAll(()=>{const materials=new Set<THREE.Material>();scene.traverse(n=>{if(n instanceof THREE.Mesh){n.geometry.dispose();materials.add(n.material);}});for(const m of materials){(m as THREE.MeshStandardMaterial).map?.dispose();m.dispose();}scene.clear();});

describe('continuous regional land under the highway and flight circuit',()=>{
  it('keeps a frustum-cullable static native base for kilometres beyond every legal flight edge',()=>{
    expect(base).toHaveLength(6);expect(trees).toBeInstanceOf(THREE.Mesh);expect(new Set(base.map(m=>m.material)).size).toBe(1);
    const tris=base.reduce((sum,m)=>sum+m.geometry.index!.count/3,0),uploaded=base.reduce((sum,m)=>sum+bytes(m.geometry),0);
    expect(tris).toBeLessThan(10_000);expect(uploaded).toBeLessThan(250*1024);expect(trees.geometry.index!.count/3).toBeLessThan(8000);
    for(const m of [...base,trees]){
      expect(m.frustumCulled && !m.castShadow && !m.receiveShadow && !m.matrixAutoUpdate).toBe(true);expect(m.material.transparent).toBe(false);if(m!==trees)expect(m.material.map).toBeNull();expect(m.geometry.index!.array).toBeInstanceOf(Uint16Array);
    }
    expect(trees.material.map?.name).toBe('woodland/branch-sprays-and-bark');
    expect(trees.material.alphaTest).toBeGreaterThan(.2);
    expect(trees.material.depthWrite).toBe(true);
    for(const margin of [box.minX-rim.minX,rim.maxX-box.maxX,box.minZ-rim.minZ,rim.maxZ-box.maxZ])expect(margin).toBeGreaterThan(3200);
    const survey=villaRegionalGrassSurvey(),normal=new THREE.Vector3(),p0=new THREE.Vector3(),p1=p0.clone(),p2=p0.clone(),sample=p0.clone(),weights=p0.clone(),pigment=new THREE.Color();
    let count=0,mismatch=0,shadeError=0,low=Infinity,high=-Infinity;
    for(let z=rim.minZ+.413;z<rim.maxZ;z+=233.19)for(let x=rim.minX+.721;x<rim.maxX;x+=177.37){
      const h=hits(base,x,z)[0]!;expect(h,`missing turf at ${x},${z}`).toBeDefined();
      mismatch=Math.max(mismatch,Math.abs(h.point.y-villaGrassTriangleHeight(survey,x,z)));low=Math.min(low,h.point.y);high=Math.max(high,h.point.y);count++;
      const g=(h.object as Land).geometry,face=h.face!,p=g.getAttribute('position'),c=g.getAttribute('color');
      THREE.Triangle.getBarycoord(h.point,p0.fromBufferAttribute(p,face.a),p1.fromBufferAttribute(p,face.b),p2.fromBufferAttribute(p,face.c),weights);
      sample.fromBufferAttribute(c,face.a).multiplyScalar(weights.x).addScaledVector(p1.fromBufferAttribute(c,face.b),weights.y).addScaledVector(p2.fromBufferAttribute(c,face.c),weights.z);
      villaRegionalGrassColor(x,z,pigment);shadeError=Math.max(shadeError,Math.abs(pigment.r-sample.x),Math.abs(pigment.g-sample.y),Math.abs(pigment.b-sample.z));
      normal.copy(face.normal);expect(normal.y,`steep regional grass at ${x},${z}`).toBeGreaterThan(.68);
    }
    expect(count).toBeGreaterThan(1500);expect(mismatch).toBeLessThan(.00015);expect(shadeError).toBeLessThan(.00001);expect(high-low).toBeGreaterThan(45);
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('regional mesh',{tris,bytes:uploaded,trees:trees.geometry.index!.count/3,treeBytes:bytes(trees.geometry),coverage:count,heightError:mismatch,pigmentError:shadeError,low,high});
  });
  it('physically underlies both lanes, road verges, airport and runway extensions without clipping the travelled asphalt',()=>{
    let lo=Infinity,hi=-Infinity,maxGrade=0,maxCentreGrade=0,maxPitchError=0,minCover=Infinity,upper=-Infinity;
    const road=[...oldRoad];mouth.traverse(m=>{if(m instanceof THREE.Mesh)road.push(m as Land);});
    for(const [i,s] of stations.entries()){
      for(const t of [-1,0,1]){
        const p=villaApproachOffset(s,s.half*t),h=villaTerrainHeight(p.x,p.z),render=hits(road,p.x,p.z)[0] ?? hits(road,p.x-s.nx*t*.002,p.z-s.nz*t*.002)[0]!;
        const grass=hits(base,p.x,p.z)[0]!.point.y;expect(render,`missing pavement at ${s.s}`).toBeDefined();expect(render.point.y-grass).toBeGreaterThan(.2);minCover=Math.min(minCover,render.point.y-grass);
        if(t===0){lo=Math.min(lo,h);hi=Math.max(hi,h);}
        if(i){const a=stations[i-1]!,q=villaApproachOffset(a,a.half*t),stepGrade=Math.abs(villaTerrainHeight(q.x,q.z)-h)/Math.hypot(p.x-q.x,p.z-q.z);maxGrade=Math.max(maxGrade,stepGrade);if(t===0)maxCentreGrade=Math.max(maxCentreGrade,stepGrade);}
      }
      // Just inside either shoulder asphalt: check intermediates, not merely its mathematical knots.
      if(i && s.x>62){const a=stations[i-1]!;for(const offset of [-2.9,0,2.9]){
        const b=villaApproachOffset(a,offset),c=villaApproachOffset(s,offset),x=(b.x+c.x)/2,z=(b.z+c.z)/2;
        const top=hits(road,x,z)[0]!.point.y;maxPitchError=Math.max(maxPitchError,Math.abs(top-villaFlightGroundHeight(x,z)));
      }}
    }
    const rw=VILLA_AIRFIELD.runway;
    for(const z of [rw.minZ,247,260,273,rw.maxZ])for(const x of [rw.minX,(rw.minX+rw.maxX)/2,rw.maxX]){
      const turf=hits(base,x,z)[0]!.point.y;expect(turf).toBeLessThan(VILLA_AIRFIELD.benchY-.12);upper=Math.max(upper,turf);expect(villaFlightGroundHeight(x,z)).toBe(VILLA_AIRFIELD.pavementY);
    }
    expect(hi-lo).toBeCloseTo(VILLA_AIRFIELD.pavementY,2);expect(maxGrade).toBeLessThan(.085);expect(maxPitchError).toBeLessThan(.075);
    const path=[head,...VILLA_PRIVATE_WALK],walk=path.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-path[i]!.x,p.z-path[i]!.z),0);
    const g=road[0]!.geometry,f=stations.find(s=>s.x===62)!;
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('route engineering',{stations:stations.length,length:stations.at(-1)!.s,gateToHead:stations.at(-1)!.s-f.s,lo,hi,maxGrade,maxCentreGrade,maxPitchError,minCover,runwayGrassMax:upper,walk,roadVertices:g.getAttribute('position').count,roadTriangles:g.index!.count/3,roadBytes:bytes(g)});
  });
  it('dips the native foreland beneath the snow toe instead of drawing a fog-colour shelf across the mountain face',()=>{
    const eye=new THREE.PerspectiveCamera(64,1.6,.065,1020);eye.rotation.order='YXZ';eye.position.set(-16.5,8.85,-11.7);eye.rotation.set(.11,.14261610272184091,0,'YXZ');eye.updateMatrixWorld();
    // Fixed, real roof-study pixels just inside the former cut. Even an opaque
    // mesh painted exactly like the sky must not pass this geometric test.
    const ray=new THREE.Raycaster();for(const [u,v] of [[579,309],[608,316],[650,323],[702,331]]){
      ray.setFromCamera(new THREE.Vector2(2*u/1024-1,1-2*v/640),eye);
      expect(ray.intersectObjects([...base,...original.children],false).filter(h=>h.distance<590)).toHaveLength(0);
    }
  });
});
