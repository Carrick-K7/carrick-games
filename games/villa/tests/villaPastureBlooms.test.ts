import * as THREE from 'three';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { createVillaPastureBlooms, VILLA_BLOOM_RIPARIAN_RESERVE } from '../src/villaPastureBlooms.js';
import { VILLA_PASTURE_BLOOM_DRIFTS, VILLA_PASTURE_FORMS } from '../src/villaPastureBloomsLayout.js';
import { villaBrookBankClearance } from '../src/villaBrookSurvey.js';
import { createVillaBrookTurfGeometry } from '../src/villaBrookTurf.js';
import { addVillaBrookReaches } from '../src/villaBrookReaches.js';
import { createVillaStreamModel } from '../src/villaStreamModel.js';
import { addVillaRollingDowns,addVillaRegionalGround } from '../src/villaRollingDowns.js';
import { villaAirportApproachEdgeDistance } from '../src/villaAirportApproachLayout.js';
import { VILLA_AIRFIELD } from '../src/villaAirfieldLayout.js';
import { VILLA_FLIGHT_SCENIC } from '../src/villaFlightRoute.js';
import { VILLA_ALPINE_EXTENT } from '../src/villaAlpineRetreatRange.js';
import { addVillaPineGroves } from '../src/villaAlpineRetreatPines.js';
import { createVillaEstateFence } from '../src/villaTerrainModel.js';
import { createVillaPrivatePlane } from '../src/villaPrivatePlane.js';
import { createVillaFlight, advanceVillaFlight, toggleVillaFlightAutopilot, villaFlightControls, villaFlightView, VILLA_FLIGHT_EYE } from '../src/villaFlight.js';
import { advanceVillaHome,createVillaHome,setVillaTimeOfDay,villaAtmosphere } from '../src/villaHome.js';
import { villaSupportAt } from '../src/villaWorld.js';
import { VILLA_ESTATE_BOUNDS } from '../src/villaEstateLayout.js';

const scene=new THREE.Group(),p=new THREE.Vector3(),matrix=new THREE.Matrix4(),cast=new THREE.Raycaster();
type Land=THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
type Stand=THREE.InstancedMesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
let crowns:Stand[],ground:Land[],receivers:Land[],screens:Land[],plane:ReturnType<typeof createVillaPrivatePlane>;
const surfaces=(root:THREE.Object3D)=>{const ms:Land[]=[];root.traverse(o=>{if(o instanceof THREE.Mesh)ms.push(o as Land);});return ms;};
/** Limit the downward probe's index to triangles whose XZ bounds could hit
 * the field. Position bytes and triangle winding come from the actual draws,
 * including the replacement 680 m surface and the river's deposited slopes. */
function localTriangles(mesh:Land) {
  const source=mesh.geometry,geo=new THREE.BufferGeometry(),pos=source.getAttribute('position'),idx=source.index!,local:number[]=[];
  for(let i=0;i<idx.count;i+=3){const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    if(Math.max(pos.getX(a),pos.getX(b),pos.getX(c))< -118 || Math.min(pos.getX(a),pos.getX(b),pos.getX(c))>185 || Math.max(pos.getZ(a),pos.getZ(b),pos.getZ(c))< -163 || Math.min(pos.getZ(a),pos.getZ(b),pos.getZ(c))> -58)continue;
    local.push(a,b,c);}
  geo.setAttribute('position',pos);geo.setIndex(local);const m=new THREE.Mesh(geo,mesh.material);m.name=mesh.name;return m;
}
beforeAll(()=>{
  const turf=new THREE.Mesh(createVillaBrookTurfGeometry(),new THREE.MeshStandardMaterial());turf.name='680m-cut-turf';scene.add(turf);
  const local=addVillaRollingDowns(scene),region=addVillaRegionalGround(scene),stream=createVillaStreamModel(scene),brook=addVillaBrookReaches(scene,stream.water);
  ground=[turf,...surfaces(local),...surfaces(region).filter(m=>m.name.startsWith('region/pasture-')),...surfaces(brook).filter(m=>m.name.startsWith('brook/valley-'))];
  receivers=ground.map(localTriangles).filter(m=>m.geometry.index!.count);const shade=new THREE.Group();scene.add(shade);
  addVillaPineGroves(shade);createVillaEstateFence(shade,new THREE.MeshStandardMaterial());screens=[...ground,...surfaces(shade)];
  plane=createVillaPrivatePlane(scene);crowns=createVillaPastureBlooms(scene,villaBrookBankClearance).children as Stand[];scene.updateMatrixWorld(true);
});
afterAll(()=>{const mats=new Set<THREE.Material>(),textures=new Set<THREE.Texture>(),gs=new Set<THREE.BufferGeometry>();for(const m of surfaces(scene)){gs.add(m.geometry);mats.add(m.material);}for(const m of receivers)gs.add(m.geometry);gs.forEach(g=>g.dispose());for(const m of mats){for(const t of Object.values(m))if(t instanceof THREE.Texture)textures.add(t);m.dispose();}textures.forEach(t=>t.dispose());scene.clear();});
function soil(x:number,z:number){cast.far=Infinity;cast.ray.origin.set(x,60,z);cast.ray.direction.set(0,-1,0);return cast.intersectObjects(receivers,false)[0]!;}
const mem=(g:THREE.BufferGeometry)=>(g.index?.array.byteLength??0)+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0);
const audit=process.env.VILLA_BLOOM_AUDIT;

