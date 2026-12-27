import * as THREE from 'three';
import { HandSculpt, type Section } from './villaHandSculpt.js';
import { knittedSleeve, reachFrom } from './villaGrasp.js';
import { arch } from './villaGongfu.js';
import { porcelainGrip } from './villaTeaGrip.js';

const skin=0xe0ab90, pink=0xe5b398, nail=0xf1c9b0;
const point=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);

// The pot's local spout faces +X. Thumb and middle finger oppose one
// another across the handle, with the index resting on the back of the
// finial. The little pot has a vent at its very centre.
function potHand(large:boolean) {
  const m=new HandSculpt();
  const dx=large?14:0, down=large?5:0;
  const bx=-51-dx;
  m.sweep([[-147-dx,58,33,22,17],[-134-dx,55,30,28,22],[-117-dx,52,22,30,21],
    [-102-dx,47,12,32,21],[-91-dx,45,0,32,19],[-83-dx,45,-10,28,17],
    [-78-dx,43,-16,23,14],[-75-dx,42,-20,0,0]],skin);
  // Leave the heel of the pot and the near side of the loop visible.
  m.sweep([[bx-57,51,25,9,11],[bx-44,48,25,17,14],[bx-29,44,22,14,12],
    [bx-21,40-down*.5,18,12,11],[bx-16,39-down,16,10.6,10.5,.91],
    [bx-11,39-down,15,10,10],[bx-3,39-down,large?13.60:13.1,10,9.8],[bx+4,39-down,14.4,9,9.2],
    [bx+10,39-down,15,6,6],[bx+12,39-down,15,0,0]],pink);
  m.sweep([[bx-12,40-down,24,0,0],[bx-10,40-down,24.4,4,.9],
    [bx-5,40-down,24,6,1.3],[bx+1,40-down,23.6,5.7,1.2],[bx+6,40-down,23,4,.86],
    [bx+8,40-down,22,0,0]],nail,'y','nail',12);
  const h=large?65.10:68.23;
  m.sweep([[bx-51,62,4,6,9],[bx-38,70,1,12,11],[bx-26,76,-2,10,10],
    [bx-10,80,-3,9,9],[bx,80,-4,9.9,9.3],[bx+4,79.6,-4,8.7,8.7,.92],
    [-31,77,-4,9,9],[-22,h+3,-3,8.9,8.2],[-18,h+1,-3,8.2,8,.94],
    [-13,h,-2,8.4,8.5],[-8,h,-2,8,8.3],[-5,h,-2,6,7],[-2,h,-2,3,4],[0,h,-2,0,0]],skin);
  m.sweep([[-17,h+8,-3,0,0],[-14,h+8,-3,3.5,1],[-9,h+8,-2,5,1],
    [-5,h+6.7,-2,4.5,1],[-3,h+5,-2,0,0]],nail,'z','nail',12);
  m.sweep([[bx-41,49,-5,6,9],[bx-29,51,-14,11,10],[bx-20,48,-20,9.8,10],
    [bx-13,42,-21,10,9],[bx-5,36-down,-17,9,8.3,.94],
    [bx+1,33-down,-12.8,8.8,8.4],[bx+7,29-down,-12,7,7],
    [bx+9,28-down,-12,0,0]],skin);
  for(let i=0;i<2;i++){
    const x=bx-21-i*15, y=28-i*8;
    m.sweep([[x-26,y+6,2,7,9],[x-19,y+4,-8,10,10],[x-10,y,-15,9,9.5],
      [x+2,y-5,-18,8.8,9],[x+7,y-10,-14,8,8,.94],[x+8,y-13,-7,7.5,7],
      [x+6,y-13,0,6,6],[x+4,y-13,4,0,0]],0xd49c80);
  }
  return {mesh:m.mesh(large?'visitor/broad-pot':'visitor/pearl-pot'), wrist:point(-.136-dx*.001,.055,.030)};
}

function bailHand() {
  const m=new HandSculpt();
  // Four fingers fold under the straight central winding of the bamboo
  // arch. The outside pads descend with the curved ends of the binding.
  m.sweep([[-94,39,-35,22,19],[-84,36,-29,28,23],[-69,31,-20,30,22],
    [-50,27,-12,34,20],[-35,23,-6,37,18],[-21,22,-3,36,18],
    [-9,21,-2,35,14],[0,19,-1,32,10],[4,17,0,0,0]],skin,'z','skin',22);
  for(let i=0;i<4;i++){
    const z=25-16.7*i,w=9.2-i*.45,d=i===0||i===3?3:0;
    const profile:Section[]=[[-19,21,z,9,9],[-7,20,z,w+1,11],[4,16.55,z,w,9],
      [12.85,10-d,z,w,9.05],[15,2-d,z,w*.96,8.1,.92],[15,-5-d,z,w,8.4],
      [10,-12-d,z,w*.92,8],[2,-15-d,z,w*.90,8],[-5,-15-d,z,w*.84,7,.95],
      [-10,-12-d,z,w*.70,6],[-13,-9-d,z,0,0]];
    m.sweep(profile,skin,'z');
  }
  m.sweep([[-69,30,2,12,8],[-55,22,12,17,14],[-41,16,16,15,13],
    [-32,5,13,12,12],[-27,2,7,11,10,.95],[-21,0,-4,10,10],[-17,-1,-12,9,9],
    [-15,-1,-17,6,6],[-14,-2,-19,0,0]],pink);
  return {mesh:m.mesh('visitor/bamboo-bail'),wrist:point(-.083,.036,-.028)};
}

