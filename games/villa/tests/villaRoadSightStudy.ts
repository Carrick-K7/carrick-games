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
  type Node={box:THREE.Box3;children?:Node[];buckets?:THREE.Mesh[]};
  const trees:{mesh:THREE.Mesh;inverse:THREE.Matrix4;node:Node;positions:THREE.BufferAttribute;version:number}[]=[];
  function update(roadPanels?:VillaRoadPanels,time=1){
    sedan?.update(time,{...createVillaActivities(),driving:state,roadPanels});
    truck?.update(time,{pickup:state,roadPanels});suv?.update(time,{suv:state,roadPanels});scene.updateMatrixWorld(true);
    for(const row of trees)row.inverse.copy(row.mesh.matrixWorld).invert();}
  update();
  const direct:THREE.Mesh[]=[],roadMeshes:THREE.Mesh[]=[];root.traverseVisible(n=>{if(n instanceof THREE.Mesh)roadMeshes.push(n);});
  const tree=(buckets:THREE.Mesh[]):Node=>{
    const box=new THREE.Box3();for(const b of buckets)box.union(b.geometry.boundingBox!);if(buckets.length<=4)return {box,buckets};
    const size=box.getSize(new THREE.Vector3()),axis=size.x>size.y?(size.x>size.z?'x':'z'):(size.y>size.z?'y':'z');
    buckets.sort((a,b)=>a.geometry.boundingSphere!.center[axis]-b.geometry.boundingSphere!.center[axis]);const cut=buckets.length>>1;
    return {box,children:[tree(buckets.slice(0,cut)),tree(buckets.slice(cut))]};
  };
  // Large authored material batches span the whole car. Spatially index their ORIGINAL triangles just for the test;
  // Three.Mesh.raycast still owns vertex intersection, material sidedness and drawRange. Each bucket shares its
  // source position buffer AND live matrixWorld. Door batches share their position buffers with a large
  // fixed shell. Reuse the index only while those vertices are unchanged. Any actuator update, replacement
  // buffer or restricted draw range immediately falls back to the original unsliced mesh.
  const source=new Map<THREE.Object3D,THREE.Mesh>();
  for(const m of roadMeshes) {
    const g=m.geometry,p=g.getAttribute('position');
    source.set(m,m);
    if(!(g.userData.villaRigidBatch||g.userData.animated)||!(p instanceof THREE.BufferAttribute)||
      Array.isArray(m.material)||g.index||p.count<2000||g.morphAttributes.position||g.drawRange.start||g.drawRange.count!==Infinity){
      direct.push(m);continue;
    }
    const cells=new Map<string,{ix:number[];box:THREE.Box3}>();const point=new THREE.Vector3();
    for(let i=0;i<p.count;i+=3){
      const cell=[0,1,2].map(axis=>Math.floor((p.getComponent(i,axis)+p.getComponent(i+1,axis)+p.getComponent(i+2,axis))/.66)).join(':');
      let bin=cells.get(cell);if(!bin){bin={ix:[],box:new THREE.Box3()};cells.set(cell,bin);}
      for(let j=i;j<i+3;j++){bin.ix.push(j);bin.box.expandByPoint(point.fromBufferAttribute(p,j));}
    }
    const buckets:THREE.Mesh[]=[];
    for(const bin of cells.values()){
      const part=new THREE.BufferGeometry();part.setAttribute('position',p);part.setIndex(bin.ix);part.boundingBox=bin.box;part.boundingSphere=bin.box.getBoundingSphere(new THREE.Sphere());
      const bucket=new THREE.Mesh(part,m.material);bucket.matrixWorld=m.matrixWorld;buckets.push(bucket);source.set(bucket,m);
    }
    trees.push({mesh:m,inverse:m.matrixWorld.clone().invert(),node:tree(buckets),positions:p,version:p.version});
  }
  const ray=new THREE.Raycaster(),localRay=new THREE.Ray(),hits:THREE.Intersection[]=[],candidates:THREE.Mesh[]=[];
  function gather(node:Node){if(!localRay.intersectsBox(node.box))return;if(node.children){for(const child of node.children)gather(child);}else candidates.push(...node.buckets!);}
  const cast=(from:THREE.Vector3,unit:THREE.Vector3,far=6,near=.001)=>{
    ray.set(from,unit);ray.near=near;ray.far=far;hits.length=0;candidates.length=0;candidates.push(...direct);
    for(const row of trees){
      const g=row.mesh.geometry;
      if(row.positions.version!==row.version||row.positions!==g.getAttribute('position')||g.index||
        g.drawRange.start||g.drawRange.count!==Infinity){candidates.push(row.mesh);continue;}
      localRay.copy(ray.ray).applyMatrix4(row.inverse);gather(row.node);
    }
    ray.intersectObjects(candidates,false,hits);
    for(const h of hits)h.object=source.get(h.object)!;return hits;
  };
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
    for(const [b,original] of source)if(original!==b)(b as THREE.Mesh).geometry.dispose();for(const m of mats)m.dispose();scene.clear();}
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
