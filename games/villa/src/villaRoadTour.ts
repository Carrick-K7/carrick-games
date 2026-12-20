import { villaVehicleParked } from './villaAutopilot.js';
import { villaDrivingSteerLimit, type VillaDrivingInput, type VillaDrivingState } from './villaDriving.js';
import { VILLA_ROAD_SPECS, type VillaRoadVehicle } from './villaFleet.js';
import { applyVillaTourClearance, createVillaTourClearance, villaTourSteeringLookahead } from './villaTourClearance.js';
import { angleDelta, clamp, distance } from './villaRoadTourPath.js';
import { planRoadTrip, roadMapPath, type RoadPlan, type RoadRefusal, type VillaRoadDestination } from './villaRoadTourRoutes.js';
import type { VillaCollider } from './villaWorld.js';

export type { VillaRoadDestination };
export type VillaRoadTourPhase='idle'|'departing'|'cruising'|'approaching'|'waiting'|'arrived'|'cancelled'|'failed';
export interface VillaRoadTour {
  active:boolean; vehicle:VillaRoadVehicle|null; destination:VillaRoadDestination|null; phase:VillaRoadTourPhase;
  remaining:number; elapsed:number; waitingFor:''|'gate'|'obstacle'; failed:''|'blocked'|'lost';
  input:VillaDrivingInput; mapPath:readonly {x:number;z:number}[];
}
export type VillaRoadTourRefusal=RoadRefusal|'active'|'blocked';
interface Driver {
  plan:RoadPlan; leg:number; s:number; total:number; tail:number[];
  lastProgress:number; noProgress:number; drivingTime:number; clearance:ReturnType<typeof createVillaTourClearance>;
}
const drivers=new WeakMap<VillaRoadTour,Driver>();
const neutral=():VillaDrivingInput=>({throttle:0,steer:0,brake:false,handbrake:false});
const stop=():VillaDrivingInput=>({throttle:0,steer:0,brake:true,handbrake:true});

export function createVillaRoadTour():VillaRoadTour {
  return {active:false,vehicle:null,destination:null,phase:'idle',remaining:0,elapsed:0,failed:'',waitingFor:'',input:neutral(),mapPath:[]};
}
/** Empty string means engaged. Planning and refusals do not touch the drivetrain
 * or the old run. Only the occupied vehicle should be handed to advance(). */
export function startVillaRoadTour(run:VillaRoadTour,vehicle:VillaRoadVehicle,state:Readonly<VillaDrivingState>,
  destination:VillaRoadDestination,obstacles:readonly VillaCollider[]):''|VillaRoadTourRefusal {
  if(run.active)return 'active';
  const spec=VILLA_ROAD_SPECS[vehicle],plan=planRoadTrip(spec,state,destination);
  if(typeof plan==='string')return plan;
  if(spec.blocked(state,obstacles))return 'blocked';
  const tail=new Array<number>(plan.legs.length+1).fill(0);
  for(let i=plan.legs.length-1;i>=0;i--)tail[i]=plan.legs[i]!.path.length+tail[i+1]!;
  drivers.set(run,{plan,leg:0,s:0,total:tail[0]!,tail,lastProgress:0,noProgress:0,drivingTime:0,clearance:createVillaTourClearance()});
  Object.assign(run,{active:true,vehicle,destination,remaining:tail[0]!,elapsed:0,phase:plan.fromBay?'departing':'cruising',
    waitingFor:'',failed:'',input:neutral(),mapPath:roadMapPath(plan.legs)});
  return '';
}
/** No automatic braking/steering on takeover: the very next manual frame owns
 * the REAL moving car. There is no final-position or velocity assignment. */
