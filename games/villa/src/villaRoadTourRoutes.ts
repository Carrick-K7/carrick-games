import { bayLink } from './villaAirportAlignment.js';
import { villaVehicleParked } from './villaAutopilot.js';
import { VILLA_AIRPORT_DROPOFF as head, villaAirportApproachContains } from './villaAirportApproachLayout.js';
import type { VillaDrivingPose, VillaDrivingState } from './villaDriving.js';
import { VILLA_GARAGE_EXTENT as garage } from './villaEstateLayout.js';
import type { VillaRoadSpec } from './villaFleet.js';
import { villaRoadTourLayout } from './villaRoadTourLayout.js';
import { villaRoadTourChassisFits } from './villaRoadTourPavement.js';
import { RoadPath, angleDelta, clamp, distance, link, makeLeg, type RoadDirection, type RoadLeg, type RoadPoint, type RoadSection } from './villaRoadTourPath.js';

export type VillaRoadDestination = 'estate' | 'airport' | 'garage';
export type RoadRefusal = 'already-there' | 'off-road' | 'unsafe-heading';
export interface RoadPlan { legs: RoadLeg[]; fromBay: boolean }
const flip = (dir:RoadDirection):RoadDirection=>dir===1?-1:1;
const ESTATE=6.8, DRIVE=4.0, MOUTH=4.2, COURT=3.6;

/** One finite itinerary composed of CONTIGUOUS directed pieces. Ring wrapping
 * is done while planning, never by the runtime follower looking for more road. */
class Trip {
  readonly legs:RoadLeg[]=[];
  sections:RoadSection[]=[];
  constructor(readonly spec:VillaRoadSpec, readonly dest:VillaRoadDestination) {}
  add(path:RoadPath,from:number,to:number,pace:number) {if(Math.abs(to-from)>.001)this.sections.push({points:path.slice(from,to),pace});}
  finish(dir:RoadDirection=1) {if(this.sections.length){this.legs.push(makeLeg(this.sections,dir));this.sections=[];}}
  ringArc(s:number,dir:RoadDirection,to:number,whole=false) {
    const {ring}=villaRoadTourLayout();
    if(whole || (to-s)*dir<-.001) {this.add(ring,s,dir===1?ring.length:0,ESTATE);s=dir===1?0:ring.length;}
    this.add(ring,s,to,ESTATE);
  }
  fromRing(s:number,dir:RoadDirection) {
    const {gateFor,drop,accessFor,crossings}=villaRoadTourLayout();
    if(this.dest==='estate') {this.ringArc(s,dir,s,true);return;}
    if(this.dest==='airport') {
      if(dir===1){
        const across=crossings.find(t=>t.from===dir)!;
        this.ringArc(s,dir,across.attach);this.add(across.path,0,across.path.length,DRIVE);
        s=across.join;dir=-1;
      }
      const turn=gateFor(true);this.ringArc(s,dir,turn.attach);this.add(turn.path,0,turn.path.length,MOUTH);
      this.motor(0,drop);return;
    }
    const own=accessFor(this.spec.id);
    if(dir===own.dir) {
      const across=crossings.find(t=>t.from===dir)!;
      this.ringArc(s,dir,across.attach);this.add(across.path,0,across.path.length,DRIVE);s=across.join;dir=flip(dir);
    }
    this.ringArc(s,dir,own.attach);this.add(own.path,own.path.length,0,DRIVE);
  }
  motor(s:number,to:number) {
    const {highway}=villaRoadTourLayout();
    this.add(highway,s,to,COURT);
  }
  fromMotor(s:number) {
    const {drop,highway,accessFor,gateFor}=villaRoadTourLayout();
    if(this.dest==='airport' && s<drop) {this.motor(s,drop);return;}

    if(this.dest==='garage'){
      const bay=accessFor(this.spec.id).path.points[0];
      const path=new RoadPath([bay,...bayLink(bay.x)]);
      const join=path.at(path.length).x-60;
      if(s<=highway.length-join) {
        this.motor(s,highway.length-join);
        this.add(path,path.length,0,DRIVE);return;
      }
    }
    this.motor(s,highway.length);
    // A car pointing away from the requested destination first follows its
    // OWN lane through the public turning head (or through the estate loop).
    const dir=1,turn=gateFor(false);
    this.add(turn.path,0,turn.path.length,MOUTH);this.fromRing(turn.attach,dir);
  }
  /** A nose-in car can depart again. Back through its own aperture to a
   * straight private-drive reach, turn at walking pace with real stop-to-stop
   * shunts there, then engage forward. Never reverse down the public road. */
  turnOnDrive(path:RoadPath,s:number) {
    const q=path.at(s), l=this.spec.limits,r=l.wheelbase/Math.tan(l.maxSteer)*1.07;
    // Narrowest sealed width is 8.4m. Subdivide lateral travel until the
    // furthest bumper and the arc can fit on the narrow side of the drive.
    const n=this.spec.id==='pickup'?9:7;
    let pose={...q,yaw:q.yaw+Math.PI}, last=0;
    for(let i=1;i<=n;i++) {
      const a=i===n?Math.PI:Math.acos(1-(2*i-1)/(n-1)), gear:RoadDirection=i%2?-1:1;
      const points:RoadPoint[]=[pose], da=a-last,yaw=pose.yaw;
      for(let j=1;j<=12;j++) {
        const t=yaw+da*j/12;
        points.push({x:pose.x+gear*r*(Math.cos(yaw)-Math.cos(t)),z:pose.z+gear*r*(Math.sin(t)-Math.sin(yaw))});
      }
      pose={...points[points.length-1]!,yaw:yaw+da};last=a;
      this.sections.push({points,pace:1.0});this.finish(gear);
      this.legs[this.legs.length-1]!.shunt={steer:-gear*Math.atan(l.wheelbase/r)/l.maxSteer,endYaw:pose.yaw,radius:r};
    }
  }
}

