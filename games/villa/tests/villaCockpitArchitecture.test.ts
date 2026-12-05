import * as THREE from 'three';
import { beforeAll,afterAll,expect,it } from 'vitest';
import { createVillaActivities } from '../src/villaActivities.js';
import { createVillaDriving } from '../src/villaDriving.js';
import { createVillaPickup } from '../src/villaPickup.js';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { VILLA_ROAD_SIGHT } from '../src/villaRoadSight.js';

type P=[number,number,number];
const scene=new THREE.Group();
let sedan:THREE.Object3D,suv:THREE.Object3D,pickup:THREE.Object3D;
let driveSedan:(speed:number)=>boolean,driveTruck:(speed:number,yaw:number,distance:number)=>boolean;
const cast=(root:THREE.Object3D,p:P,dir:P,target:THREE.Object3D=root,far=2)=>new THREE.Raycaster(
  root.localToWorld(new THREE.Vector3(...p)),new THREE.Vector3(...dir).normalize().transformDirection(root.matrixWorld),.00001,far).intersectObject(target,true)[0];
const mesh=(hit:THREE.Intersection)=>hit.object as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial|THREE.MeshBasicMaterial>;
const forward=(car:THREE.Object3D,x:number,y:number,z:number,target=car)=>cast(car,[x,y,z],[0,0,1],target);
const local=(car:THREE.Object3D,h:THREE.Intersection)=>car.worldToLocal(h.point.clone());
beforeAll(()=>{
  const ev=createVillaVehicle(scene),ute=createVillaPickupModel(scene);createVillaSuvModel(scene);
  sedan=scene.getObjectByName('villa-vehicle')!;pickup=scene.getObjectByName('villa-pickup')!;suv=scene.getObjectByName('villa-suv')!;
  driveSedan=(speed)=>ev.update(0,{...createVillaActivities(),driving:{...createVillaDriving(),speed}});
  driveTruck=(speed,yaw,distance)=>{const changed=ute.update(0,{pickup:{...createVillaPickup(),speed,yaw,distance}});scene.updateMatrixWorld(true);return changed;};
  scene.updateMatrixWorld(true);
});
afterAll(()=>{
  const materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();scene.traverse(n=>{
    if(n instanceof THREE.Mesh){n.geometry.dispose();for(const m of Array.isArray(n.material)?n.material:[n.material])materials.add(m);}
  });for(const m of materials){Object.values(m).forEach(t=>{if(t instanceof THREE.Texture)textures.add(t);});m.dispose();}
  textures.forEach(t=>t.dispose());scene.clear();
});

it('leaves the EV map glass visible to the real eye, right down to the two console shoulders',()=>{
  const s=VILLA_ROAD_SIGHT.car,eye:P=[s.x,s.y,s.z];
  for(const [x,y] of [[0,.034],[.186,-.077],[.202,-.088],[-.185,-.079],[-.168,.075]]){
    const p:P=[.004+x,.925+y,.600+.32*y+.085*x+.009],d=new THREE.Vector3(...p).sub(new THREE.Vector3(...eye));
    const hit=cast(sedan,eye,d.toArray() as P);expect(mesh(hit).material).toBeInstanceOf(THREE.MeshBasicMaterial);
    expect(local(sedan,hit).distanceTo(new THREE.Vector3(...p))).toBeLessThan(.004);
  }
  for(const side of [-1,1]){
    const support=cast(sedan,[0,.710,.583],[side,0,0],sedan,.25);
    expect(support.distance).toBeGreaterThan(.11);expect(support.distance).toBeLessThan(.20);
    expect(cast(sedan,[0,.513,.583],[side,0,0],sedan,.22)).toBeUndefined();
  }
});

