import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { bentRail, ovalLoop, sectionLoft, turnedSection, type P3 } from './villaVehicleSections.js';
import { motorTyreStock } from './villaMotorFinish.js';
import { VILLA_SCOOTER_LIMITS as bike } from './villaScooter.js';
import { sideBlade, type MotorcycleFinish } from './villaScooterPresswork.js';
import { coachSheet } from './villaCoachwork.js';

const tau = 2 * Math.PI;
const alongX: P3 = [0,0,Math.PI/2];

function drilledDisc(radius:number) {
  const disc=new THREE.Shape();
  disc.absarc(0,0,radius,0,tau,false);
  const cut=(y:number,z:number,r:number)=>{
    const hole=new THREE.Path();
    hole.absarc(y,z,r,0,tau,true);
    disc.holes.push(hole);
  };
  cut(0,0,radius*.67);
  for(let i=0;i<24;i++){
    const a=i*tau/24,r=radius*(i%2?.885:.785);
    cut(Math.cos(a)*r,Math.sin(a)*r,radius*.033);
  }
  // Large smooth outside edge. Six-sided holes are 10 mm at full scale.
  const outline=disc.getPoints(24), holes=disc.holes.map((p,i)=>p.getPoints(i===0?18:3));
  const faces=THREE.ShapeUtils.triangulateShape(outline,holes);
  const points=[...outline,...holes.flat()];
  const p:number[]=[];
  for(const f of faces)for(const i of f)p.push(0,points[i].x,points[i].y);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();
  return g;
}

/** A 17-inch cast wheel with a separate brake carrier. The pads, hoses and
 * inverted fork stay put as the rim and both brake tracks roll through them. */
export function motorcycleWheel(parent:THREE.Group, m:MotorcycleFinish, front:boolean){
  const r=front?bike.wheelRadius:bike.rearRadius, w=front?.120:.190;
  const rotor=new VillaModelBuilder(parent,front?'scooterFrontWheel':'scooterRearWheel');
  const stock=motorTyreStock(r,r,w,'scooter',0x191b21);
  const tyre=stock.mount(rotor.root,[0,0,0]);
  const half=front?.048:.076;
  rotor.geometry(turnedSection([[-half,.194],[-half,.218],[-half+.006,.221],[half-.006,.221],[half,.218],[half,.194],[half-.009,.191],[-half+.009,.191]],40),m.carbon);
  rotor.cylinder(0,0,0,.047,.047,.099,m.frame,alongX,20);
  for(let i=0;i<5;i++){
    const a=i*tau/5;
    for(const side of [-1,1]) {
      const beam=(radius:number,w:number,offset:number):P3[]=>ovalLoop(w,.013,6,.58).map(([t,x]):P3=>{
        const phi=a+offset*side;
        return [x+side*.008,Math.cos(phi)*radius-Math.sin(phi)*t,Math.sin(phi)*radius+Math.cos(phi)*t];
      });
      rotor.geometry(sectionLoft([beam(.036,.021,0),beam(.094,.014,.07),beam(.19,.009,.235),beam(.203,.013,.24)]),m.carbon);
    }
  }
  for(const side of front?[-1,1]:[-1]){
    const x=side*(front?.068:.098),r=front?.16:.11;
    const disc=drilledDisc(r);
    rotor.geometry(disc,m.nickel,[x,0,0],side<0?[0,Math.PI,0]:[0,0,0]);
    rotor.geometry(turnedSection([[x-.003,r*.645],[x-.003,r*.71],[x+.003,r*.71],[x+.003,r*.645]],30),m.frame);
    for(let i=0;i<8;i++){
      const point=(radius:number,off=0):P3=>[x,Math.cos(i*tau/8+off)*radius,Math.sin(i*tau/8+off)*radius];
      rotor.beam(point(.037),point(.68*r,.14),.008,m.frame,6);
      const [,y,z]=point(.71*r,.14);
      rotor.cylinder(x,y,z,.006,.006,.009,m.nickel,alongX,8);
    }
  }
  if(!front){
    rotor.geometry(turnedSection([[.078,.049],[.082,.096],[.094,.096],[.094,.075],[.09,.049]],30),m.frame);
    for(let i=0;i<8;i++)rotor.cylinder(.096,.072*Math.sin(i*tau/8),.072*Math.cos(i*tau/8),.005,.005,.006,m.nickel,alongX,6);
  }
  rotor.finish();
  return {tyre,rotate(travel:number){
    const spin=(travel/r)%tau;
    rotor.root.rotation.x=spin;
    tyre.mesh.rotation.x=-spin;
    stock.rubber.map!.offset.y=-spin*stock.repeats/tau;
  }};
}

