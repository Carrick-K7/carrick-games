import * as THREE from 'three';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createVillaPrivatePlane } from '../src/villaPrivatePlane.js';
import { VILLA_PLANE_DIALS } from '../src/villaPrivatePlaneCabin.js';
import { VILLA_FLIGHT_EYE, VILLA_FLIGHT_GEAR, createVillaFlight, villaFlightExit, villaFlightView, type VillaFlightState } from '../src/villaFlight.js';
import { villaCollides } from '../src/villaWorld.js';
const scene=new THREE.Scene();let plane:ReturnType<typeof createVillaPrivatePlane>, shell:THREE.Mesh, glass:THREE.Mesh, rig:THREE.SkinnedMesh;
const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
function place(s:VillaFlightState) {plane.update(s);scene.updateMatrixWorld(true);rig.skeleton.update();}
function camera(s:VillaFlightState,aspect=1.6,yaw=0,pitch=0) {
  const q=villaFlightView(s,yaw,pitch),c=new THREE.PerspectiveCamera(q.fov,aspect,.065,3300);
  c.position.set(q.x,q.y,q.z);c.rotation.set(q.pitch,q.yaw,q.roll,'YXZ');c.updateMatrixWorld(true);return c;
}
function vertices(name:string) {
  const id=rig.skeleton.bones.findIndex(b=>b.name===`willow-${name}`);expect(id).toBeGreaterThanOrEqual(0);
  const ids=rig.geometry.getAttribute('skinIndex'),indices=[];for(let i=0;i<ids.count;i++)if(ids.getX(i)===id)indices.push(i);
  expect(indices.length).toBeGreaterThan(2);return indices;
}
function movingSamples(name:string) {return vertices(name).map(i=>rig.getVertexPosition(i,new THREE.Vector3()));}
beforeAll(()=>{plane=createVillaPrivatePlane(scene);shell=scene.getObjectByName('willow-airframe-and-cabin') as THREE.Mesh;
  glass=scene.getObjectByName('willow-glazing') as THREE.Mesh;rig=scene.getObjectByName('willow-articulated-stock') as THREE.SkinnedMesh;});
afterAll(()=>{const mats=new Set<THREE.Material>();scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m));}});mats.forEach(m=>m.dispose());scene.clear();});