function scoopHand() {
  const m=new HandSculpt();
  m.sweep([[-223,53,49,24,17],[-210,48,40,30,22],
    [-185,43,22,32,23],[-170,37,6,28,22],[-158,35,0,24,18],
    [-147,34,-2,15,13],[-145,34,-4,0,0]],skin);
  m.sweep([[-186,39,24,9,9],[-167,36,37,15,12],[-142,34,45,12,11],
    [-119,32,47,11,10,.93],[-108,31,46,10,10],[-96,32,43,8,9],[-92,33,41,0,0]],pink);
  m.sweep([[-111,34,56,0,0],[-108,34,55.8,4,.8],[-101,34,54.4,5.6,1.1],
    [-97,34,53,4,1],[-95,34,51,0,0]],nail,'y','nail',10);
  for(let i=0;i<4;i++) {
    const x=-89-i*15;
    m.sweep([[-185+i*6,36,0,6,9],[-160-i*3,38,-16,11,11],
      [x-33,37,-37,10,10],[x-11,34,-47,9,9,.96],
      [x-3,26,-48,9,9],[x,19,-46+i*2,8.5,8],
      [x,14,-42+i*2,7,7],[x,11,-38+i*2,0,0]],skin);
  }
  return {mesh:m.mesh('visitor/porcelain-scoop'),wrist:point(-.215,.051,.043)};
}

type Grip = ReturnType<typeof potHand>;
function gesture(root:THREE.Group, bake:()=>Grip, off:THREE.Vector3, towards:THREE.Vector3) {
  let hand:Grip|undefined;
  let cuff:ReturnType<typeof knittedSleeve>;
  const wrist=point(0,0,0), elbow=point(0,0,0);
  return (at:THREE.Object3D, weight:number, h=0)=>{
    if(weight<=0) {
      if(hand)hand.mesh.visible=cuff.visible=false;
      return;
    }
    if(!hand){
      hand=bake();
      cuff=knittedSleeve(hand.mesh.name+'-sleeve',root);
      root.add(hand.mesh,cuff);
    }
    const mesh=hand.mesh;
    mesh.visible=cuff.visible=true;
    mesh.quaternion.copy(at.quaternion);
    mesh.position.set(0,h,0).applyQuaternion(mesh.quaternion).add(at.position).addScaledVector(off,1-weight);
    wrist.copy(hand.wrist).applyQuaternion(mesh.quaternion).add(mesh.position);
    reachFrom(cuff,wrist,elbow.copy(wrist).add(towards));
  };
}

export function serviceHands(root:THREE.Group) {
  const back=point(-.51,.26,.04), near=point(-.64,.26,.47);
  const small=gesture(root,()=>potHand(false),near,back);
  const large=gesture(root,()=>potHand(true),near,back);
  const kettle=gesture(root,bailHand,point(-.38,.42,-.17),point(-.73,.31,-.21));
  const scoop=gesture(root,scoopHand,point(-.34,.16,.46),point(-.52,.18,.43));
  let sip:ReturnType<typeof porcelainGrip>|undefined;
  const lift=point(0,0,0);
  return function follow(t:number,brew:boolean,pour:boolean,reserve:boolean,big:boolean,drinking:boolean,
    jug:THREE.Object3D,pot:THREE.Object3D,chahe:THREE.Object3D,cup:THREE.Object3D) {
    const hot=brew?arch(t,.02,.24,1.45,1.65)+arch(t,3.92,4.09,6.05,6.33):0;
    const tea=brew?arch(t,1.04,1.30,2.88,3.15):pour?arch(t,0,.15,reserve?4.03:5.43,reserve?4.2:5.6):0;
    kettle(jug,hot,.163);
    small(pot,big?0:tea);
    large(pot,big?tea:0);
    scoop(chahe,brew?arch(t,3.10,3.32,4.42,4.67):0);
    const hold=drinking&&cup.visible?arch(t,0,.30,2.51,2.80):0;
    if(hold>0) {
      if(!sip) {
        sip=porcelainGrip();
        sip.name='visitor/sipping';
        root.add(sip);
      }
      sip.visible=true;
      // Use the same porcelain contact frame as the carried cup.
      sip.quaternion.copy(cup.quaternion);
      lift.set(-.015+.42*(1-hold),-.024+.068*(1-hold),.19*(1-hold));
      sip.position.copy(lift).applyQuaternion(sip.quaternion).add(cup.position);
    } else if(sip)sip.visible=false;
  };
}