it('shows distinct illuminated EV speed segments and changes their indices only on a new displayed km/h',()=>{
  const cluster=sedan.getObjectByName('vehicle-driver-instruments')!,x=.43+.005-.027*1.43,y=1.046;
  driveSedan(0);const zero=forward(sedan,x,y,.54,cluster);
  expect(driveSedan(8/3.6)).toBe(true);
  const eight=forward(sedan,x,y,.54,cluster),glyph=mesh(eight);expect(glyph.material).toBeInstanceOf(THREE.MeshBasicMaterial);
  expect(eight.distance).toBeLessThan(zero.distance-.0007); // ink bonded to the face, not forced in front of the bezel
  const pos=glyph.geometry.getAttribute('position'),ink=glyph.geometry.getAttribute('color'),index=glyph.geometry.index!,version=index.version;
  expect(ink.getY(eight.face!.a)*glyph.material.color.g).toBeGreaterThan(.60);
  expect(driveSedan(8.18/3.6)).toBe(false);expect(index.version).toBe(version);
  const {start,count}=glyph.userData.roadReadouts.speed,speedSegments=Array.from(index.array.slice(start,start+count));
  expect(driveSedan(-8.18/3.6)).toBe(true);expect(Array.from(index.array.slice(start,start+count))).toEqual(speedSegments); // D → R, same figures
  driveSedan(50);expect(index.version).toBe(version+2);expect(glyph.geometry.getAttribute('position')).toBe(pos);
  driveSedan(0);
});

it('cuts the touring timber into reeds and leaves an actual outlet throat between the vanes',()=>{
  const c=suv.getObjectByName('suv-cabin')!,x=-.695,y=1.092;
  const z=(xx:number,yy:number)=>local(suv,forward(suv,xx,yy,.33,c)).z-.35*(xx-x)-.27*(yy-y);
  const inside=z(x,y),rim=z(x+.125,y),blade=z(x,y+.009);
  expect(inside-rim).toBeGreaterThan(.035);expect(inside-blade).toBeGreaterThan(.029);
  const relief=Array.from({length:49},(_,i)=>{const xx=-.57+i*.002;
    return local(suv,forward(suv,xx,1.026,.38,c)).z-.23*(xx+.511);});
  expect(Math.max(...relief)-Math.min(...relief)).toBeGreaterThan(.007);
  const crests=relief.slice(1,-1).filter((n,i)=>n>relief[i]+.00005&&n>relief[i+2]+.00005);
  expect(crests.length).toBeGreaterThanOrEqual(3);
});

it('exposes the entire SUV chart and both ends of its speed digit from the real eye above the wheel',()=>{
  const s=VILLA_ROAD_SIGHT.suv,eye:P=[s.x,s.y,s.z];
  const gaze=(p:P)=>cast(suv,eye,new THREE.Vector3(...p).sub(new THREE.Vector3(...eye)).toArray() as P);
  for(const [u,v] of [[-.188,-.052],[.185,-.052],[.184,.049],[0,0],[-.180,.049]]){
    const p:P=[-.124+u,1.190+v,.626+.57*v+.19*u+.008];
    const h=gaze(p);expect(mesh(h).material).toBeInstanceOf(THREE.MeshBasicMaterial);expect(local(suv,h).distanceTo(new THREE.Vector3(...p))).toBeLessThan(.004);
  }
  for(const y of [-.030,.030]){
    const u=.003-1.43*.030,p:P=[.508+u,1.236+y,.577+.19*y+.015*u+.0092];
    const hit=gaze(p),range=hit.object.userData.roadReadouts.speed;
    expect(hit.faceIndex!*3).toBeGreaterThanOrEqual(range.start);expect(hit.faceIndex!*3).toBeLessThan(range.start+range.count);
  }
});

