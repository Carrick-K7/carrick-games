import * as THREE from 'three';
import { it, expect, describe } from 'vitest';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createSport } from '../src/villaSportsModel.js';
import { createVillaActivities } from '../src/villaActivities.js';
import { createVillaRoadPanels, villaRoadPanelsFor, villaRoadPanelSeconds, villaRoadPanelValues, villaRoadPanelSweep, villaRoadDoorHinge } from '../src/villaRoadPanels.js';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from '../src/villaFleet.js';
import { VILLA_ROAD_SIGHT } from '../src/villaRoadSight.js';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';
import { villaCollides, type VillaCollider } from '../src/villaWorld.js';

const limits:Record<VillaRoadVehicle, [number, number]>={
  car:[52,93536], pickup:[41,93416], suv:[44,95936], roadster:[48,94000], cabriolet:[48,94000],
};

function fixture(id:VillaRoadVehicle){
  const scene=new THREE.Group();
  const model=id==='car'?createVillaVehicle(scene):id==='suv'?createVillaSuvModel(scene):
    id==='pickup'?createVillaPickupModel(scene):createSport(scene,id);
  const root=model.sprungBody.parent!, spec=VILLA_ROAD_SPECS[id];
  const state={...createVillaActivities(),roadPanels:createVillaRoadPanels()};
  const targets=state.roadPanels[id]=villaRoadPanelValues(false);
  const update=(t=0)=>{model.update(t,state);scene.updateMatrixWorld(true);};
  update();
  const meshes:THREE.Mesh<THREE.BufferGeometry,THREE.Material>[]=[];
  root.traverse(n=>{if(n instanceof THREE.Mesh)meshes.push(n);});
  const ray=(x:number,y:number,z:number,dx:number,dy:number,dz:number,subject:THREE.Object3D=root)=>
    new THREE.Raycaster(root.localToWorld(new THREE.Vector3(x,y,z)),
      new THREE.Vector3(dx,dy,dz).transformDirection(root.matrixWorld),0,5).intersectObject(subject,true)[0];
  const local=(p:THREE.Vector3)=>root.worldToLocal(p.clone());
  function dispose(){
    const materials=new Set<THREE.Material>();
    scene.traverse(m=>{
      if(m instanceof THREE.Mesh){
        m.geometry.dispose();
        for(const mat of Array.isArray(m.material)?m.material:[m.material])materials.add(mat);
      }
    });
    const maps=new Set<THREE.Texture>();
    for(const mat of materials){
      for(const o of Object.values(mat))if(o instanceof THREE.Texture)maps.add(o);
      mat.dispose();
    }
    maps.forEach(t=>t.dispose());
  }
  return {scene,model,root,spec,state,targets,update,meshes,ray,local,dispose};
}

const inside=(b:VillaCollider,p:THREE.Vector3)=>
  p.x>b.minX-.005&&p.x<b.maxX+.005&&p.y>b.minY-.005&&p.y<b.maxY+.005&&p.z>b.minZ-.005&&p.z<b.maxZ+.005;

