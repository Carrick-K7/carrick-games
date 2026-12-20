import { VILLA_AIRFIELD, VILLA_AIRPORT_DROPOFF as head, villaPrivateApronContains } from './villaAirfieldLayout.js';
import { surveyVillaAirportAlignment } from './villaAirportAlignment.js';
export { VILLA_AIRPORT_DROPOFF } from './villaAirfieldLayout.js';
export { VILLA_AIRPORT_ROAD_WIDTH,villaApproachOffset,type VillaApproachStation } from './villaAirportAlignment.js';

export const VILLA_AIRPORT_SHOULDER=.68;
export const VILLA_AIRPORT_MAP_BOUNDS={minX:-63,maxX:360,minZ:-70,maxZ:188};
export const VILLA_FLIGHT_MAP_BOUNDS={minX:-80,maxX:2420,minZ:-420,maxZ:1000};
export const VILLA_AIRPORT_APPROACH_STATIONS=surveyVillaAirportAlignment();
export const VILLA_AIRPORT_CAP_STEPS=40;
export function villaApproachCapPoint(t:number,radius=head.radius) {
  const angle=t*Math.PI*2-Math.PI/2;
  return {x:head.x+radius*Math.cos(angle),z:head.z+radius*Math.sin(angle)};
}
export const VILLA_AIRPORT_ASPHALT_OUTLINE=[
  {x:30,z:10},...Array.from({length:32},(_,i)=>villaApproachCapPoint(i/40)),{x:97,z:16},{x:30,z:16}];
export function villaApproachStationAt(s:number) {
  return VILLA_AIRPORT_APPROACH_STATIONS[Math.min(54,Math.max(0,Math.round(s)))];
}
export function villaAirportRoadbedHeight(x:number,z:number,ground:(x:number,z:number)=>number) {
  if(z>150)return ground(x,z);
  return VILLA_AIRFIELD.pavementY*Math.max(0,Math.min(1,(x-62)/8));
}
export function villaAirportApproachEdgeDistance(x:number,z:number,_reach=20) {
  return Math.max(0,Math.min(Math.hypot(Math.max(7.9-x,x-20.1,0),Math.max(153-z,z-180,0)),Math.hypot(Math.max(30-x,x-114,0),Math.max(10-z,z-16,0)),
    Math.hypot(x-head.x,z-head.z)-12,Math.hypot(Math.max(97-x,x-115,0),Math.max(11-z,z-26,0))));
}
export function villaAirportApproachContains(x:number,z:number,r=0,walking=false){
  if(!Number.isFinite(x+z+r)||r<0)return false;
  const margin=walking?VILLA_AIRPORT_SHOULDER:0;
  const probe=(px:number,pz:number)=>villaAirportApproachEdgeDistance(px,pz)<=margin ||
    (px>=29&&px<=62&&pz>=2&&pz<=16 || px>=41&&px<=52&&pz>=16&&pz<=21) || villaPrivateApronContains(px,pz);
  if(!probe(x,z))return false;
  for(let i=0;r>0&&i<12;i++)if(!probe(x+Math.cos(i*Math.PI/6)*r,z+Math.sin(i*Math.PI/6)*r))return false;
  return true;
}
export function villaAirportGateStandingCapFits(x:number,z:number,r:number,_oldEnd:number) {
  return x>=62-r&&x<=62+r&&Math.abs(z-13)+r<=3;
}
export function villaAirportRoadbedNear(x:number,z:number){return villaAirportApproachEdgeDistance(x,z)<2.5;}
export function villaAirportFootprintFits(points:readonly {x:number;z:number}[],_oldEnd?:number){
  return points.length>0&&points.every(({x,z})=>villaAirportApproachContains(x,z));
}
