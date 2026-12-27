import { roadSurfaceScan } from './villaRoadSurfaceScan.js';
import * as THREE from 'three';
import type { VillaRoadPanels } from '../src/villaRoadPanels.js';
import { createVillaActivities } from '../src/villaActivities.js';
import { VILLA_ROAD_SPECS, type VillaRoadVehicle } from '../src/villaFleet.js';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { VILLA_SOUTH_ROAD_SAMPLES } from '../src/villaDrivingCourse.js';
import { villaTerrainOrientation } from '../src/villaEstateLayout.js';

export const v = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);
export const sizes = [[896,560],[1280,720],[320,568],[844,390]] as const;
export const px = (point:THREE.Vector3, camera:THREE.Camera, w:number,h:number) => {
  const p=point.clone().project(camera);return [(p.x+1)*w/2,(1-p.y)*h/2];
};
export function roadSlopes() {
  // Drive both ways on the steepest tangent of the actual southern road, not a tilted studio floor.
  let steep={x:0,z:0,yaw:0},pitch=0;
  VILLA_SOUTH_ROAD_SAMPLES.slice(1,-1).forEach((p,i)=>{
    const a=VILLA_SOUTH_ROAD_SAMPLES[i],b=VILLA_SOUTH_ROAD_SAMPLES[i+2],yaw=Math.atan2(b.x-a.x,b.z-a.z);
    const grade=villaTerrainOrientation(p.x,p.z,yaw).pitch;
    if(Math.abs(grade)>Math.abs(pitch)){steep={...p,yaw};pitch=grade;}
  });
  return [steep,{...steep,yaw:steep.yaw+Math.PI}];
}
export function roadFixture(id:VillaRoadVehicle) {
  const scene=new THREE.Group(),spec=VILLA_ROAD_SPECS[id],state=spec.create();
  const sedan=id==='car'?createVillaVehicle(scene):null,truck=id==='pickup'?createVillaPickupModel(scene):null,suv=id==='suv'?createVillaSuvModel(scene):null;
  const root=scene.children[0],wheel=root.getObjectByName(`${id==='car'?'vehicle':id}-steering-wheel`)!;
  let scan: ReturnType<typeof roadSurfaceScan> | undefined;
  function update(roadPanels?:VillaRoadPanels,time=1){
    sedan?.update(time,{...createVillaActivities(),driving:state,roadPanels});
    truck?.update(time,{pickup:state,roadPanels});suv?.update(time,{suv:state,roadPanels});scene.updateMatrixWorld(true);
    scan?.update();}
  update();
  const roadMeshes:THREE.Mesh[]=[];root.traverseVisible(n=>{if(n instanceof THREE.Mesh)roadMeshes.push(n);});
  scan=roadSurfaceScan(roadMeshes);
  const {cast}=scan;
  function sight(camera:THREE.PerspectiveCamera, local:THREE.Vector3, tolerance=.003){
    const world=root.localToWorld(local.clone()),dir=world.clone().sub(camera.position),dist=dir.length();
    const h=cast(camera.position,dir.normalize(),dist+.018)[0];
    return {world, visible:!!h&&Math.abs(dist-h.distance)<tolerance&&!wheel.getObjectById(h.object.id), hit:h?.object};
  }
  function windshield(camera:THREE.PerspectiveCamera){
    // Share of the entire viewport that actually crosses the FRONT windpane and has an unobstructed ray past
    // the car. Side gaps, the headliner, mirror, bonnet and even the far wing beyond clear glass do not count.
    let clear=0;const nx=36,ny=28;const d=new THREE.Vector3(),normal=new THREE.Vector3(),inv=root.matrixWorld.clone().invert();
    for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      d.set((x+.5)*2/nx-1,1-(y+.5)*2/ny,.5).unproject(camera).sub(camera.position).normalize();
      const all=cast(camera.position,d),first=all[0];
      if(!first?.face||!(first.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.transparent)continue;
      normal.copy(first.face.normal).transformDirection(first.object.matrixWorld).transformDirection(inv);
      if(normal.z<.25||all.some(h=>!(h.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.transparent))continue;
      clear++;
    }
    return clear/(nx*ny);
  }
  function dispose(){const mats=new Set<THREE.Material>();for(const m of roadMeshes){m.geometry.dispose();(Array.isArray(m.material)?m.material:[m.material]).forEach(t=>mats.add(t));}
    scan?.dispose();for(const m of mats)m.dispose();scene.clear();}
  return {id,root,wheel,state,spec,update,roadMeshes,cast,sight,windshield,dispose};
}
export function cameraFor(view:{x:number;y:number;z:number;eyeHeight:number;yaw:number;pitch:number;roll:number;fov:number},w:number,h:number){
  const camera=new THREE.PerspectiveCamera(view.fov,w/h,.065,1020);camera.position.set(view.x,view.y+view.eyeHeight,view.z);
  camera.rotation.set(view.pitch,view.yaw,view.roll,'YXZ');camera.updateMatrixWorld(true);return camera;
}
/** Sample the full inset panel face (not just the digit centre), including side graduations and both dial sweeps. */
export function panelGrid(discs:boolean, xs:number[], y:number, z:number, rake:number, turn:number, halfW:number, halfH:number){
  const points:THREE.Vector3[]=[];
  for(const cx of xs)for(let j=-4;j<=4;j++)for(let i=-8;i<=8;i++){
    const a=i/8,b=j/4;if(discs?a*a+b*b>1:Math.abs(a)>.84&&Math.abs(b)>.80)continue;
    points.push(v(cx+a*halfW,y+b*halfH,z+rake*b*halfH+turn*a*halfW));
  }
  return points;
}
export function glyphBounds(mesh:THREE.Mesh,cam:THREE.Camera,w:number,h:number,key:'speed'|'gear'){
  const g=mesh.geometry,p=g.getAttribute('position'),ix=g.index,range=mesh.userData.roadReadouts[key] as {start:number;count:number},box=new THREE.Box2(),ink:THREE.Vector3[]=[];
  for(let j=range.start;j<Math.min(range.start+range.count,ix?.count??p.count);j+=3){
    const c=new THREE.Vector3();for(let i=j;i<j+3;i++){
      const pt=mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(p,ix?ix.getX(i):i)),[x,y]=px(pt,cam,w,h);
      box.expandByPoint(new THREE.Vector2(x,y));c.add(pt);
    }ink.push(c.multiplyScalar(1/3));
  }return {box,ink};
}