it('mounts two separately recessed truck dials, one following true road speed and the other bearing',()=>{
  const c=pickup.getObjectByName('pickup-cabin')!,yc=1.430;
  driveTruck(0,0,0);
  // The two dials moved apart and gave up 8.5% of their bezel to the central LCD, so the sampled
  // throat radius is the bezel radius (.086) scaled by the same .915 as the face it surrounds.
  for(const cx of [.700,.340]) {
    const face=forward(pickup,cx+.036,yc+.012,.84,c),lip=forward(pickup,cx+.0787,yc,.84,c);
    expect(face.distance-lip.distance).toBeGreaterThan(.021);expect(mesh(face).material).not.toBe(mesh(lip).material);
  }
  const needles=pickup.getObjectByName('speed-and-bearing-pointers') as THREE.Mesh;
  const pointerHit=(x:number,a:number)=>forward(pickup,x-.050*Math.sin(a),yc+.050*Math.cos(a),.84,c).object===needles;
  expect(pointerHit(.700,-134*Math.PI/180)).toBe(true);expect(pointerHit(.700,0)).toBe(false);expect(pointerHit(.340,Math.PI)).toBe(true);
  driveTruck(70/3.6,Math.PI/2,900);expect(pointerHit(.700,0)).toBe(true);expect(pointerHit(.340,Math.PI/2)).toBe(true);
  const p=needles.geometry.getAttribute('position') as THREE.BufferAttribute,version=p.version;
  driveTruck(-70.18/3.6,Math.PI/2,999);expect(p.version).toBe(version);
  const trip=pickup.getObjectByName('bonded-driver-readouts') as THREE.Mesh,idx=trip.geometry.index!,inkVersion=idx.version;
  const tripMarks=()=>{const r=trip.userData.roadReadouts.trip;return Array.from(idx.array.slice(r.start,r.start+r.count));};
  const before=tripMarks();driveTruck(-70/3.6,Math.PI/2,1000);expect(tripMarks()).not.toEqual(before);expect(idx.version).toBe(inkVersion+1);expect(p.version).toBe(version);
  driveTruck(0,0,0);
});

it('returns both ends of the passenger grab into the pickup fascia, leaving finger space in the middle',()=>{
  const c=pickup.getObjectByName('pickup-cabin')!;
  const section=(x:number,y:number)=>local(pickup,forward(pickup,x,y,.60,c)).z;
  const middle=section(-.533,1.277),behind=section(-.533,1.239);
  expect(behind-middle).toBeGreaterThan(.065);expect(section(-.730,1.257)-middle).toBeGreaterThan(.038);
  expect(section(-.292,1.265)-middle).toBeGreaterThan(.044);
});

it('keeps the truck switch toes in front of the heater plate and gives its console tray a real floor below the rim',()=>{
  const c=pickup.getObjectByName('pickup-cabin')!;
  const z=(x:number)=>local(pickup,forward(pickup,x,1.170,.70,c)).z-.07*(x+.012);
  for(const x of [-.119,-.012,.095])expect(z(x+.026)-z(x)).toBeGreaterThan(.008);
  const floor=(x:number)=>local(pickup,cast(pickup,[x,1.27,.645],[0,-1,0],c)).y;
  expect(floor(.009)).toBeCloseTo(1.094,3);expect(floor(.131)-floor(.009)).toBeGreaterThan(.050);
});

it.each([
  ['pearl',()=>sedan,'vehicle-cabin',-.43,.453,-.02,.525,.515],
  ['saddle',()=>suv,'suv-cabin',-.52,.662,-.26,.575,.55],
  ['cloth',()=>pickup,'pickup-cabin',-.52,.82,.17,.66,.60],
] as const)('cuts the %s seat cover inside a raised upholstered bolster',(_name,root,group,x,y,z,w,height)=>{
  const car=root(),c=car.getObjectByName(group)!,h=y+.028+height*.43;
  const at=(dx:number)=>cast(car,[x+dx,h,z+.12],[0,0,-1],c);
  const field=at(0),bolster=at(w*.405);
  expect(field.distance-bolster.distance).toBeGreaterThan(.049);expect(mesh(field).material).not.toBe(mesh(bolster).material);
  expect(mesh(field).geometry.getAttribute('color')).toBeDefined();
  // Downward rays just behind the high front seam must meet its crown, not
  // fall through coarse return chords to the seat bottom.
  for(const a of [-.84,-.79,.79,.84]){
    const top=y+.028+height-(car===pickup?.022:.040)*a*a,xx=x+a*w*(car===pickup?.422:.384);
    const zz=z-.332+.0375*Math.exp(-(((Math.abs(a)-.82)/.15)**2))-.006;
    const hem=cast(car,[xx,top+.045,zz],[0,-1,0],c,.062);
    expect(hem).toBeDefined();expect(hem.face!.normal.y).toBeGreaterThan(.50);
  }
  if(car!==pickup){
    const tub=cast(car,[-.73,car===sedan?.63:.76,-1.45],[-1,0,0],c,.17);
    expect(tub).toBeDefined();expect(tub.distance).toBeLessThan(.094);expect(mesh(tub).material.transparent).toBe(false);
  }
});
