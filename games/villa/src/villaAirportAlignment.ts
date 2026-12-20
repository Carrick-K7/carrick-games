/** Internal garage spur and nine-metre drop-off loop. */
import { flightArc } from './villaFlightPath.js';
type Point={x:number;z:number};
export interface VillaApproachStation extends Point {s:number;nx:number;nz:number;half:number}
export const VILLA_AIRPORT_ROAD_WIDTH=6;
export const villaApproachOffset=(p:VillaApproachStation,offset:number):Point=>({x:p.x+p.nx*offset,z:p.z+p.nz*offset});
export function surveyVillaAirportAlignment():VillaApproachStation[]{
  return Array.from({length:55},(_,i)=>({x:i+60,z:13,s:i,nx:0,nz:-1,half:3}));
}
export const DRIVE_LOOP=[
  ...flightArc(114,22,9,-Math.PI/2,Math.PI,54),
  ...flightArc(96,22,9,0,-Math.PI/2,18).slice(1)
];
export function bayLink(x:number) {
  // Keep the outer convertible straight between the fence and verge lights
  // until its rear axle has cleared the narrower end of the private drive.
  const radius=x>55?4.9:9, z=13-radius;
  return [{x,z},...flightArc(x+radius,z,radius,Math.PI,Math.PI/2,24).slice(1),{x:Math.max(60,x+radius+1),z:13}];
}