it('has exactly three actual material submissions parked; every hinge has real geometry and no extra light, camera, texture or overlay',()=>{
  const meshes:THREE.Mesh[]=[],lights:THREE.Light[]=[],cameras:THREE.Camera[]=[];
  scene.traverse(o=>{if(o instanceof THREE.Mesh)meshes.push(o);if(o instanceof THREE.Light)lights.push(o);if(o instanceof THREE.Camera)cameras.push(o);});
  expect(meshes).toHaveLength(3);expect(lights).toHaveLength(0);expect(cameras).toHaveLength(0);expect(shell.material).toBe(rig.material);
  let tris=0;for(const o of meshes){expect(Array.isArray(o.material)).toBe(false);expect(o.geometry.groups).toHaveLength(0);
    const p=o.geometry.getAttribute('position'),n=o.geometry.getAttribute('normal');expect([...p.array,...n.array].every(Number.isFinite)).toBe(true);
    tris+=(o.geometry.index?.count??p.count)/3;}
  expect(tris).toBeLessThan(35000);expect((glass.material as THREE.Material).forceSinglePass).toBe(true);
  expect((glass.material as THREE.Material).transparent).toBe(true);expect((glass.material as THREE.Material).opacity).toBeLessThan(.2);
  expect(rig.skeleton.bones.length).toBeGreaterThanOrEqual(15);for(const b of rig.skeleton.bones)vertices(b.name.slice(7));
  const resource=rig.skeleton.computeBoneTexture().boneTexture!;
  const release=vi.spyOn(resource,'dispose');rig.geometry.dispose();expect(release).toHaveBeenCalledTimes(1);release.mockRestore();
});
it('puts the actual eye INSIDE both clear side panes and the wraparound windshield, with a usable horizon and visible instruments in portrait too',()=>{
  const s=createVillaFlight();place(s);const c=camera(s);
  const cast=(dir:THREE.Vector3)=>new THREE.Raycaster(c.position,dir.transformDirection(plane.root.matrixWorld),.065,6);
  for(const dir of [v(0,-.068,-1),v(.15,.06,-1),v(-.17,.07,-1),v(-1,0,0),v(1,0,0)]){
    const ray=cast(dir);expect(ray.intersectObject(glass).length,`missing pane ${dir.toArray()}`).toBeGreaterThan(0);
    expect(ray.intersectObjects([shell,rig]).length,`opaque view ${dir.toArray()}`).toBe(0);
  }
  for(const asp of [1.6,.53]) {const cam=camera(s,asp);
    for(const spec of VILLA_PLANE_DIALS.slice(0,2)){
      const world=plane.root.localToWorld(v(spec.x,spec.y,-.745)),ndc=world.clone().project(cam);
      expect(Math.abs(ndc.x)).toBeLessThan(.95);expect(ndc.y).toBeLessThan(-.30);expect(ndc.y).toBeGreaterThan(-.92);
      const d=world.clone().sub(cam.position),range=d.length(),ray=new THREE.Raycaster(cam.position,d.normalize(),.065,range+.09);
      const hit=ray.intersectObjects([shell,rig])[0];expect(hit?.distance).toBeGreaterThan(range-.105);expect(hit?.distance).toBeLessThan(range+.09);
    }
  }
});
it('transports the pilot, cabin and local look together through simultaneous bank, pitch and yaw',()=>{
  const s={...createVillaFlight(),x:317,y:98,z:-124,heading:-2.27,pitch:.29,bank:-.46};place(s);
  for(const [y,p] of [[0,0],[-.55,.25],[.63,-.32]]){
    const c=camera(s,1.6,y,p),origin=plane.root.localToWorld(v(VILLA_FLIGHT_EYE.x,VILLA_FLIGHT_EYE.y,VILLA_FLIGHT_EYE.z));
    expect(c.position.distanceTo(origin)).toBeLessThan(1e-7);
    const expected=plane.root.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p+VILLA_FLIGHT_EYE.gaze,y,0,'YXZ')));
    expect(c.quaternion.angleTo(expected)).toBeLessThan(1e-6);
  }
});
it('places all three tyres on the apron, preserves an accessible board point and really moves its prop, wheels, yokes and surfaces',()=>{
  const s=createVillaFlight();place(s);const wheels=['nose-wheel','port-wheel','starboard-wheel'];
  for(const [i,name] of wheels.entries()) {
    const pts=movingSamples(name),minY=Math.min(...pts.map(p=>p.y));expect(minY).toBeCloseTo(0,4);
    expect(Math.max(...pts.map(p=>p.y))).toBeCloseTo(2*VILLA_FLIGHT_GEAR[i].r,4);
  }
  const exit=villaFlightExit(s)!;expect(villaCollides(exit,plane.colliders,1.75)).toBe(false);
  expect(villaCollides({x:s.x,y:s.y,z:s.z},plane.colliders,1.75)).toBe(true);
  for(let i=0;i<10;i++)expect(villaCollides({...exit,z:exit.z+.5*i},plane.colliders,1.75)).toBe(false);
  const names=['propeller','nose-wheel','port-wheel','starboard-wheel','port-aileron','starboard-aileron','tail-elevator','tail-rudder','pilot-yoke','power-lever','speed-pointer','attitude-ball'];
  const before=names.map(movingSamples),stable=plane.colliders.slice();
  const flying={...s,x:312,y:87,z:-112,phase:'scenic' as const,heading:-.7,bank:.39,pitch:.16,speed:25,throttle:.8,stickBank:.9,stickPitch:.8,
    steer:.5,propAngle:s.propAngle+.9,wheelAngle:1.3,noseWheelAngle:2.1};place(flying);
  names.forEach((n,i)=>{const after=movingSamples(n);expect(Math.max(...after.map((p,k)=>p.distanceTo(before[i][k]))),n).toBeGreaterThan(.012);});
  expect(plane.colliders.every((v,i)=>v===stable[i] && v.minY>80)).toBe(true);expect(villaCollides(exit,plane.colliders,1.75)).toBe(false);
});