describe.each(VILLA_ROAD_VEHICLES)('%s mechanical apertures',id=>{
  it('keeps the original draw and face budgets including concealed surfaces',()=>{
    const f=fixture(id);
    try{
      const faces=f.meshes.reduce((sum,m)=>sum+(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3,0);
      expect(f.meshes.length).toBeLessThanOrEqual(limits[id][0]);
      expect(faces).toBeLessThanOrEqual(limits[id][1]);
    }finally{f.dispose();}
  });

  it('moves real vertices for every control, inside the clearance survey, and reverses to the stamped positions',()=>{
    const {model,scene,root,spec,state,targets,update,meshes,dispose}=fixture(id);
    try{
      indexVillaRigidSurfaces(scene);
      const origin=root.position;
      const v=new THREE.Vector3(),w=new THREE.Vector3();
      const base=meshes.map(m=>{
        const p=m.geometry.getAttribute('position') as THREE.BufferAttribute;
        return {p,mesh:m,initial:new Float32Array(p.array),matrix:m.matrixWorld.clone()};
      });
      const solids=[...model.colliders,...model.panelColliders];
      for(const k of villaRoadPanelsFor(id)){
        const glass=k.endsWith('Window'),top=k==='roof';
        const seconds=villaRoadPanelSeconds(id,k);
        const sweep=villaRoadPanelSweep(id,k,{x:origin.x,z:origin.z,yaw:0});
        if(k==='driverDoor')spec.setDoorOpen(state,true);
        else targets[k]=true;
        let furthest=0, misses=0, holes=0, lifted=false;
        for(let frame=1;frame<=8;frame++){
          const t=seconds*frame/8;
          update(t);
          expect(model.panelProgress[k]).toBeCloseTo(frame/8,6);
          if(id==='roadster'&&top&&model.panelProgress.rear===1)lifted=true;
          for(const {p,initial,mesh,matrix} of base){
            if(!mesh.visible||p.usage!==THREE.DynamicDrawUsage&&matrix.equals(mesh.matrixWorld))continue;
            // Check material batches as well as nested hinges. The original
            // stamp is immutable even when several doors share one draw.
            for(let i=0;i<p.count;i+=11){
              w.fromArray(initial,i*3).applyMatrix4(matrix);
              v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
              const d=v.distanceTo(w);
              if(d<.001)continue;
              furthest=Math.max(furthest,d);
              if(glass)continue;
              if(!top&&!solids.some(b=>inside(b,v)))holes++;
              if(!sweep.some(b=>v.y>b.y-.003&&v.y<b.y+b.height+.003&&(v.x-b.x)**2+(v.z-b.z)**2<(b.radius+.003)**2))misses++;
            }
          }
        }
        expect(furthest,k+' physical travel').toBeGreaterThan(glass?.115:.28);
        expect(holes,k+' collision envelope').toBe(0);
        expect(misses,k+' interlock sweep').toBe(0);
        if(id==='roadster'&&top){
          expect(lifted).toBe(true);
          expect(model.panelProgress.rear).toBe(0);
        }
        if(k==='driverDoor')spec.setDoorOpen(state,false);
        else targets[k]=false;
        update(2*seconds);
        expect(model.panelProgress[k]).toBe(0);
        let error=0;
        for(const {mesh,matrix,p,initial} of base){
          if(p.usage!==THREE.DynamicDrawUsage&&matrix.equals(mesh.matrixWorld))continue;
          for(let i=0;i<p.count;i+=29){
            w.fromArray(initial,i*3).applyMatrix4(matrix);
            v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
            error=Math.max(error,v.distanceTo(w));
          }
        }
        expect(error,k+' latch alignment').toBeLessThan(.00001);
        update(0);
      }
    }finally{dispose();}
  },20000);

  it('lowers each pane into its own waist and swings each actual leaf into the pedestrian collision world',()=>{
    const {scene,model,root,spec,state,targets,update,meshes,ray,local,dispose}=fixture(id);
    try{
      indexVillaRigidSurfaces(scene);
      for(const k of villaRoadPanelsFor(id)){
        if(!k.endsWith('Window'))continue;
        const pane=meshes.find(m=>m.userData.panel===k)!;
        const side=k.toLowerCase().includes('driver')?1:-1;
        const center=local(new THREE.Box3().setFromObject(pane,true).getCenter(new THREE.Vector3()));
        const test=()=>ray(2*side,center.y,center.z,-side,0,0,pane);
        expect(test()?.object).toBe(pane);
        targets[k]=true;
        update(villaRoadPanelSeconds(id,k)*.29);
        expect(test()?.object).toBe(pane);
        update(2);
        expect(test()).toBeUndefined();
        expect(pane.visible).toBe(false);
        targets[k]=false;
        update(0);
        expect(test()?.object).toBe(pane);
      }
      for(const k of villaRoadPanelsFor(id)){
        if(!k.endsWith('Door'))continue;
        const h=villaRoadDoorHinge(id,k.startsWith('rear'));
        const sign=k.toLowerCase().includes('driver')?1:-1;
        // Use the outer pulling edge. The short rear pickup leaf only
        // clears the broad truck footprint in the final third of its arc.
        const radius=(h.z-h.edge)*.9;
        const witness=root.localToWorld(new THREE.Vector3(
          sign*(h.x+radius*Math.sin(h.angle)-.05),.02,h.z-radius*Math.cos(h.angle)-.055));
        const hits=()=>villaCollides(witness,[...model.colliders,...model.panelColliders],1.72);
        expect(hits(),k+' closed').toBe(false);
        if(k==='driverDoor')spec.setDoorOpen(state,true);else targets[k]=true;
        update();
        expect(hits(),k+' open').toBe(true);
        spec.setDoorOpen(state,false);targets[k]=false;update();
        expect(hits()).toBe(false);
      }
    }finally{dispose();}
  });

  it('reveals a real recessed engine, luggage or load floor instead of exposing a second closed lid',()=>{
    const {root,model,targets,update,ray,local,dispose}=fixture(id);
    try{
      for(const k of ['front','rear'] as const){
        if(id==='pickup'&&k==='rear'){
          const span=()=>ray(0,1,-3.75,0,0,1).distance;
          const walker=root.localToWorld(new THREE.Vector3(0,.02,-3.24));
          const blocked=()=>villaCollides(walker,[...model.colliders,...model.panelColliders],1.72);
          expect(span()).toBeLessThan(1.2);
          expect(blocked()).toBe(false);
          targets.rear=true;update();
          expect(span()).toBeGreaterThan(2.6);
          expect(blocked()).toBe(true);
          const platform=local(ray(0,1,-3.15,0,-1,0).point);
          expect(platform.y).toBeGreaterThan(.74);
          expect(platform.y).toBeLessThan(.82);
        }else{
          const z=k==='front'?(id==='pickup'?1.96:1.73):id==='cabriolet'?-1.63:id==='suv'?-2.1:-1.82;
          const closed=local(ray(0,3,z,0,-1,0).point).y;
          targets[k]=true;update();
          const open=local(ray(0,closed+.19,z,0,-1,0).point).y;
          expect(closed-open).toBeGreaterThan(.14);
          expect(open).toBeGreaterThan(.275);
        }
        targets[k]=false;update();
      }
    }finally{dispose();}
  });
});

it.each(['roadster','pickup','cabriolet'] as const)('%s clears the head and exposes the sky when the roof is stowed',id=>{
  const {scene,root,model,targets,update,ray,dispose}=fixture(id);
  try{
    indexVillaRigidSurfaces(scene);
    const eye=VILLA_ROAD_SIGHT[id];
    const sky=()=>ray(eye.x,eye.y,eye.z,0,1,0);
    const first=sky().distance;
    expect(first).toBeGreaterThan(.14);
    targets.roof=true;
    const seconds=villaRoadPanelSeconds(id,'roof');
    for(let i=1;i<=30;i++){
      update(i*seconds/30);
      const overhead=sky();
      if(overhead)expect(overhead.distance).toBeGreaterThan(.135);
      if(id==='roadster'&&i===13){
        const behind=root.localToWorld(new THREE.Vector3(0,.03,-3.17));
        expect(villaCollides(behind,model.panelColliders,1.7)).toBe(true);
      }
    }
    expect(sky()).toBeUndefined();
    if(id==='roadster'){
      const glass=root.getObjectByName('roadster-removable-glass')!;
      const footprint=new THREE.Box3().setFromObject(glass,true).translate(root.position.clone().negate());
      expect(footprint.max.y).toBeLessThan(.5);
      expect(footprint.min.y).toBeGreaterThan(.39);
      expect(footprint.max.z).toBeLessThan(-1.37);
      expect(footprint.min.z).toBeGreaterThan(-2.09);
    }
    targets.roof=false;update(seconds*2);
    expect(sky().distance).toBeCloseTo(first,6);
  }finally{dispose();}
});

it('lowers the rigid Roadster pane between the head restraints and the return of the rear fascia',()=>{
  const {root,targets,update,dispose}=fixture('roadster');
  try{
    const roof=root.getObjectByName('roadster-removable-glass')!;
    const pane=roof.getObjectByProperty('isMesh',true) as THREE.Mesh<THREE.BufferGeometry>;
    const p=pane.geometry.getAttribute('position');
    const seconds=villaRoadPanelSeconds('roadster','roof');
    targets.roof=true;
    update(.721*seconds);
    const at=(i:number)=>pane.localToWorld(new THREE.Vector3().fromBufferAttribute(p,i));
    const upper=Array.from({length:p.count},(_,i)=>at(i));
    const bounds=new THREE.Box3().setFromPoints(upper);
    // Cast from the actual leading and trailing edges along the final
    // vertical stroke. The glass must come to rest above the support pads.
    const rays=new Map<string,{index:number;space:number}>();
    const down=new THREE.Vector3(0,-1,0);
    for(const [i,v] of upper.entries()){
      if(v.z>bounds.min.z+.003&&v.z<bounds.max.z-.003)continue;
      const key=v.x.toFixed(1)+'/'+v.z.toFixed(2);
      if(rays.has(key))continue;
      const hits=new THREE.Raycaster(v,down,.001,1).intersectObject(root,true);
      rays.set(key,{index:i,space:hits[0]?.distance??Infinity});
    }
    expect(rays.size).toBeGreaterThan(20);
    update(seconds);
    for(const {index,space} of rays.values()){
      const travel=upper[index].distanceTo(at(index));
      expect(travel).toBeGreaterThan(.6);
      expect(space).toBeGreaterThanOrEqual(travel);
    }
  }finally{dispose();}
});
