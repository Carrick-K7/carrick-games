import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { addVillaLandsideEntrance } from './villaTerminalEntrance.js';
import { parkedAircraft, type CivilAirframe } from './villaParkedAircraft.js';
import { roundedLoop, type P3 } from './villaVehicleSections.js';

import {
  VILLA_AIRFIELD, VILLA_AIRFIELD_BENCH, VILLA_AIRFIELD_OFFSET_X as gridX, VILLA_CONNECTOR_HALF_WIDTH,
  VILLA_PRIVATE_TAXI_OUT, VILLA_PRIVATE_WALK_PANELS, VILLA_RUNWAY_MARKINGS, VILLA_TAXIWAYS, villaAirfieldX,
} from './villaAirfieldLayout.js';
import { VILLA_APRON_CAR_PARK, VILLA_APRON_CAR_PARK_MID, VILLA_APRON_CAR_PARK_NORTH, VILLA_APRON_NORTH_ALLEY, VILLA_APRON_NORTH_LINK, VILLA_APRON_SERVICE_ROAD, VILLA_APRON_SERVICE_ROAD_EAST, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_STANDS } from './villaPrivateApron.js';

// The nine old wheels stay on the same apron slabs. Only the private stand and
// its marked pedestrian approach are available to the visitor.
export const APRON_Y=VILLA_AIRFIELD.pavementY;
export const VILLA_AIRFIELD_STANDS:ReadonlyArray<{kind:CivilAirframe;x:number;z:number;yaw:number}>=[
  {kind:'regional',x:villaAirfieldX(101.4),z:9.4,yaw:-.68}, {kind:'commuter',x:villaAirfieldX(105.4),z:-20.2,yaw:-2.64},
  {kind:'club',x:villaAirfieldX(92.8),z:33.6,yaw:-1.17},
];
const p2=(x:number,y:number,z:number):P3=>[x,y,z];
const clip=THREE.MathUtils.clamp;
function plinth(b:AirportStock) {
  const gravel=0x9b9d8c,cream=0xe6ddc5,benchY=VILLA_AIRFIELD.benchY,runway=VILLA_AIRFIELD.runway,taxiway=VILLA_AIRFIELD.taxiway;
  const c=(hex:number)=>new THREE.Color(hex),mixing=c(0),grass=c(0x809274),sunGrass=c(0xa5ab8c),asphalt=c(0x666e71),track=c(0x4a5358),paver=c(0xc2beb0),shadeTone=c(0x7b7b72);
  const pads=VILLA_AIRFIELD_STANDS.map(s=>({...s,x:s.x-gridX,cos:Math.cos(s.yaw),sin:Math.sin(s.yaw)}));
  // The bench carries every paved rectangle, so the drawn plinth and the
  // reported ground height can never disagree about where the field begins.
  const bench=VILLA_AIRFIELD_BENCH,width=bench.maxX-bench.minX,length=bench.maxZ-bench.minZ;
  const mid=(bench.maxZ+bench.minZ)/2,centreX=(bench.minX+bench.maxX)/2-gridX;
  const rim=roundedLoop(width,length+22,14,6);
  const ring=(xz:number,y:number,reach:number):P3[]=>rim.map(([w,h],i)=>{
    const a=Math.atan2(h/(length/2+11),w/(width/2)),v=(i+.4)*2.13;
    return [centreX+w*xz+reach*(3.2+.87*Math.sin(v))*Math.cos(a),y+reach*.18*Math.sin(a*6+.7),mid+h*xz+reach*(4.8+1.57*Math.sin(v*.7))*Math.sin(a)];
  });
  b.loft([ring(1.04,-1.36,1.52),ring(1.04,-.96,1.12),ring(1.02,.18,.65),ring(1,benchY,0)],
    (x,y,z)=>mixing.copy(grass).lerp(sunGrass,clip(.05+(y+1.3)*.22+.14*Math.sin(x*.29+z*.13),0,1)).getHex(),[0,1,0],false,true);
  const rw=runway,rwLen=rw.maxZ-rw.minZ,rwMid=(rw.maxZ+rw.minZ)/2,rwCentreX=(rw.minX+rw.maxX)/2-gridX;
  /** No painted quad may be longer than the runway's own 15 m cells. One quad spanning the
   * whole 900 m field crosses the camera plane, and the software rasteriser then loses it
   * against the pavement eighteen millimetres beneath it: the taxiway centre line and both
   * runway edge lines simply vanish in front of the visitor. Measured on that rasteriser a
   * flat quad is lost from 480 m, and a 3.5 cm one from 240 m; the bench rim's own 230 m
   * sides and the 92.7 m apron joints are both inside the limit. */
  const STRIPE_SEGMENT=15;
  const stripe=(x:number,z:number,w:number,d:number,y:number,col:number)=>
    b.sheet(Math.max(1,Math.ceil(w/STRIPE_SEGMENT)),Math.max(1,Math.ceil(d/STRIPE_SEGMENT)),(u,v)=>p2(x+(u-.5)*w,y,z+(v-.5)*d),col,[0,1,0]);
  // Runway and taxiway share distinct surfaces at connected ends; the baked
  // runway values come from two tire traffic strips, not a black uniform slab.
  b.sheet(10,60,(u,v)=>p2(rw.minX-gridX+u*(rw.maxX-rw.minX),APRON_Y-.012,rw.minZ+rwLen*v),(x,_y,z)=>{
    const wear=Math.exp(-(((Math.abs(x-rwCentreX)-5.2)/1.6)**2));return mixing.copy(asphalt).lerp(track,wear*(.45+.23*Math.cos((z+51)*.085))).getHex();},[0,1,0]);
  const mark=VILLA_RUNWAY_MARKINGS;
  for(const x of [rw.minX-gridX+mark.edgeInset,rw.maxX-gridX-mark.edgeInset])stripe(x,rwMid,mark.edgeWidth,rwLen-3.4,APRON_Y+.008,cream);
  for(let z=8+mark.dashPitch*Math.ceil((rw.minZ+15-8)/mark.dashPitch);z<=rw.maxZ-15;z+=mark.dashPitch)stripe(rwCentreX,z,mark.dashWidth,mark.dashLength,APRON_Y+.010,cream);
  for(const z of [rw.minZ+3.9,rw.maxZ-3.9])for(let n=0;n<8;n++)stripe(rwCentreX+(n-3.5)*1.36,z,.79,4.81,APRON_Y+.010,cream);
  // The parallel taxiway runs the whole length of the runway, fifty metres
  // from its centre line, and five connectors join the two.
  const tw=taxiway,twCentreX=(tw.minX+tw.maxX)/2-gridX;
  b.sheet(4,40,(u,v)=>p2(tw.minX-gridX+u*(tw.maxX-tw.minX),APRON_Y-.010,tw.minZ+(tw.maxZ-tw.minZ)*v),(x,_y,z)=>{
    const wear=Math.exp(-(((Math.abs(x-twCentreX))/1.2)**2));return mixing.copy(asphalt).lerp(track,wear*.5).getHex();},[0,1,0]);
  stripe(twCentreX,(tw.minZ+tw.maxZ)/2,.18,tw.maxZ-tw.minZ-4,APRON_Y+.008,cream);
  for(const z0 of VILLA_TAXIWAYS){
    b.sheet(6,3,(u,v)=>p2(tw.maxX-gridX+u*(rw.minX-tw.maxX),APRON_Y-.009,z0+(2*v-1)*VILLA_CONNECTOR_HALF_WIDTH),(x,_y,z)=>{
      const wear=Math.exp(-(((Math.abs(z-z0))/1.2)**2));return mixing.copy(asphalt).lerp(track,wear*.5).getHex();},[0,1,0]);
    // The connector's centre line runs east-west along it, inside its own fifteen-metre width.
    stripe((tw.maxX+rw.minX)/2-gridX,z0,rw.minX-tw.maxX-2,.18,APRON_Y+.008,cream);
    for(const x of [tw.maxX-gridX-.7,rw.minX-gridX+.7])b.box(x,APRON_Y+.05,z0,.14,.18,.16,0xddd9b9);
  }
  b.sheet(27,36,(u,v)=>p2(82.1+u*43,APRON_Y,-44.2+v*93),(x,_y,z)=>{
    let shade=0;for(const st of pads){const dx=x-st.x,dz=z-st.z,ac=dx*st.cos-dz*st.sin,along=dx*st.sin+dz*st.cos,sm=st.kind==='club'?.39:st.kind==='regional'?1:.86;
      shade=Math.max(shade,.18*Math.exp(-((ac/(sm*3.2))**2+(along/(sm*11.6))**2)),.115*Math.exp(-((ac/(sm*9))**2+((along+.5)/(sm*1.63))**2)));}
    return mixing.copy(paver).lerp(shadeTone,shade+.035*(1+Math.sin(x*.34+z*.15))).getHex();},[0,1,0]);
  const slabLine=0x9e9d93;
  for(let x=86.8;x<125;x+=6)b.box(x,APRON_Y+.006,2.3,.035,.009,92.7,slabLine);
  for(let z=-40.4;z<48;z+=6)b.box(103.59,APRON_Y+.006,z,42.6,.009,.036,slabLine);
  // The private apron: a generous rectangle east of the public apron. Every
  // reserved stand sits on it, with its own painted envelope and lead-in.
  const pa=VILLA_AIRFIELD.privateApron;
  b.sheet(16,40,(u,v)=>p2(pa.minX-gridX+u*(pa.maxX-pa.minX),APRON_Y,pa.minZ+v*(pa.maxZ-pa.minZ)),(x,_y,z)=>{
    let shade=0;for(const st of VILLA_PRIVATE_STANDS){const dx=x-(st.x-gridX),dz=z-st.z,ac=dx*Math.cos(st.heading)-dz*Math.sin(st.heading),
      along=dx*Math.sin(st.heading)+dz*Math.cos(st.heading),len=(st.maxX-st.minX)/2,span=(st.maxZ-st.minZ)/2;
      shade=Math.max(shade,.16*Math.exp(-((ac/(len*.72))**2+(along/(span*.72))**2)));}
    return mixing.copy(paver).lerp(shadeTone,shade+.03*(1+Math.sin(x*.21+z*.11))).getHex();},[0,1,0]);
  for(const st of VILLA_PRIVATE_STANDS){
    const midX=(st.minX+st.maxX)/2-gridX,midZ=(st.minZ+st.maxZ)/2;
    stripe(st.minX-gridX,midZ,.18,st.maxZ-st.minZ,APRON_Y+.012,0xe7d6a0);
    stripe(st.maxX-gridX,midZ,.18,st.maxZ-st.minZ,APRON_Y+.012,0xe7d6a0);
    stripe(midX,st.minZ,st.maxX-st.minX,.18,APRON_Y+.012,0xe7d6a0);
    stripe(midX,st.maxZ,st.maxX-st.minX,.18,APRON_Y+.012,0xe7d6a0);
    // A flush parking centre line along the aircraft's own length, so the
    // aeroplane is parked on a line and not on a painted icon.
    const plane=st.kind==='mark'?null:VILLA_PRIVATE_AIRCRAFT[st.kind];
    const length=plane?plane.tailZ-plane.noseZ:14;
    stripe(st.x-gridX,st.z,length+2,.18,APRON_Y+.014,0xc4a05d);
  }
  // The DECLARED lead-in lanes: one flush line per player stand, running from
  // the parked tail east along its own lane to the apron's east edge, with a
  // hold-short bar there. The rest of the published route lives on the shared
  // taxiway and runway, which carry their own markings and are not striped here.
  const apronEdge=VILLA_AIRFIELD.privateApron.maxX;
  for(const path of Object.values(VILLA_PRIVATE_TAXI_OUT))for(let i=1;i<path.length;i++){
    const a=path[i-1]!,b=path[i]!;
    if(Math.min(a.x,b.x)>apronEdge)continue;
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    stripe((a.x+b.x)/2-gridX,(a.z+b.z)/2,len,.18,APRON_Y+.012,0xc4a05d);
  }
  for(const path of Object.values(VILLA_PRIVATE_TAXI_OUT)){
    stripe(apronEdge-gridX,path[0]!.z,.3,6,APRON_Y+.016,0xe2b66c);
  }
  // The apron service road and the car park: real pavement, eight marked bays.
  const road=VILLA_APRON_SERVICE_ROAD,roadEast=VILLA_APRON_SERVICE_ROAD_EAST,park=VILLA_APRON_CAR_PARK;
  b.sheet(2,16,(u,v)=>p2(road.minX-gridX+u*(road.maxX-road.minX),APRON_Y+.004,road.minZ+v*(road.maxZ-road.minZ)),0x8f9289,[0,1,0]);
  b.sheet(3,2,(u,v)=>p2(roadEast.minX-gridX+u*(roadEast.maxX-roadEast.minX),APRON_Y+.004,roadEast.minZ+v*(roadEast.maxZ-roadEast.minZ)),0x8f9289,[0,1,0]);
  b.sheet(2,1,(u,v)=>p2(park.minX-gridX+u*(park.maxX-park.minX),APRON_Y+.004,park.minZ+v*(park.bays[0].minZ-park.minZ)),0x8f9289,[0,1,0]);
  for(const bay of park.bays){
    b.sheet(1,1,(u,v)=>p2(bay.minX-gridX+u*(bay.maxX-bay.minX),APRON_Y+.004,bay.minZ+v*(bay.maxZ-bay.minZ)),0x9b9d92,[0,1,0]);
    stripe(bay.minX-gridX,(bay.minZ+bay.maxZ)/2,.12,bay.maxZ-bay.minZ,APRON_Y+.010,0xd8d5c6);
  }
  stripe(park.maxX-gridX,(park.minZ+park.maxZ)/2,.12,park.maxZ-park.minZ,APRON_Y+.010,0xd8d5c6);
  // The north apron pocket, the link that joins it to the service road, the
  // alley that runs between the terminal and the promenade, and the middle
  // bays beside the executive jet's branch. They are drawn on the same
  // surveyed sheet as the road, so the ground height the game reports is the
  // height the wheel stands on.
  const northLink=VILLA_APRON_NORTH_LINK,northAlley=VILLA_APRON_NORTH_ALLEY,northPark=VILLA_APRON_CAR_PARK_NORTH,midPark=VILLA_APRON_CAR_PARK_MID;
  b.sheet(2,2,(u,v)=>p2(northLink.minX-gridX+u*(northLink.maxX-northLink.minX),APRON_Y+.004,northLink.minZ+v*(northLink.maxZ-northLink.minZ)),0x8f9289,[0,1,0]);
  b.sheet(2,4,(u,v)=>p2(northAlley.minX-gridX+u*(northAlley.maxX-northAlley.minX),APRON_Y+.004,northAlley.minZ+v*(northAlley.maxZ-northAlley.minZ)),0x8f9289,[0,1,0]);
  b.sheet(2,2,(u,v)=>p2(northPark.minX-gridX+u*(northPark.maxX-northPark.minX),APRON_Y+.004,northPark.minZ+v*(northPark.maxZ-northPark.minZ)),0x8f9289,[0,1,0]);
  b.sheet(2,2,(u,v)=>p2(midPark.minX-gridX+u*(midPark.maxX-midPark.minX),APRON_Y+.004,midPark.minZ+v*(midPark.maxZ-midPark.minZ)),0x8f9289,[0,1,0]);
  for(const p of [northPark,midPark])for(const bay of p.bays){
    b.sheet(1,1,(u,v)=>p2(bay.minX-gridX+u*(bay.maxX-bay.minX),APRON_Y+.004,bay.minZ+v*(bay.maxZ-bay.minZ)),0x9b9d92,[0,1,0]);
    stripe(bay.minX-gridX,(bay.minZ+bay.maxZ)/2,.12,bay.maxZ-bay.minZ,APRON_Y+.010,0xd8d5c6);
  }
  // Parking lead-in bars stop at the main gear; apron is a place to stand the
  // aircraft, not a row of icons on the grass.
  for(const s of VILLA_AIRFIELD_STANDS)b.at(s.x-gridX,APRON_Y,s.z,s.yaw,()=>{
    const z=s.kind==='club'?3.2:7.1; b.box(0,.025,z+1.4,.12,.013,z*.95,0xc2a45f);b.box(0,.026,z,2.32,.013,.14,0xc2a45f);
  });
  for(const x of [rw.minX-gridX-.9,rw.maxX-gridX+.95])for(let z=rw.minZ+9;z<=rw.maxZ-8;z+=45)b.box(x,APRON_Y+.05,z,.16,.18,.16,0xddd9b9);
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
  const {z,width,depth}=VILLA_AIRFIELD.terminal,x=VILLA_AIRFIELD.terminal.x-gridX; b.box(x,APRON_Y+1.94,z,width,3.88,depth,wall);b.box(x,APRON_Y+2.68,z-4.22,22.6,1.77,.13,glass);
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
function privateWalk(b:AirportStock){
  const base=VILLA_AIRFIELD.pavementY,y=(z:number)=>base+.017+.014*clip((z-47)/4,0,1);
  for(const r of VILLA_PRIVATE_WALK_PANELS){
    const dx=r.maxX-r.minX,dz=r.maxZ-r.minZ,alongX=dx>dz;
    // A warm strip with two contrasting edge courses reads separately from
    // cool taxiway and grey asphalt. The last leg is flush with the stand.
    const q=(s:number,t:number)=>{const x=r.minX+dx*(alongX?s:t),z=r.minZ+dz*(alongX?t:s);return p2(x,y(z),z);};
    const courses=[0,.10,.90,1];
    for(let i=1;i<courses.length;i++)b.sheet(2,1,(u,v)=>q(u,courses[i-1]!+(courses[i]!-courses[i-1]!)*v),i===2?0xcda67a:0xefe0bf,[0,1,0]);
    const n=Math.floor(Math.max(dx,dz)/2.4);
    for(let i=1;i<n;i++)b.sheet(1,1,(u,v)=>{const [x,h,z]=q((i+.010*u)/n,.11+.78*v);return p2(x,h+.002,z);},0xac8d71,[0,1,0]);
  }
  // Low enamel wayfinder outside the swept footway; its two faces carry a
  // small civil wing-and-tail pictogram and a directional chevron.
  const x=VILLA_PRIVATE_WALK_PANELS[0]!.minX+1.6,z=VILLA_PRIVATE_WALK_PANELS[0]!.minZ-1.5;
  for(const u of [-.47,.47])b.box(x+u,base+.85,z,.06,1.7,.07,0x78887f);
  b.box(x,base+1.47,z,1.54,.62,.075,0x345c59);
  for(const side of [-1,1]){
    const f=z+side*.039;b.box(x-.17,base+1.47,f,.046,.40,.009,0xf4e5bc);
    b.box(x-.17,base+1.49,f,.40,.037,.009,0xf4e5bc);b.box(x-.17,base+1.34,f,.15,.030,.009,0xf4e5bc);
    for(const s of [-1,1])b.box(x+.37,base+1.47+s*.067,f,.205,.048,.009,0xf4e5bc,[0,0,-s*.57]);
  }
}
/** Every fixed obstruction on the apron, in world metres: the terminal,
 * the tower, both hangars, the windsock and the three displayed aircraft.
 * The taxi-out clearance test sweeps the declared channels against this list,
 * so the drawing and the proof read the same numbers. */
export const VILLA_AIRFIELD_OBSTACLES: readonly { id: string; minX: number; maxX: number; minZ: number; maxZ: number }[] = [
  { id: 'terminal', minX: 997.5, maxX: 1022.5, minZ: 54.8, maxZ: 63.2 },
  { id: 'tower', minX: 1020.63, maxX: 1024.17, minZ: 53.26, maxZ: 56.94 },
  { id: 'hangar-north', minX: 991.8, maxX: 1012.2, minZ: -60, maxZ: -48 },
  { id: 'hangar-south', minX: 1014.7, maxX: 1029.3, minZ: -60.5, maxZ: -49.3 },
  { id: 'windsock', minX: 1026.8, maxX: 1030.2, minZ: 42.3, maxZ: 44.1 },
  ...VILLA_AIRFIELD_STANDS.map(s => ({ id: 'display-' + s.kind, minX: s.x - 9, maxX: s.x + 9, minZ: s.z - 9, maxZ: s.z + 9 })),
];

export function addVillaValleyAirfield(parent:THREE.Object3D){
  const root=new THREE.Group();root.name='villa-valley-airfield';parent.add(root);
  const finish=new THREE.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.78,metalness:.025});finish.name='valley / civil airfield finishes';
  const field=new AirportStock(root,'airfield / apron-runway-and-terminal',finish);
  field.at(gridX,0,0,0,()=>{plinth(field);airportBuildings(field);});addVillaLandsideEntrance(field);privateWalk(field);field.finish();
  const fleet=new AirportStock(root,'airfield / parked civilian aircraft',finish);
  for(const s of VILLA_AIRFIELD_STANDS)fleet.at(s.x,APRON_Y,s.z,s.yaw,()=>parkedAircraft(fleet,s.kind));fleet.finish();
  return root;
}
