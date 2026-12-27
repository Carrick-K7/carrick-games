import * as THREE from 'three';
import { motorcycleHands } from './villaRiderHands.js';
import { VillaModelBuilder } from './villaModel.js';
import { PLAYER_RADIUS, setVillaColliderNarrowPhase, type VillaCollider } from './villaWorld.js';
import { createVillaScooter, registerVillaScooterColliders, villaMotorcycleLean, villaScooterAnchors,
  VILLA_SCOOTER_LIMITS as limits, type VillaScooterState } from './villaScooter.js';
import { villaTerrainOrientation } from './villaEstateLayout.js';
import { motorContact } from './villaMotorFinish.js';
import { motorcycleFinishes, motorcycleFairing } from './villaScooterPresswork.js';
import { motorcycleWheel, motorcycleFork, motorcycleFrame } from './villaMotorcycleHardware.js';
import { motorcycleDisplay } from './villaMotorcycleDisplay.js';

/** Preserve the original two-wheeler's controller slot and collider identity.
 * The motorcycle uses separate front and rear rolling radii and a raked fork. */
export function createVillaScooterModel(parent:THREE.Object3D) {
  const root=new THREE.Group(), lean=new THREE.Group(), front=new THREE.Group(), swing=new THREE.Group();
  root.name='villa-820rr';lean.name='scooterLean';front.name='scooterSteeringFork';swing.name='820RR/swingarm';
  root.userData={rideable:true,model:'ZXMOTO 820RR',displacement:818.8,cylinders:3,electric:false,wheels:2,front:'+Z'};
  parent.add(root);root.add(lean);lean.add(front,swing);
  front.position.set(0,limits.wheelRadius,limits.wheelbase/2);
  swing.position.set(0,limits.rearRadius,-limits.wheelbase/2);
  const m=motorcycleFinishes();
  const body=new VillaModelBuilder(lean,'scooterBody');
  motorcycleFairing(body,m);
  motorcycleFrame(body,m);
  const display=motorcycleDisplay(body,m);
  body.finish();
  const lever=motorcycleFork(front,m);
  const hands=motorcycleHands(lean,front);
  const nose=motorcycleWheel(front,m,true),rear=motorcycleWheel(swing,m,false);
  const updateContact=motorContact(root,[rear.tyre,nose.tyre],0,limits.wheelbase/2,1.035);
  const prop=new VillaModelBuilder(lean,'scooterFoldingStand');
  prop.root.position.set(.153,.336,-.149);
  prop.beam([0,0,0],[.133,-.327,-.055],.01,m.frame);
  prop.box(.133,-.331,-.055,.046,.01,.057,m.frame,.003);
  prop.finish();

  const fallback=createVillaScooter();
  const collider:VillaCollider={...villaScooterAnchors(fallback).body}, colliders=[collider];
  registerVillaScooterColliders(colliders);
  const inverse=new THREE.Matrix4(),query=new THREE.Vector3();
  setVillaColliderNarrowPhase(collider,(p,height)=>{
    if(p.y>=collider.maxY||p.y+height<=collider.minY)return false;
    const {x,z}=query.set(p.x,p.y,p.z).applyMatrix4(inverse);
    return Math.hypot(Math.max(0,Math.abs(x)-limits.halfWidth),Math.max(0,Math.abs(z)-limits.halfLength))<PLAYER_RADIUS;
  });
  const rake=24.6*Math.PI/180, axis=new THREE.Vector3(0,Math.cos(rake),-Math.sin(rake));
  let previous='';
  const update=(_time:number,state:{scooter?:VillaScooterState;seated?:string|null})=>{
    const pose=state.scooter??fallback;
    const bike=[pose.x,pose.z,pose.yaw].every(Number.isFinite)?pose:fallback;
    const speed=THREE.MathUtils.clamp(bike.speed||0,-limits.maxReverse,limits.maxSpeed);
    const steering=THREE.MathUtils.clamp(bike.steering||0,-limits.maxSteer,limits.maxSteer);
    const travel=Number.isFinite(bike.wheelTravel)?bike.wheelTravel!:Number.isFinite(bike.distance)?bike.distance:0;
    const mounted=state.seated==='scooter', braking=!!(bike.braking||bike.handbrake);
    const bank=mounted?villaMotorcycleLean(bike):0;
    const signature=[bike.x,bike.z,bike.yaw,speed,steering,bank,travel,mounted,braking].join('/');
    if(previous===signature)return false;
    previous=signature;
    const terrain=villaTerrainOrientation(bike.x,bike.z,bike.yaw);
    root.position.set(bike.x,terrain.y,bike.z);
    root.rotation.set(terrain.pitch,bike.yaw,terrain.roll,terrain.order);
    lean.rotation.z=bank;
    front.quaternion.setFromAxisAngle(axis,-steering/axis.y);
    lever.rotation.y=braking?-.32:0;
    hands(mounted,braking);
    prop.root.rotation.x=mounted?1.34:0;
    m.tail.emissiveIntensity=braking?1.68:.32;
    m.lens.emissiveIntensity=mounted?1.35:.32;
    display(speed,mounted);
    nose.rotate(travel);rear.rotate(travel);
    updateContact();
    root.updateWorldMatrix(true,false);inverse.copy(root.matrixWorld).invert();
    Object.assign(collider,villaScooterAnchors(bike).body);
    return true;
  };
  update(0,{});
  return {colliders,update};
}