interface Attachment { cost:number; join:()=>void }

/** Manual engagement seldom starts precisely on paint. Design a short,
 * tangent-matched merge from the measured pose and certify its actual swept
 * width on the pavement, rather than asking pursuit to swerve at a waypoint. */
function attachFromPose(spec:VillaRoadSpec,state:Readonly<VillaDrivingState>,legs:RoadLeg[]) {
  const first=legs[0]!,road=first.path,dir=first.direction,p=road.at(0,dir);
  if(distance(state,p)<.19 && Math.abs(angleDelta(state.yaw,p.yaw))<.09)return true;
  if(first.shunt)return false;
  const join=Math.min(road.length,Math.max(10,4.8*distance(state,p),Math.abs(state.speed)*1.15)),q=road.at(join);
  const travel:VillaDrivingPose={x:state.x,z:state.z,yaw:state.yaw+(dir===-1?Math.PI:0)};
  const merge=new RoadPath(link(travel,q,join*.37,join*.35));
  if(merge.length<1)return false;
  const l=spec.limits, maxBend=Math.tan(l.maxSteer)/l.wheelbase;
  for(let s=0;s<=merge.length+.55;s+=.55) {
    const at=merge.at(s,dir),k=Math.abs(angleDelta(merge.at(s+1).yaw,merge.at(s-1).yaw))/2;
    if(k>maxBend || !villaRoadTourChassisFits(at,l))return false;
  }
  const i=road.index(join), sections:RoadSection[]=[{points:merge.points,pace:first.limits[0]!}];
  for(let j=i+1;j<road.points.length;j++)sections.push({points:[road.points[j]!],pace:first.limits[j]!});
  legs[0]=makeLeg(sections,dir);return true;
}
export function planRoadTrip(spec:VillaRoadSpec,state:Readonly<VillaDrivingState>,dest:VillaRoadDestination):RoadPlan|RoadRefusal {
  if(![state.x,state.z,state.yaw,state.speed,state.steering].every(Number.isFinite))return 'off-road';
  const {accessFor,accesses,ring,inner,westRim,eastRim,highway,drop,outboundLength,gateTurns,crossings}=villaRoadTourLayout();
  const own=accessFor(spec.id), bay=own.path.points[0]!, parked=villaVehicleParked(spec.id,state);
  if(dest==='garage'&&parked&&Math.abs(state.speed)<.2)return 'already-there';
  if(dest==='airport'&&distance(state,highway.at(drop))<1 && Math.abs(state.speed)<.3)return 'already-there';
  const inGarage=state.x>=garage.minX && state.x<=garage.maxX && state.z<garage.maxZ+1 && state.z>=garage.minZ;
  if(inGarage && (Math.abs(state.x-bay.x)>1.0 || Math.abs(Math.cos(state.yaw))<.965))return 'unsafe-heading';
  if(!villaRoadTourChassisFits(state,spec.limits))return 'off-road';
  const t=new Trip(spec,dest);
  let best:Attachment | undefined, near=false;
  const tryPath=(path:RoadPath,dir:RoadDirection,maxGap:number,join:(s:number)=>void,lo=0,hi=path.length)=>{
    const p=path.project(state,lo,hi);if(p.gap>maxGap)return;
    near=true;
    const angle=Math.abs(angleDelta(state.yaw,p.yaw+(dir===1?0:Math.PI)));
    const openHighway=path===highway && p.s>55 && p.s<highway.length-55 && Math.abs(p.s-drop)>90;
    if(angle>(state.speed>7?.39:.70) || state.speed>(openHighway?20:9))return;
    const cost=p.gap+3.2*angle;
    if(!best || cost<best.cost-.001)best={cost,join:()=>join(p.s)};
  };
  const driveTurn=(a:typeof own)=>a.path.project(a.id==='suv'||a.id==='roadster'||a.id==='cabriolet'?{x:32,z:20}:{x:32.5,z:17}).s;
  if(inGarage || parked) {
    if(Math.abs(state.speed)>4.5)return 'unsafe-heading';
    const p=own.path.project(state,0,10), inbound=Math.cos(state.yaw)<0;
    if(dest==='airport'&&!inbound) {
      const path=new RoadPath([bay,...bayLink(bay.x)]);
      t.add(path,path.project(state).s,path.length,DRIVE);t.motor(path.at(path.length).x-60,drop);t.finish();
      return {legs:t.legs,fromBay:true};
    }
    if(dest==='garage') {t.add(own.path,p.s,0,DRIVE);t.finish(inbound?1:-1);}
    else if(!inbound)t.add(own.path,p.s,own.path.length,DRIVE);
    else {
      const s=driveTurn(own);t.add(own.path,p.s,s,1.9);t.finish(-1);t.turnOnDrive(own.path,s);t.add(own.path,s,own.path.length,DRIVE);
    }
    if(dest!=='garage')t.fromRing(own.attach,own.dir);
  } else {
    if(state.speed<-.6)return 'unsafe-heading';
    for(const a of [own,...accesses.filter(a=>a.id!==own.id)]) {
      // Sedan and pickup share the west drive, not the last few metres through
      // their doors. Being half a metre nearer the other bay's survey on this
      // common pavement is not a reason to turn around and drive a second lap.
      if(dest==='garage' && a!==own && a.dir===own.dir)continue;
      tryPath(a.path,1,2.8,s=>{
        // Already just outside the correct door, still nose-out: an ordinary
        // short straight-back park on private paving beats a 700 m detour.
        if(a===own && dest==='garage' && s<=24 && state.speed<4.5){t.add(a.path,s,0,1.8);t.finish(-1);return;}
        t.add(a.path,s,a.path.length,DRIVE);t.fromRing(a.attach,a.dir);
      });
      tryPath(a.path,-1,2.8,s=>{
        if(dest==='garage' && a===own){t.add(a.path,s,0,DRIVE);return;}
        const turn=driveTurn(a);t.add(a.path,s,turn,DRIVE);t.finish(s<turn?-1:1);t.turnOnDrive(a.path,turn);
        t.add(a.path,turn,a.path.length,DRIVE);t.fromRing(a.attach,a.dir);
      });
    }
    for(const d of [1,-1] as const) {
      tryPath(ring,d,3.2,s=>t.fromRing(s,d));
      tryPath(inner,d,3.2,s=>{t.add(inner,s,d===1?inner.length:0,ESTATE);t.fromRing(d===1?westRim:eastRim,d);});
    }
    for(const g of gateTurns)tryPath(g.path,1,2.6,s=>{
      t.add(g.path,s,g.path.length,MOUTH);
      if(g.outbound)t.fromMotor(0);else t.fromRing(g.attach,flip(g.from));
    });
    for(const c of crossings)tryPath(c.path,1,2.5,s=>{t.add(c.path,s,c.path.length,DRIVE);t.fromRing(c.join,flip(c.from));});
    tryPath(highway,1,2.62,s=>t.fromMotor(s),0,drop);
    tryPath(highway,1,2.62,s=>t.fromMotor(s),drop,highway.length);
    // A manual driver may have stopped nose-first NEAR THE CENTRE of the
    // flared court. Stage only there, never on the narrow mountain carriageway.
    if(!best && Math.abs(state.x-head.x)<4.2 && Math.abs(state.z-head.z)<7 && Math.abs(state.speed)<.8 && Math.abs(Math.cos(state.yaw))>.93) {
      const north=Math.cos(state.yaw)<0,travelYaw=state.yaw+(north?Math.PI:0);
      const stage=highway.project({x:head.x+(north?3:-3),z:head.z+16},north?outboundLength-32:drop,north?outboundLength:highway.length);
      best={cost:0,join:()=>{
        const span=distance(state,stage),end={...stage,yaw:stage.yaw+(north?Math.PI:0)};
        t.sections.push({points:link({...state,yaw:travelYaw},end,span*.34,span*.33),pace:1.7});
        if(north)t.finish(-1);t.fromMotor(stage.s);
      }};
    }
    if(!best)return near||villaAirportApproachContains(state.x,state.z)?'unsafe-heading':'off-road';
    (best as Attachment).join();
  }
  t.finish();
  if(!t.legs.length)return parked?'already-there':'unsafe-heading';
  if(!attachFromPose(spec,state,t.legs))return 'unsafe-heading';
  return {legs:t.legs,fromBay:inGarage||parked};
}

/** Immutable compact HUD/map view of this run, never a second navigation
 * source. Keep each shunt, destination and bends to 18 cm polyline error. */
export function roadMapPath(legs:readonly RoadLeg[]):RoadPoint[] {
  const out:RoadPoint[]=[];
  for(const leg of legs) {
    const points=leg.path.points, keep=new Set<number>([0,points.length-1]), work=[[0,points.length-1]];
    while(work.length) {
      const [i,j]=work.pop()!,a=points[i]!,b=points[j]!,dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz;
      let far=-1,max=.18**2;
      for(let k=i+1;k<j;k++) {const p=points[k]!,u=d2?clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/d2,0,1):0;
        const e=(p.x-a.x-u*dx)**2+(p.z-a.z-u*dz)**2;if(e>max){far=k;max=e;}}
      if(far>=0){keep.add(far);work.push([i,far],[far,j]);}
    }
    for(const k of [...keep].sort((a,b)=>a-b)){const {x,z}=points[k]!;out.push({x,z});}
  }
  return out;
}