export function cancelVillaRoadTour(run:VillaRoadTour):void {
  if(!run.active)return;
  drivers.delete(run);Object.assign(run,{active:false,phase:'cancelled',waitingFor:'',input:neutral(),mapPath:[]});
}
function tick(run:VillaRoadTour,job:Driver,state:VillaDrivingState,dt:number,obstacles:readonly VillaCollider[]) {
  const vehicle=run.vehicle!,spec=VILLA_ROAD_SPECS[vehicle],leg=job.plan.legs[job.leg]!,road=leg.path,dir=leg.direction;
  const l=spec.limits, v=Math.abs(state.speed),end=road.points[road.points.length-1]!;
  // Search only a few forward metres on THIS occurrence of the current lane.
  // A lap coming back to its start, and the nearby opposing lane at the head,
  // can never complete the trip early or reset its progress.
  const projection=road.project(state,job.s,job.s+Math.max(1.8,dt*v+1));job.s=projection.s;
  const left=road.length-job.s,last=job.leg===job.plan.legs.length-1;
  const look=villaTourSteeringLookahead(v),aim=road.at(job.s+look),beyond=Math.max(0,job.s+look-road.length);
  // Continue the final tangent for steering only; the stopping target itself
  // remains the very last surveyed point. This avoids orbiting an endpoint.
  const dx=aim.x+beyond*Math.sin(aim.yaw)-state.x,dz=aim.z+beyond*Math.cos(aim.yaw)-state.z;
  const side=dx*Math.cos(state.yaw)-dz*Math.sin(state.yaw),d2=Math.max(.16,dx*dx+dz*dz);
  const shunt=leg.shunt,steer=shunt?.steer??clamp(-Math.atan(2*l.wheelbase*side/d2)/villaDrivingSteerLimit(v,l),-1,1);
  const i=road.index(job.s),u=(job.s-road.chain[i]!)/(road.chain[i+1]!-road.chain[i]!);
  const envelope=leg.limits[i]!+(leg.limits[i+1]!-leg.limits[i]!)*u;
  // Very short driveway shunts turn the real road wheels while stationary at
  // each cusp; their stopping landmark is a bearing, not a snapped endpoint.
  const angularLeft=shunt?angleDelta(shunt.endYaw,state.yaw)*shunt.radius:Infinity;
  const desired=shunt?clamp(angularLeft, .18, 1):Math.min(envelope,Math.max(.22,left*.95),dir===-1?l.maxReverse:l.maxSpeed);
  const targetReached=shunt?angularLeft<.018:left<.10 && distance(state,end)<.36;
  const error=desired-state.speed*dir;
  let input:VillaDrivingInput={throttle:error>0?dir*Math.min(.84,.08+error*.75):0,steer,
    brake:state.speed*dir<-.03 || error<-.22 || (!!shunt && v<.02 && Math.abs(state.steering-steer*l.maxSteer)>.007),handbrake:false};
  if(targetReached)input={...stop(),steer};
  // Abort only after actually braking to rest. A loss of guidance must never
  // silently propel an unpiloted car, nor declare an off-course car parked.
  if(projection.gap>3.8 || job.noProgress>9 || job.drivingTime>65+job.total/.95 ||
    (left<.11 && !targetReached && v<.02 && job.noProgress>2))run.failed='lost';
  if(run.failed)input=stop();
  const sense=applyVillaTourClearance(job.clearance,vehicle,state,input,dir,dt,obstacles,m=>road.at(job.s+m,dir));
  const before=state.collisions;run.input=sense.input;
  spec.advance(state,{...run.input,automatic:true},dt,obstacles); // sole pose, distance, contact and speed authority
  run.elapsed+=dt;run.remaining=Math.max(0,left+job.tail[job.leg+1]!);
  if(state.collisions>before)run.failed='blocked';
  if(run.failed){if(state.speed===0){run.phase='failed';run.active=false;run.waitingFor='';drivers.delete(run);}return;}
  if(targetReached && state.speed===0) {
    if(!last){job.leg++;job.s=0;job.lastProgress=0;job.noProgress=0;job.clearance=createVillaTourClearance();return;}
    if(run.destination==='garage'&&!villaVehicleParked(vehicle,state)) {run.failed='lost';return;}
    if(!spec.safeExit(state,obstacles)) {run.phase='waiting';run.waitingFor='obstacle';return;}
    run.phase='arrived';run.active=false;run.remaining=0;run.waitingFor='';drivers.delete(run);return;
  }
  run.waitingFor=sense.reason;
  if(sense.waiting)run.phase='waiting';
  else {
    job.drivingTime+=dt;
    if(job.s>job.lastProgress+.025){job.lastProgress=job.s;job.noProgress=0;}else job.noProgress+=dt;
    run.phase=job.plan.fromBay && job.total-run.remaining<15?'departing':run.remaining<24?'approaching':'cruising';
  }
}
/** Seconds. Match the real drivetrain's 250ms catch-up cap; re-evaluate its
 * controls within longer frames. A paused game supplies no ticks (or dt=0).
 * Do NOT advance the same car again in the host's manual-driving branch. */
export function advanceVillaRoadTour(run:VillaRoadTour,state:VillaDrivingState,dt:number,obstacles:readonly VillaCollider[]):void {
  const job=drivers.get(run);if(!job||!run.active||!Number.isFinite(dt)||dt<=0)return;
  const duration=Math.min(.25,dt),steps=Math.ceil(duration/(1/30)),h=duration/steps;
  for(let i=0;i<steps&&run.active;i++)tick(run,job,state,h,obstacles);
}
