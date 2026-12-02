import * as THREE from 'three';
import type { VillaPosition } from './villaWorld.js';
import { createVillaBadminton, VILLA_BADMINTON as B, VILLA_BADMINTON_STROKE_TIME, villaBadmintonReachable, villaBadmintonServiceBox, type VillaBadmintonState } from './villaBadminton.js';
import { badmintonGuide, badmintonRacquet, badmintonShuttle, badmintonTrainerHead } from './villaBadmintonEquipment.js';
import { addBadmintonPavilion, badmintonParkedGrip } from './villaBadmintonPavilion.js';

/** Four immutable surface batches. The moving equipment lives under a separate
 * unbaked rig. No clock, upload, extra light or render pass of its own. */
export function createVillaBadmintonModel(parent:THREE.Object3D) {
  const root=new THREE.Group();root.name='villa-badminton-pavilion';root.position.set(B.centre.x,0,B.centre.z);parent.add(root);
  const racquet=badmintonRacquet(), feather=badmintonShuttle(), finish=addBadmintonPavilion(root,racquet,feather);
  const rig=new THREE.Group();rig.name='villa-badminton-practice';rig.userData.animated=true;root.add(rig);
  const gear=(g:THREE.BufferGeometry,name:string)=>{const m=new THREE.Mesh(g,finish);m.name=name;m.receiveShadow=true;rig.add(m);return m;};
  const held=gear(racquet,'badminton/borrowed-racquet'), bird=gear(feather,'badminton/feather-shuttle');
  const face=gear(badmintonTrainerHead(),'badminton/travelling-racquet'),mark=gear(badmintonGuide(),'badminton/meeting-mark');
  const up=new THREE.Vector3(0,1,0), head=new THREE.Vector3(), hand=new THREE.Vector3(), shaft=new THREE.Vector3();
  const normal=new THREE.Vector3(),right=new THREE.Vector3(),tmp=new THREE.Vector3(),basis=new THREE.Matrix4();
  let parked=false;
  const update=(s:VillaBadmintonState,p:VillaPosition,yaw:number)=>{
    if (parked && s.phase==='idle')return;
    parked=s.phase==='idle';
    const flight=s.phase==='inbound'||s.phase==='outbound',x=p.x-B.centre.x,z=p.z-B.centre.z;
    const tip=s.shuttle;bird.position.set(tip.x-B.centre.x,tip.y,tip.z-B.centre.z);
    if(flight){tmp.set(-s.velocity.x,-s.velocity.y,-s.velocity.z).normalize();bird.quaternion.setFromUnitVectors(up,tmp);}
    else if(s.phase==='down')bird.rotation.set(0,0,B.shuttleRestTilt);else bird.rotation.set(0,0,0);
    const recoil=s.trainerSwing>0 ? Math.sin(Math.PI*(1-s.trainerSwing/.26)) : 0;
    face.position.set(B.trainer.x-B.centre.x+.048*recoil,B.trainer.y,s.trainerZ-B.centre.z);face.rotation.set(0,Math.PI/2,recoil*.13,'YXZ');
    mark.visible=(flight && !s.fault) || s.phase==='down' || (s.phase==='ready' && !villaBadmintonServiceBox(p));
    if(mark.visible){
      // From eye height the fallen cork is barely two pixels from across court.
      // Reuse the same small floor mark for the initial serve and physical recovery.
      const spot=flight?s.receive:s.phase==='ready'?B.serve:tip;
      mark.position.set(spot.x-B.centre.x+(flight?B.meetingOffset:0),.0025,spot.z-B.centre.z);
      mark.scale.setScalar(s.phase==='down'?.67:villaBadmintonReachable(s,p,yaw)?.83:1);
    }
    if(parked){const a=badmintonParkedGrip;held.position.set(a.x,a.y,a.z);held.rotation.set(0,-Math.PI/2,0);return;}
    // The grip is attached to the right forearm, but the head meets the *actual*
    // struck cork, then recovers. A whiff cannot swing the racquet across the room.
    const co=Math.cos(yaw),sn=Math.sin(yaw),progress=s.swing/VILLA_BADMINTON_STROKE_TIME;
    const sweep=progress>0 ? Math.sin((1-progress)*Math.PI)*.48 : 0;
    hand.set(x+.285*co-.43*sn,p.y+1.125,z-.285*sn-.43*co);
    head.set(x+(.315-sweep)*co-(.61+.12*sweep)*sn,p.y+1.62+.16*sweep,z-(.315-sweep)*sn-(.61+.12*sweep)*co);
    if(progress>0 && (s.event==='return'||s.event==='serve'))head.lerp(tmp.set(s.contact.x-B.centre.x,s.contact.y,s.contact.z-B.centre.z),progress**1.7);
    else if(!s.swing && villaBadmintonReachable(s,p,yaw))head.lerp(tmp.copy(bird.position),.52);
    shaft.subVectors(head,hand).normalize();if(shaft.lengthSq()<.0001)shaft.copy(up);
    normal.set(-sn,0,-co);right.crossVectors(shaft,normal);if(right.lengthSq()<.0001)right.set(co,0,-sn);right.normalize();normal.crossVectors(right,shaft).normalize();
    held.quaternion.setFromRotationMatrix(basis.makeBasis(right,shaft,normal));held.position.copy(head).addScaledVector(shaft,-.523);
  };
  update(createVillaBadminton(),B.approach,Math.PI/2);
  return {root,update};
}