export function motorcycleFork(fork:THREE.Group,m:MotorcycleFinish) {
  const b=new VillaModelBuilder(fork,'scooterHandlebars');
  // The fork's local origin is the front axle. Fork top is .25 m aft.
  b.cylinder(0,0,0,.024,.024,.246,m.nickel,alongX);
  for(const side of [-1,1]){
    const x=side*.104;
    b.beam([x,0,0],[x,.096,-.041],.032,m.nickel,12);
    b.beam([x,.057,-.024],[x,.365,-.157],.0215,m.nickel,16);
    b.beam([x,.277,-.119],[x,.641,-.275],.027,m.anodised,16);
    b.beam([x,.264,-.113],[x,.285,-.122],.028,m.carbon);
    b.beam([x,.629,-.27],[x,.649,-.279],.023,m.nickel);
    b.beam([x,.65,-.279],[x,.655,-.282],.013,m.mirror,8);
    b.cylinder(x+side*.016,0,0,.015,.016,.014,m.frame,alongX,10);
    // Fixed radially mounted calipers, opposing pistons and hydraulic lines.
    b.beam([x,.054,-.034],[side*.088,.051,-.133],.019,m.nickel);
    b.beam([side*.086,.017,-.139],[side*.086,.093,-.114],.027,m.frame);
    for(const [y,z] of [[.036,-.136],[.075,-.122]])b.cylinder(side*.108,y,z,.016,.015,.011,m.nickel,alongX,10);
    b.geometry(bentRail([[side*.087,.083,-.124],[x,.161,-.156],[x,.305,-.207],[side*.074,.472,-.217],[side*.16,.61,-.281]],.004,5),m.inset);
    sideBlade(b,side,[[.057,.108,.097],[.035,.284,.092],[-.063,.304,.092],[-.062,.138,.091],[-.018,.076,.091]],.014,m.pearl);
    b.cylinder(side*.101,.211,-.003,.019,.019,.008,m.anodised,alongX,12);
    // Clip-ons angle toward the rider. The right lever follows the brake input.
    b.beam([x,.591,-.254],[side*.284,.576,-.311],.018,m.frame);
    b.beam([side*.213,.58,-.294],[side*.342,.56,-.35],.018,m.inset,12);
    for(const t of [0,.08,.82,.92,1]) {
      const px=side*(.213+t*.125),py=.58-t*.02,pz=-.294-t*.053;
      b.beam([px,py,pz],[px+side*.005,py,pz-.002],.021,t===1?m.nickel:m.frame);
    }
    b.box(side*.195,.584,-.288,.049,.057,.053,m.carbon,.006);
    b.box(side*.196,.61,-.30,.024,.012,.019,side<0?m.red:m.frame,.003);
    b.box(side*.19,.584,-.316,.022,.015,.006,m.nickel,.002);
  }
  b.beam([-.109,.563,-.241],[.109,.563,-.241],.022,m.carbon);
  b.beam([-.118,.617,-.268],[.118,.617,-.268],.022,m.nickel,8);
  b.cylinder(0,.636,-.266,.024,.026,.019,m.frame,[0,0,0],8);
  b.cylinder(-.155,.646,-.2,.026,.025,.058,m.bronze);
  b.cylinder(-.155,.68,-.2,.028,.028,.012,m.inset);
  // Crown the mudguard above the tyre and taper its trailing edge.
  const cover=(u:number,v:number):P3=>{
    const a=-1.02+1.84*v,t=2*u-1;
    const r=.339+.014*(1-t*t);
    return [.086*t*(1-.23*Math.cos(a*3.2)**4),r*Math.cos(a),r*Math.sin(a)];
  };
  const guard=coachSheet(10,16,cover,[0,1,0]);
  b.geometry(guard,m.pearl);
  b.geometry(coachSheet(10,16,(u,v)=>{const [x,y,z]=cover(u,v);return [x,y-.004,z];},[0,-1,0]),m.frame);
  b.finish();
  const brakes=new VillaModelBuilder(fork,'820RR/brake-lever');
  for(const side of [-1,1]) {
    const hand=side<0?brakes:new VillaModelBuilder(fork,'820RR/clutch');
    hand.root.position.set(side*.154,.581,-.231);
    hand.geometry(bentRail([[0,0,0],[side*.051,.006,.035],[side*.117,.006,.012],[side*.179,-.009,-.015]],.006,7),m.nickel);
    hand.cylinder(0,.004,0,.009,.009,.019,m.carbon);
    hand.finish();
  }
  return brakes.root;
}