describe('the two dry, open flowering pastures',()=>{
  it('roots EVERY full-scale rosette on the uppermost rendered triangle, reserving both banks, runway, approach, massif and paddocks',()=>{
    const habitats=new Set<string>();let shallow=Infinity,deep=-Infinity,bank=Infinity,low=Infinity,high=-Infinity;
    let feet=0;for(const stand of crowns) {
      const collar=stand.geometry.getAttribute('position'),radius=Math.max(...Array.from({length:collar.count},(_,i)=>Math.hypot(collar.getX(i),collar.getZ(i))));
      for(let i=0;i<stand.count;i++){stand.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);const {x,y,z}=p,bed=soil(x,z);expect(bed,`soil at ${x},${z}`).toBeDefined();
        const delta=bed.point.y-y;shallow=Math.min(shallow,delta);deep=Math.max(deep,delta);habitats.add(bed.object.name);high=Math.max(high,bed.point.y);low=Math.min(low,bed.point.y);
        const extent=radius*matrix.getMaxScaleOnAxis();bank=Math.min(bank,villaBrookBankClearance(x,z)-extent);feet++;
        const b=VILLA_ESTATE_BOUNDS;expect(Math.hypot(Math.max(0,b.minX-x,x-b.maxX),Math.max(0,b.minZ-z,z-b.maxZ))-extent).toBeGreaterThan(25);expect(x+extent).toBeLessThan(VILLA_AIRFIELD.runway.minX-550);expect(z-extent).toBeGreaterThan(VILLA_ALPINE_EXTENT.maxZ+60);
        expect(villaAirportApproachEdgeDistance(x,z,36)).toBeGreaterThan(25+extent);
        // Check actual collar VERTICES too: an angled receiving triangle can
        // be lower on one side of an individual stem than under its origin.
        if(i%5===0)for(let k=0;k<collar.count;k++)if(collar.getY(k)===0){p.fromBufferAttribute(collar,k).applyMatrix4(matrix);const gap=p.y-soil(p.x,p.z).point.y;expect(gap).toBeLessThan(-.002);expect(gap).toBeGreaterThan(-.034);}
      }
    }
    expect(feet).toBeGreaterThan(1200);expect(high-low).toBeGreaterThan(3);expect(bank).toBeGreaterThan(VILLA_BLOOM_RIPARIAN_RESERVE);expect(shallow).toBeGreaterThan(.0148);expect(deep).toBeLessThan(.0152);
    if(audit)console.info('pasture roots',{feet,bedMaterials:[...habitats],low,high,shallow,deep,wholeCrownDryClearance:bank});
  });
  it('leaves pasture between the colonies and makes irregular groups of all three different volumes, with no coloured ground sheet',()=>{
    const colour=new THREE.Color(),hsl={h:0,s:0,l:0};let maxSat=0;
    for(const zone of ['west','north','east']){
      const here=crowns.filter(m=>m.name.includes(`/${zone}/`)),bins=new Map<string,number>();let total=0;
      expect(here).toHaveLength(3);for(const m of here){
        const bb=m.geometry.boundingBox!,h=bb.max.y-bb.min.y;expect(h).toBeGreaterThan(.48);expect(bb.max.z-bb.min.z).toBeGreaterThan(.20);
        let minChroma=1,maxChroma=0;
        for(let i=0;i<m.count;i++){
          m.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);const key=`${Math.floor(p.x/3)}/${Math.floor(p.z/3)}`;bins.set(key,(bins.get(key)??0)+1);total++;
          m.getColorAt(i,colour);minChroma=Math.min(minChroma,colour.b/colour.r);maxChroma=Math.max(maxChroma,colour.b/colour.r);
        }
        expect(maxChroma-minChroma).toBeGreaterThan(.09);
        const vertices=m.geometry.getAttribute('color');for(let i=0;i<vertices.count;i++){colour.fromBufferAttribute(vertices,i);colour.getHSL(hsl,THREE.SRGBColorSpace);maxSat=Math.max(maxSat,hsl.s);}
      }
      const box=new THREE.Box3().setFromObject(here[0]!);for(const m of here.slice(1))box.union(new THREE.Box3().setFromObject(m));
      const count=(Math.floor(box.max.x/3)-Math.floor(box.min.x/3)+1)*(Math.floor(box.max.z/3)-Math.floor(box.min.z/3)+1);
      expect(1-bins.size/count).toBeGreaterThan(.44);expect(Math.max(...bins.values())).toBeGreaterThan(total/count*4);expect(Math.min(...bins.values())).toBe(1);
      if(audit)console.info(zone,'native bounds and open cells',{min:box.min.toArray(),max:box.max.toArray(),total,bare3m:1-bins.size/count,densest3m:Math.max(...bins.values())});
    }
    expect(maxSat).toBeLessThan(.36);expect(VILLA_PASTURE_BLOOM_DRIFTS.length).toBe(14);
  });
  it('shares three physical prototypes and one opaque, non-emitting finish across three independently cullable hillsides, under the fixed triangle and byte budgets',()=>{
    const gs=[...new Set(crowns.map(o=>o.geometry))],mats=[...new Set(crowns.map(o=>o.material))];expect(gs).toHaveLength(3);expect(mats).toHaveLength(1);
    expect(crowns).toHaveLength(VILLA_PASTURE_FORMS.length*3);expect(crowns.every(o=>o.isInstancedMesh&&o.frustumCulled&&!o.matrixAutoUpdate&&!o.castShadow&&!o.receiveShadow&&o.boundingSphere!.radius<60)).toBe(true);
    const m=mats[0]!;expect(m).toBeInstanceOf(THREE.MeshStandardMaterial);expect(m).toMatchObject({roughness:.98,metalness:0,transparent:false,depthWrite:true,map:null,envMap:null});expect(m.emissive.getHex()).toBe(0);
    const tri=crowns.reduce((n,b)=>n+b.count*b.geometry.index!.count/3,0),bytes=gs.reduce((n,g)=>n+mem(g),0)+crowns.reduce((n,b)=>n+b.instanceMatrix.array.byteLength+b.instanceColor!.array.byteLength,0);
    expect(tri).toBeLessThan(62000);expect(bytes).toBeLessThan(195*1024);
    const cam=new THREE.PerspectiveCamera(64,1.6,.065,1020);cam.position.set(-.5,1.65,-53);cam.lookAt(0,1.65,30);cam.updateMatrixWorld();
    const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));expect(crowns.some(m=>frustum.intersectsObject(m))).toBe(false);
    const home=createVillaHome(),energies:number[]=[];for(const time of ['day','evening','night'] as const){setVillaTimeOfDay(home,time);for(let i=0;i<80;i++)advanceVillaHome(home,.25);const a=villaAtmosphere(home);energies.push(a.sun);
      expect(a.hemisphere).toBeGreaterThan(0);expect(a.ambient).toBeGreaterThan(0);expect(m.emissive.getHex()).toBe(0);expect(m.fog).toBe(true);}
    expect(energies[0]).toBeGreaterThan(energies[1]!);expect(energies[1]).toBeGreaterThan(energies[2]!);expect(energies[2]!/energies[0]!).toBeLessThan(.14);
    if(audit)console.info('pasture budget',{tri,bytes,draws:crowns.length,prototypes:gs.map(g=>g.index!.count/3),energies,perBatch:crowns.map(m=>[m.name,m.count])});
  });
  it('shows real flower silhouettes above the visible grass from the roof, north trail and a flight seat, not just map coordinates',()=>{
    // Shoot to submitted front/side/top triangles. Include the opaque cabin
    // (not its clear panes), hills, fence and even conservatively opaque pine
    // cutouts. Report the span of unoccluded targets on a normal 1024 px frame.
    const samples=(cam:THREE.PerspectiveCamera,patch:'west'|'north'|'east',opaque:THREE.Object3D[])=>{
      const eye=cam.position,ndc=new THREE.Vector3(),d=new THREE.Vector3();let seen=0,minX=1,maxX=-1,minY=1,maxY=-1;
      for(const stand of crowns.filter(m=>m.name.includes(`/${patch}/`))){const pos=stand.geometry.getAttribute('position'),idx=stand.geometry.index!;
        let f=0,best=-Infinity;for(let i=0;i<idx.count;i+=3){const a=pos.getY(idx.getX(i)),b=pos.getY(idx.getX(i+1)),c=pos.getY(idx.getX(i+2)),y=a+b+c;if(y>best){best=y;f=i;}}
        const tip=new THREE.Vector3(),v=new THREE.Vector3();for(let j=0;j<3;j++)tip.add(v.fromBufferAttribute(pos,idx.getX(f+j)));tip.multiplyScalar(1/3);
        for(let i=0;i<stand.count;i+=19){stand.getMatrixAt(i,matrix);p.copy(tip).applyMatrix4(matrix);ndc.copy(p).project(cam);if(Math.abs(ndc.x)>=.98||Math.abs(ndc.y)>=.98||ndc.z<0||ndc.z>=1)continue;
          d.copy(p).sub(eye);const length=d.length();cast.set(eye,d.normalize());cast.far=length-.005;if(cast.intersectObjects(opaque,false).length)continue;
          cast.far=length+.006;const blossom=cast.intersectObject(stand,false)[0];if(!blossom)continue;
          seen++;minX=Math.min(minX,ndc.x);maxX=Math.max(maxX,ndc.x);minY=Math.min(minY,ndc.y);maxY=Math.max(maxY,ndc.y);
        }
      }return {seen,width:(maxX-minX)*512,height:(maxY-minY)*320};
    };
    const cam=new THREE.PerspectiveCamera(64,1.6,.065,1020);
    const check=(name:string,patch:'west'|'north'|'east',extras:THREE.Object3D[]=[])=>{cam.updateMatrixWorld();const v=samples(cam,patch,[...screens,...extras]);if(audit)console.info('pasture eye',name,cam.position.toArray(),v);expect(v.seen,name).toBeGreaterThan(5);expect(v.width,name).toBeGreaterThan(45);expect(v.height,name).toBeGreaterThan(4);};
    for(const [name,patch,x,y,z,tx,ty,tz] of [['roof-west-combe','west',-9.8,7.2,-15.8,-50,7.8,-105],['roof-north-fold','north',-4.2,7.2,-15.5,-19,6.6,-106],['north-trail','north',.25,0,-53.35,-12,5.5,-101]] as const){expect(villaSupportAt(x,z,y)).toBe(y);cam.position.set(x,y+1.65,z);cam.lookAt(tx,ty,tz);check(name,patch);}
    const s=createVillaFlight(),neutral=villaFlightControls(0,0,false,false);toggleVillaFlightAutopilot(s);
    // The east slope comes into the right side window as the tourer banks
    // towards the saddle. Earlier on the straight, the dash masks this field.
    // The gardens leg of the tour is read from the route itself, so the bound
    // follows the route instead of pinning the retired leg index and x.
    const gardens=VILLA_FLIGHT_SCENIC.findIndex(p=>p.en==='Villa gardens');
    for(let i=0;i<5000&&!(s.phase==='scenic'&&s.leg===gardens&&s.x<VILLA_FLIGHT_SCENIC[gardens].x+19);i++)advanceVillaFlight(s,neutral,.05);
    expect(s.airborne&&s.phase==='scenic'&&s.leg===gardens).toBe(true);plane.update(s);plane.root.updateMatrixWorld(true);
    const seat=villaFlightView(s),aim=new THREE.Vector3(137,7,-127).sub(new THREE.Vector3(seat.x,seat.y,seat.z)).applyQuaternion(plane.root.quaternion.clone().invert()).normalize();
    const lookYaw=Math.atan2(-aim.x,-aim.z),lookPitch=Math.asin(aim.y)-VILLA_FLIGHT_EYE.gaze,eye=villaFlightView(s,lookYaw,lookPitch);
    cam.fov=eye.fov;cam.updateProjectionMatrix();cam.position.set(eye.x,eye.y,eye.z);cam.rotation.set(eye.pitch,eye.yaw,eye.roll,'YXZ');
    if(audit)console.info('pasture tour steer',{leg:s.leg,x:s.x,z:s.z,lookYaw,lookPitch});check('occupied-flying','east',surfaces(plane.root).filter(m=>!m.material.transparent));
  },20000);
});
