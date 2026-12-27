import * as THREE from 'three';
import { HandSculpt } from './villaHandSculpt.js';
import { knittedSleeve, reachFrom, seatOnGrip, sleeveWool, sweater, wrapFingers } from './villaGrasp.js';

export function corkGrip(pole:THREE.Object3D) {
  // Same player and cuff as the tea service. Curl around the tapered cork,
  // with the index on the tip side of the brass winding check.
  const { model }=wrapFingers(24);
  seatOnGrip(model,h=>{
    const radius=.021+.003*(.275-h)/.42+.0006;
    return [radius,radius,radius,0];
  });
  model.sweep([[43,-9,-72,20,19,.55],[44,-9,-73,33,28,.83],
    [45,-10,-75,36,32],[46,-11,-78,36,32],[57,-27,-94,38,34],
    [61,-34,-98,38,34,.78]],sweater,'y','knit');
  model.sweep([[59,-31,-96,33,30,.63],[65,-40,-100,41,38,.88],[76,-52,-109,44,40],
    [84,-65,-115,46,41],[98,-87,-124,43,40,.83],[112,-99,-129,47,43],
    [192,-211,-176,51,45],[273,-383,-229,58,55],[283,-393,-235,0,0]],sweater,'y','drape',24);
  const grip=model.mesh('leisure-rod-grip',.76,sleeveWool(pole));
  const theta=.68, c=Math.cos(theta), s=Math.sin(theta);
  const frame=new THREE.Matrix4().set(c,0,-s,0,-s,0,-c,0,0,-1,0,.104,0,0,0,1);
  frame.decompose(grip.position,grip.quaternion,grip.scale);
  return grip;
}

export function windingHand(pole: THREE.Object3D, spindle: THREE.Object3D) {
  const m=new HandSculpt();
  m.sweep([[-126,-24,91,27,19],[-98,-21,63,32,19],[-74,-18,40,36,19],
    [-54,-16,21,36,17],[-46,-16,7,32,14],[-42,-16,-5,23,12],
    [-40,-16,-9,0,0]],0xdca88b);
  // Pad of the thumb above the knob. Index curls round the lower half.
  m.sweep([[-93,-7,62,9,8],[-78,2,43,15,13],[-57,9,29,13,11],
    [-32,15,17,12,11],[-20,19,6,11,10],[-12,19,-4,9,9],[-7,18,-9,0,0]],0xe3ad92);
  m.sweep([[-32,25,14,0,0],[-27,27,11,5,1],[-21,29,4,6,1],
    [-15,28,-2,5,1],[-12,27,-4,0,0]],0xefcbb7,'z','nail');
  for(let i=0;i<4;i++) {
    const r=9.1-i*.53, y=-3-16*i, off=i*2;
    m.sweep([[-60,y,15,r+1,11],[-47,y,1,r+1,10],[-36,y-1,-10,r,9],
      [-24,y-3,-18+off,r,9],[-13,y-8,-17+off,r*.92,8,.92],
      [-8,y-14,-8+off,r*.87,8],[-8,y-15,1+off,r*.74,7],
      [-10,y-16,8+off,0,0]],0xdba389);
  }
  const palm=m.mesh('leisure-crank-grip'), cuff=knittedSleeve('leisure-crank-cuff',pole);
  pole.add(palm,cuff);
  const wrist=new THREE.Vector3(), elbow=new THREE.Vector3(-.49,-.135,.428);
  return (approach:number) => {
    palm.visible=cuff.visible=approach>0;
    if(!palm.visible)return;
    // The knob turns freely about its spindle. Its centre travels in a
    // circle while the player's palm retains the orientation of the wrist.
    palm.position.set(-.030,.034,.016).applyQuaternion(spindle.quaternion).add(spindle.position);
    palm.position.x-=.37*(1-approach);
    palm.position.y-=.24*(1-approach);
    palm.position.z+=.194*(1-approach);
    wrist.set(-.113,-.022,.078).add(palm.position);
    reachFrom(cuff,wrist,elbow);
  };
}
