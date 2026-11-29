import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { addVillaLandsideEntrance } from './villaTerminalEntrance.js';
import { parkedAircraft, type CivilAirframe } from './villaParkedAircraft.js';
import { roundedLoop, type P3 } from './villaVehicleSections.js';

import { VILLA_AIRFIELD } from './villaAirfieldLayout.js';

// Airside remains scenery only. The public approach ends at the southern face
// of the terminal; the nine aircraft wheels stay on this level apron.
export const APRON_Y=VILLA_AIRFIELD.pavementY;
export const VILLA_AIRFIELD_STANDS:ReadonlyArray<{kind:CivilAirframe;x:number;z:number;yaw:number}>=[
  {kind:'regional',x:101.4,z:9.4,yaw:-.68}, {kind:'commuter',x:105.4,z:-20.2,yaw:-2.64},
  {kind:'club',x:92.8,z:33.6,yaw:-1.17},
];
const p2=(x:number,y:number,z:number):P3=>[x,y,z];
const clip=THREE.MathUtils.clamp;
function plinth(b:AirportStock) {
  const gravel=0x9b9d8c,cream=0xe6ddc5,benchY=VILLA_AIRFIELD.benchY,runway=VILLA_AIRFIELD.runway;
  const c=(hex:number)=>new THREE.Color(hex),mixing=c(0),grass=c(0x809274),sunGrass=c(0xa5ab8c),asphalt=c(0x666e71),track=c(0x4a5358),paver=c(0xc2beb0),shadeTone=c(0x7b7b72);
  const pads=VILLA_AIRFIELD_STANDS.map(s=>({...s,cos:Math.cos(s.yaw),sin:Math.sin(s.yaw)}));
  const rim=roundedLoop(73,172,19,6);
  const ring=(xz:number,y:number,reach:number):P3[]=>rim.map(([w,h],i)=>{
    const a=Math.atan2(h/86,w/37),v=(i+.4)*2.13;
    return [117.3+w*xz+reach*(3.2+.87*Math.sin(v))*Math.cos(a),y+reach*.18*Math.sin(a*6+.7),9.0+h*xz+reach*(4.8+1.57*Math.sin(v*.7))*Math.sin(a)];
  });
  b.loft([ring(1.04,-1.36,1.52),ring(1.04,-.96,1.12),ring(1.02,.18,.65),ring(1,benchY,0)],
    (x,y,z)=>mixing.copy(grass).lerp(sunGrass,clip(.05+(y+1.3)*.22+.14*Math.sin(x*.29+z*.13),0,1)).getHex(),[0,1,0],false,true);
  // Runway and taxiway share distinct surfaces at connected ends; the baked
  // runway values come from two tire traffic strips, not a black uniform slab.
  b.sheet(12,24,(u,v)=>p2(runway.minX+u*(runway.maxX-runway.minX),APRON_Y-.012,runway.minZ+(runway.maxZ-runway.minZ)*v),(x,_y,z)=>{
    const wear=Math.exp(-(((Math.abs(x-140.8)-2.04)/1.12)**2));return mixing.copy(asphalt).lerp(track,wear*(.45+.23*Math.cos((z+51)*.085))).getHex();},[0,1,0]);
  for(const x of [133.58,148.02])b.box(x,APRON_Y-.001,8.5,.133,.018,154.1,cream);
  for(let z=-52;z<=69;z+=12)b.box(140.8,APRON_Y+.001,z,.34,.018,6.3,cream);
  for(const end of [-1,1])for(let n=0;n<8;n++){
    const z=end<0?-66.1:83.1;b.box(140.8+(n-3.5)*1.36,APRON_Y+.001,z,.79,.018,4.81,cream);
  }
  b.sheet(27,36,(u,v)=>p2(82.1+u*43,APRON_Y,-44.2+v*93),(x,_y,z)=>{
    let shade=0;for(const st of pads){const dx=x-st.x,dz=z-st.z,ac=dx*st.cos-dz*st.sin,along=dx*st.sin+dz*st.cos,sm=st.kind==='club'?.39:st.kind==='regional'?1:.86;
      shade=Math.max(shade,.18*Math.exp(-((ac/(sm*3.2))**2+(along/(sm*11.6))**2)),.115*Math.exp(-((ac/(sm*9))**2+((along+.5)/(sm*1.63))**2)));}
    return mixing.copy(paver).lerp(shadeTone,shade+.035*(1+Math.sin(x*.34+z*.15))).getHex();},[0,1,0]);
  const slabLine=0x9e9d93;
  for(let x=86.8;x<125;x+=6)b.box(x,APRON_Y+.006,2.3,.035,.009,92.7,slabLine);
  for(let z=-40.4;z<48;z+=6)b.box(103.59,APRON_Y+.006,z,42.6,.009,.036,slabLine);
  // Two taxi connections and rounded fillets, not an unattached paint stripe.
  for(const z0 of [-29,35]){
    b.sheet(7,6,(u,v)=>{const x=124.5+u*10,z=z0+(v-.5)*(6.8+3.3*u*u+2.0*(1-u)**3);return p2(x,APRON_Y-.007,z);},0x92958b,[0,1,0]);
    b.box(129,APRON_Y+.010,z0,9.6,.013,.14,0xc4a05d);
    for(const shift of [-.59,-.17,.42])b.box(130+shift,APRON_Y+.010,z0,.16,.013,4.9,0xc7a869);
  }
  // Parking lead-in bars stop at the main gear; apron is a place to stand the
  // aircraft, not a row of icons on the grass.
  for(const s of VILLA_AIRFIELD_STANDS)b.at(s.x,APRON_Y,s.z,s.yaw,()=>{
    const z=s.kind==='club'?3.2:7.1; b.box(0,.025,z+1.4,.12,.013,z*.95,0xc2a45f);b.box(0,.026,z,2.32,.013,.14,0xc2a45f);
  });
  for(const x of [132.3,149.35])for(let z=-59;z<=79;z+=15.4)b.box(x,APRON_Y+.05,z,.14,.18,.16,0xddd9b9);
  b.sheet(1,1,(u,v)=>p2(88+u*32,APRON_Y-.021,-51+v*7),gravel,[0,1,0]);
}
function airportBuildings(b:AirportStock) {
  const roof=0x768582,cap=0xb5b5a8,wall=0xe3ddcc,frame=0xd0ccb9,steel=0x6c7f83,glass=0x536e7b,deep=0x485459;
  const hangar=(x:number,z:number,w:number,d:number,h:number)=>{
    // Clipped shallow barrel-vault sheet on the hangar, with a real sliding
    // door recess on the apron side and a daylight clerestory through the gable.
    const arch=(s:number,half:number,top:number):P3[]=>[[-1,0],[-1,.60],[-.95,.76],[-.72,.91],[-.39,.98],[0,1],[.39,.98],[.72,.91],[.95,.76],[1,.60],[1,0]]
      .map(([a,t])=>[x+a*half,APRON_Y+s+top*t,z]);
    const cross=(fore:number,p:P3[])=>p.map(([px,y]):P3=>[px,y,z+fore]);
    const outer=arch(0,w/2,h);b.loft([cross(-d/2,outer),cross(d/2,outer)],wall,[0,0,1]);
    const skin=(fore:number,delta:number):P3[]=>{
      const q=arch(delta,w/2+.27,h);return [...cross(fore,q.slice(1,-1)),...cross(fore,q.slice(1,-1).reverse()).map(([x,y,z]):P3=>[x,y-.19,z])];};
    b.loft([skin(-d/2-.3,.12),skin(d/2+.5,.12)],roof,[0,0,1]);
    const gateWidth=w*.79,doorHeight=h*.64,front=z+d/2; b.box(x,APRON_Y+doorHeight/2,front+.055,gateWidth,doorHeight,.12,deep);
    for(let u=0;u<5;u++){const k=(u-2)*gateWidth/5;b.box(x+k,APRON_Y+doorHeight*.413,front+.14,gateWidth/5-.075,doorHeight*.817,.105,0xb8c1b9);
      b.box(x+k,APRON_Y+doorHeight*.915,front+.133,gateWidth/5-.15,doorHeight*.115,.085,glass);}
    b.box(x,APRON_Y+doorHeight*1.03,front+.21,gateWidth+1.1,.28,.50,steel);
  };
  hangar(102,-54.0,20.4,12.0,6.45);hangar(122,-54.9,14.6,11.2,5.45);
  // Occupied-looking, modest civil terminal and tower at the far end of the
  // apron. Do not hide the lower fuselages with a giant building in front.
  const {x,z,width,depth}=VILLA_AIRFIELD.terminal; b.box(x,APRON_Y+1.94,z,width,3.88,depth,wall);b.box(x,APRON_Y+2.68,z-4.22,22.6,1.77,.13,glass);
  for(let i=-5;i<=5;i++)b.box(x+i*2.13,APRON_Y+2.69,z-4.34,.13,1.87,.17,frame);
  b.box(x,APRON_Y+2.62,z-6.04,20.4,.26,3.9,steel);for(const a of [-8.6,-2.8,3.0,8.6])b.rod([x+a,APRON_Y,z-7.6],[x+a,APRON_Y+2.57,z-7.6],.104,frame,8);
  b.box(x,APRON_Y+3.99,z,26.2,.31,9.3,roof);b.box(x,APRON_Y+1.94,z+.75,25.14,.18,7.2,cap);
  b.box(122.4,APRON_Y+4.63,55.1,3.54,9.26,3.68,wall);
  b.box(120.59,APRON_Y+4.71,55.16,.085,7.6,.82,glass);
  const cab=(y:number,r:number):P3[]=>Array.from({length:8},(_,i)=>{const a=Math.PI*(2*i+1)/8;return p2(122.4+r*Math.cos(a),APRON_Y+y,55.1+r*Math.sin(a));});
  b.loft([cab(8.92,2.10),cab(9.36,3.05),cab(9.62,3.06)],steel,[0,1,0]);
  b.loft([cab(9.62,2.72),cab(11.32,3.18)],glass,[0,1,0]);
  b.loft([cab(11.31,3.39),cab(11.57,3.40),cab(11.86,2.62)],cap,[0,1,0]);
  const low=cab(9.55,2.73),high=cab(11.39,3.19);for(let i=0;i<8;i++)b.rod(low[i],high[i],.060,frame,5);
  b.rod([122.4,APRON_Y+11.74,55.1],[122.4,APRON_Y+13.09,55.1],.066,steel,6,.040);
  // One orange and cream fabric windsock only, already fully extended by the
  // prevailing valley breeze; no rotating machinery or live airport activity.
  b.rod([127.75,APRON_Y,43.2],[127.75,APRON_Y+5.6,43.2],.084,cap,8,.055);
  for(let i=0;i<4;i++)b.rod([127.75+.61*i,APRON_Y+5.44-.065*i,43.2+.19*i],
    [127.75+.61*(i+1),APRON_Y+5.44-.065*(i+1),43.2+.19*(i+1)],.38-.064*i,i%2?0xf1e6ce:0xcf7545,9,.38-.064*(i+1));
}
export function addVillaValleyAirfield(parent:THREE.Object3D){
  const root=new THREE.Group();root.name='villa-valley-airfield';parent.add(root);
  const finish=new THREE.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.78,metalness:.025});finish.name='valley / civil airfield finishes';
  const field=new AirportStock(root,'airfield / apron-runway-and-terminal',finish);plinth(field);airportBuildings(field);addVillaLandsideEntrance(field);field.finish();
  const fleet=new AirportStock(root,'airfield / parked civilian aircraft',finish);
  for(const s of VILLA_AIRFIELD_STANDS)fleet.at(s.x,APRON_Y,s.z,s.yaw,()=>parkedAircraft(fleet,s.kind));fleet.finish();
  return root;
}