export function motorcycleFrame(b:VillaModelBuilder,m:MotorcycleFinish){
  b.cylinder(0,.49,.044,.118,.121,.376,m.bronze,alongX,24);
  b.cylinder(0,.403,-.101,.09,.103,.3,m.frame,alongX,20);
  b.box(0,.524,.157,.331,.28,.238,m.inset,.032);
  for(const side of [-1,1]){
    b.cylinder(side*.195,.489,.044,.083,.094,.02,m.bronze,alongX,22);
    b.cylinder(side*.205,.49,.044,.044,.052,.006,m.frame,alongX,20);
    const arm:P3[]=[[-.714,.283,.139],[-.751,.317,.139],[-.713,.361,.139],[-.451,.364,.143],[-.207,.443,.144],[-.133,.362,.14],[-.298,.278,.139]];
    sideBlade(b,side,arm,.034,m.nickel);
    sideBlade(b,side,[[-.66,.315,.141],[-.581,.341,.145],[-.552,.311,.145],[-.643,.300,.142]],.01,m.frame);
    b.cylinder(side*.148,.32,-.71,.022,.022,.024,m.frame,alongX,10);
    b.cylinder(side*.163,.32,-.71,.014,.014,.01,m.nickel,alongX,6);
    b.beam([side*.149,.359,-.167],[side*.156,.645,-.132],.041,m.frame);
    for(const [z,y,h] of [[-.28,.41,.104],[-.536,.55,.216]]){
      b.beam([side*.166,y,z],[side*.124,y+h,z+.138],.013,m.nickel);
      b.beam([side*.161,y,z],[side*.105,y+h,z-.03],.012,m.nickel);
      b.beam([side*.15,y,z],[side*.239,y,z],.011,m.nickel,8);
    }
    b.beam([side*.148,.505,-.323],[side*.148,.479,-.156],.018,m.frame);
    b.beam([side*.13,.545,-.421],[side*.112,.327,-.439],.024,m.frame);
  }
  b.cylinder(0,.32,-.71,.012,.012,.33,m.nickel,alongX,10);
  b.beam([.091,.41,-.707],[.091,.449,-.192],.009,m.carbon,6);
  b.beam([.091,.232,-.707],[.091,.354,-.192],.009,m.carbon,6);
  b.beam([0,.511,-.19],[0,.555,-.458],.052,m.bronze);
  for(let i=0;i<8;i++)b.cylinder(0,.517+.004*i,-.211-.02*i,.06,.06,.01,m.anodised,[Math.PI/2+.185,0,0],12);
  // Three headers collect under the engine on the exhaust side.
  for(const x of [-.073,0,.073])b.geometry(bentRail([[x,.548,.238],[x,.414,.299],[x,.26,.27],[x,.214,.112],[x,.202,-.178],[-.145,.22,-.255]],.021,7),m.bronze);
  b.geometry(bentRail([[-.114,.211,-.221],[-.171,.239,-.29],[-.181,.344,-.423],[-.187,.379,-.49]],.043,12),m.bronze);
  b.beam([-.183,.362,-.447],[-.209,.551,-.778],.068,m.nickel,20);
  b.beam([-.21,.541,-.766],[-.209,.571,-.811],.066,m.frame,18);
  b.beam([-.209,.572,-.81],[-.209,.58,-.823],.045,m.inset,16);
  b.beam([-.15,.565,-.547],[-.186,.479,-.638],.017,m.nickel,9);
  for (const t of [.13,.29,.51]) {
    const x=-.171-t*.019,y=.239+t*.131,z=-.29-t*.153;
    b.beam([x,y,z],[x,y+.005,z-.006],.047,m.nickel,14);
  }
  b.geometry(new THREE.BoxGeometry(.311,.355,.06),m.inset,[0,.48,.335],[-.104,0,0]);
  for(let i=0;i<15;i++)b.beam([-.15,.33+i*.02,.373-i*.0021],[.15,.33+i*.02,.373-i*.0021],.003,m.frame,5);
}
