import * as THREE from 'three';
import { createVillaActivities } from '../src/villaActivities.js';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createSport } from '../src/villaSportsModel.js';
import { VILLA_ROAD_SPECS } from '../src/villaFleet.js';
import { VILLA_ROAD_SIGHT,villaRoadView } from '../src/villaRoadSight.js';
import { cameraFor,glyphBounds } from './villaRoadSightStudy.js';
import { describe, expect, it } from 'vitest';
import { createVillaScooterModel } from '../src/villaScooterModel.js';
import { createVillaScooter } from '../src/villaScooter.js';

function onscreen(world:THREE.Object3D, kind:string){
  const m:THREE.Mesh[]=[];
  world.traverseVisible(o=>{if(o instanceof THREE.Mesh && o.name.startsWith(kind+'/'))m.push(o);});
  return m;
}

describe('physical driver grips',()=>{
  it.each(['car','pickup','suv','roadster','cabriolet'] as const)('%s leaves both live digits clear while steering', id=>{
    const world=new THREE.Group();
    const model=id==='car'?createVillaVehicle(world):id==='pickup'?createVillaPickupModel(world)
      :id==='suv'?createVillaSuvModel(world):createSport(world,id);
    const pose=VILLA_ROAD_SPECS[id].create();
    pose.speed=23.8;
    pose.handbrake=false;
    const view=villaRoadView(id,pose,pose.yaw+Math.PI,VILLA_ROAD_SIGHT[id].pitch);
    const cam=cameraFor(view,1280,720);
    const state={...createVillaActivities(),seated:id,roadTour:{active:false},
      driving:pose,pickup:pose,suv:pose,roadster:pose,cabriolet:pose};
    expect(onscreen(world,'driver')).toHaveLength(0);
    const ray=new THREE.Raycaster(), d=new THREE.Vector3();
    let ink!:THREE.Mesh;
    world.traverse(o=>{if(o instanceof THREE.Mesh && o.userData.roadReadouts)ink=o;});
    const frames=new Set<THREE.BufferGeometry>();
    const centers:THREE.Vector3[]=[];
    for(let i=-16; i<=16;i++) {
      pose.steering=i*.036;
      model.update(i+20,state);
      world.updateMatrixWorld(true);
      const arms=onscreen(world,'driver');
      expect(arms).toHaveLength(4);
      for(const o of arms)frames.add(o.geometry);
      const left=arms.find(o=>o.name.endsWith('/left'))!;
      centers.push(left.getWorldPosition(new THREE.Vector3()));
      for(const key of ['speed','gear'] as const) {
        const points=glyphBounds(ink,cam,1280,720,key).ink;
        expect(points.length).toBeGreaterThan(0);
        for(const p of points) {
          d.subVectors(p,cam.position);
          ray.far=d.length();ray.set(cam.position,d.normalize());
          const block=ray.intersectObjects(arms,false)[0];
          if(block)throw Error([id,pose.steering,key,block.object.name].join('/'));
        }
      }
    }
    expect(frames.size).toBe(4);
    expect(Math.max(...centers.map(c=>c.distanceTo(centers[16])))).toBeGreaterThan(.05);
    state.roadTour.active=true;
    model.update(48,state);
    expect(onscreen(world,'driver')).toHaveLength(0);
    state.roadTour.active=false;
    model.update(49,state);
    expect(onscreen(world,'driver')).toHaveLength(4);
    model.update(50,{...state,seated:null});
    expect(onscreen(world,'driver')).toHaveLength(0);
  });
  it('banks with the fork, squeezing the lever with two fingers of the right glove',()=>{
    const world=new THREE.Group(), model=createVillaScooterModel(world), bike=createVillaScooter();
    const update=(b:boolean, steering=0,mounted=true)=>{
      model.update(1,{scooter:{...bike,braking:b,handbrake:false,steering},seated:mounted?'scooter':null});
      world.updateMatrixWorld(true);
    };
    update(false);
    const left=world.getObjectByName('rider/left-glove') as THREE.Mesh;
    const right=world.getObjectByName('rider/right-glove') as THREE.Mesh;
    expect(onscreen(world,'rider')).toHaveLength(4);
    const before=left.getWorldPosition(new THREE.Vector3());
    expect(right.morphTargetInfluences![0]).toBe(0);
    update(true,.35);
    expect(left.getWorldPosition(new THREE.Vector3()).distanceTo(before)).toBeGreaterThan(.04);
    expect(right.morphTargetInfluences![0]).toBe(1);
    expect(right.geometry.morphAttributes.position[0].count).toEqual(right.geometry.attributes.position.count);
    expect(left.geometry.morphAttributes.position).toBeUndefined();
    update(false,0,false);
    expect(onscreen(world,'rider')).toHaveLength(0);
  });
});
