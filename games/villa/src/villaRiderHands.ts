import * as THREE from 'three';
import { knittedSleeve, reachFrom, seatOnGrip, wrapFingers } from './villaGrasp.js';

const mk = (side:number,fork:THREE.Object3D) => {
  const cuff=knittedSleeve(side===1?'rider/clutch-cuff':'rider/throttle-cuff',fork);
  cuff.material.color.setHex(0x69636a);
  // Local +Y runs from the end cap towards the switches. +X is the back
  // of the hand. Mirror the whole basis in the steering fork for the right.
  const basis=new THREE.Group();
  const y=new THREE.Vector3(-129,20,56).normalize();
  const z=new THREE.Vector3(56,0,129).normalize();
  const x=new THREE.Vector3().crossVectors(y,z);
  const frame=new THREE.Matrix4().makeBasis(x,y,z);
  frame.setPosition(.28,.5696,-.323);
  if(side<0)frame.premultiply(new THREE.Matrix4().makeScale(-1,1,1));
  frame.decompose(basis.position,basis.quaternion,basis.scale);
  basis.name=side===1?'rider/left':'rider/right';
  const idle=wrapFingers(18.5,true,side<0?[66,67]:undefined);
  const cyl=():[number,number,number,number]=>[.0188,.0188,.0188,0];
  seatOnGrip(idle.model,cyl);
  const glove=idle.model.mesh(basis.name+'-glove',.48);
  if(side<0) {
    const close=wrapFingers(18.5,true,[37,34]);
    seatOnGrip(close.model,cyl);
    const squeezed=close.model.mesh('squeeze');
    const a=squeezed.geometry.attributes;
    glove.geometry.morphAttributes.position=[a.position];
    glove.geometry.morphAttributes.normal=[a.normal];
    glove.updateMorphTargets();
    squeezed.geometry.dispose();
    squeezed.material.dispose();
  }
  basis.add(glove);
  return {basis,cuff,glove,side,wrist:idle.wrist.applyMatrix4(frame)};
};

export function motorcycleHands(lean:THREE.Group, fork:THREE.Group) {
  const elbow=new THREE.Vector3(), palm=new THREE.Vector3();
  let pair: ReturnType<typeof mk>[]|undefined;
  return (mounted:boolean, brake:boolean) => {
    if(!pair) {
      if(!mounted)return;
      pair=[mk(1,fork),mk(-1,fork)];
      for(const h of pair) {
        lean.add(h.cuff);
        fork.add(h.basis);
      }
    }
    for(const {basis,cuff,glove,side,wrist} of pair) {
      basis.visible=cuff.visible=mounted;
      if (!mounted)continue;
      if (side===-1)glove.morphTargetInfluences![0]=brake?1:0;
      palm.copy(wrist).applyQuaternion(fork.quaternion).add(fork.position);
      elbow.set(side*.298,.891,-.079);
      reachFrom(cuff,palm,elbow);
    }
  };
}
