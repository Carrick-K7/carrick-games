import { VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from './villaFleet.js';
import type { VillaDrivingState } from './villaDriving.js';

interface Axis { angle:number; velocity:number }
export interface VillaRide {
  pitch:Axis; roll:Axis; heave:Axis;
  throttle:number; slip:number;
}
export type VillaSuspension=Record<VillaRoadVehicle,VillaRide>;
const axis=():Axis=>({angle:0,velocity:0});
export const createRide=():VillaRide=>({pitch:axis(),roll:axis(),heave:axis(),throttle:0,slip:0});
export function createSuspension(){
  return Object.fromEntries(VILLA_ROAD_VEHICLES.map(id=>[id,createRide()])) as VillaSuspension;
}
const tune={
  car:       {pitch:.026,roll:.033,heave:.005,rate:13.4},
  pickup:    {pitch:.043,roll:.059,heave:.010,rate:9.1},
  suv:       {pitch:.029,roll:.037,heave:.007,rate:11.8},
  roadster:  {pitch:.017,roll:.019,heave:.004,rate:16.8},
  cabriolet: {pitch:.019,roll:.023,heave:.005,rate:15.2},
};
const sat=(x:number)=>Number.isFinite(x)?Math.min(1,Math.max(-1,x)):0;
// Analytic critical damping keeps the settle time independent of refresh rate.
// There is no Euler instability after a slow shader frame.
function approach(s:Axis,target:number,w:number,t:number){
  const x=s.angle-target,b=s.velocity+w*x,decay=Math.exp(-w*t);
  s.angle=target+(x+b*t)*decay;
  s.velocity=(s.velocity-w*b*t)*decay;
  if(!target&&Math.abs(s.angle)<.000005&&Math.abs(s.velocity)<.0001)s.angle=s.velocity=0;
}
type Pose=Pick<VillaDrivingState,'speed'|'yaw'>;
export function advanceRide(s:VillaRide,id:VillaRoadVehicle,before:Pose,after:VillaDrivingState,throttle:number,dt:number){
  if(!(dt>0&&Number.isFinite(dt)))return;
  const t=Math.min(.15,dt),p=tune[id];
  const acceleration=(after.speed-before.speed)/dt;
  const yaw=after.yaw-before.yaw;
  const speed=(after.speed+before.speed)*.5;
  const side=speed*Math.atan2(Math.sin(yaw),Math.cos(yaw))/dt;
  const lean=sat(side/12),dive=sat(-acceleration/14);
  const move=Math.abs(sat(speed/12));
  const distance=Number.isFinite(after.distance)?after.distance:0;
  const ripple=.65*Math.sin(distance*1.58)+.35*Math.sin(distance*3.33+.25);
  s.throttle=after.braking||after.handbrake?0:Math.abs(sat(throttle));
  s.slip=move*Math.max(after.handbrake?1:0,Math.max(0,(Math.abs(lean)-.68)*2.8));
  approach(s.pitch,dive*p.pitch,p.rate,t);
  approach(s.roll,lean*p.roll,p.rate*.89,t);
  approach(s.heave,p.heave*(move*ripple-.42*Math.abs(dive)-.21*Math.abs(lean)),p.rate*1.43,t);
}
export function settleRide(s:VillaRide,id:VillaRoadVehicle,dt:number){
  if(!(dt>0&&Number.isFinite(dt)))return;
  s.throttle=0;s.slip=0;
  approach(s.pitch,0,tune[id].rate,dt);
  approach(s.roll,0,tune[id].rate,dt);
  approach(s.heave,0,tune[id].rate,dt);
}
