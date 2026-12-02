/** Willow tourer: deliberately forgiving game dynamics, not a real aircraft simulation.
 * One mutable state per game. Step only while seated and unpaused; reset with createVillaFlight.
 * No clock, timer, THREE scene, audio, events, or device-specific input in the flight controller. */
import { VILLA_AIRFIELD as FIELD, villaAirfieldPavementContains, villaPrivateWalkContains } from './villaAirfieldLayout.js';
import { VILLA_FLIGHT_LAND_BOUNDS, villaFlightGroundHeight } from './villaDownlandRelief.js';
import { villaAlpineSurfaceHeight } from './villaAlpineRetreatRange.js';
import { VILLA_FLIGHT_DOCK_ENTRY, VILLA_FLIGHT_RETURN, VILLA_FLIGHT_RUNWAY_X as CX, VILLA_FLIGHT_SCENIC, VILLA_FLIGHT_TAXI_NORTH,
  VILLA_FLIGHT_TAXI_OUT, VILLA_FLIGHT_TAXI_SOUTH, VILLA_FLIGHT_TOUCHDOWN, flightAngle, flightBearing,
  flightDistance, flightTrackTarget, limit, type FlightPoint } from './villaFlightRoute.js';

export type VillaFlightPhase = 'parked'|'taxi'|'roll'|'takeoff'|'scenic'|'return'|'approach'|'landing'|'parking';
export interface VillaFlightState extends FlightPoint {
  /** y at bottom of resting tyres; all lengths in world metres. Heading 0=-Z, +pi/2=+X.
   * Pitch positive nose up, bank positive right wing down, all angles in radians. */
  y:number; groundY:number; heading:number; pitch:number; bank:number;
  speed:number; verticalSpeed:number; throttle:number; airborne:boolean; autopilot:boolean; phase:VillaFlightPhase;
  flights:number; landings:number; leg:number; distance:number; propAngle:number; wheelAngle:number; noseWheelAngle:number;
  stickPitch:number; stickBank:number; steer:number; assist:'none'|'terrain'|'boundary'|'pavement';
  /** Guidance memory, never a source of pose. -1 asks for a fresh ground-track projection. */
  trackS:number; returning:boolean; dockJoin:boolean; taxiFromNorth:boolean; departureHeading:number; airborneSeconds:number;
}
export interface VillaFlightInput {
  /** -1..1: pull/climb (+), right bank/ground steering (+), increase retained power (+). */
  pitch:number; bank:number; power:number; brake:boolean;
}
const tau=Math.PI*2, MAX_SPEED=36, MAX_BANK=.64, MAX_PITCH=.32, MAX_STEP=1/60;
const axis=(v:number)=>Number.isFinite(v)?limit(v,-1,1):0;
const chase=(v:number,to:number,step:number)=>v+limit(to-v,-step,step);
const smooth=(v:number,to:number,rate:number,dt:number)=>v+(to-v)*(-Math.expm1(-rate*dt));
const PAD=FIELD.privateStand, RW=FIELD.runway;
// Set back from the panel, in front of the pilot's headrest. Resting gaze 4° down
// keeps the speed and attitude instruments inside even the portrait vertical FOV.
export const VILLA_FLIGHT_EYE = {x:-.365, y:1.875, z:.066, gaze:-.068} as const;
export const VILLA_FLIGHT_GEAR = [ {x:0,z:-1.52,r:.205}, {x:-1.06,z:.48,r:.245}, {x:1.06,z:.48,r:.245} ] as const;
export function villaFlightControls(forward:number,side:number,throttleUp:boolean,throttleDown:boolean,brake=false):VillaFlightInput {
  return {pitch:axis(forward),bank:axis(side),power:Number(!!throttleUp)-Number(!!throttleDown),brake};
}
export function createVillaFlight():VillaFlightState {
  return {x:PAD.x,y:FIELD.pavementY,z:PAD.z,groundY:FIELD.pavementY,heading:PAD.heading,pitch:0,bank:0,
    speed:0,verticalSpeed:0,throttle:0,airborne:false,autopilot:false,phase:'parked',flights:0,landings:0,
    leg:0,distance:0,propAngle:.54,wheelAngle:0,noseWheelAngle:0,stickPitch:0,stickBank:0,steer:0,assist:'none',
    trackS:-1,returning:false,dockJoin:false,taxiFromNorth:true,departureHeading:0,airborneSeconds:0};
}
/** Actual country/airfield mesh survey including the separate snowy rock triangles. */
export function villaFlightSurfaceY(x:number,z:number) {
  return Math.max(villaFlightGroundHeight(x,z),villaAlpineSurfaceHeight(x,z) ?? -Infinity);
}
function localVector(s:VillaFlightState,x:number,y:number,z:number) {
  const cy=Math.cos(s.heading), sy=-Math.sin(s.heading), cp=Math.cos(s.pitch), sp=Math.sin(s.pitch), cr=Math.cos(s.bank), sr=-Math.sin(s.bank);
  const a=cr*x-sr*y,b=sr*x+cr*y,c=sp*b+cp*z;
  return {x:cy*a+sy*c,y:cp*b-sp*z,z:cy*c-sy*a};
}
export function villaFlightLocalPoint(s:VillaFlightState,x:number,y:number,z:number) {
  const d=localVector(s,x,y,z); return {x:s.x+d.x,y:s.y+d.y,z:s.z+d.z};
}
/** Absolute eye and Three.js YXZ angles. Look is LOCAL to the turning/banking cabin;
 * no fake dashboard, chase-camera substitution, or additional eyeHeight offset. */
export function villaFlightView(s:VillaFlightState,lookYaw=0,lookPitch=0) {
  const eye=villaFlightLocalPoint(s,VILLA_FLIGHT_EYE.x,VILLA_FLIGHT_EYE.y,VILLA_FLIGHT_EYE.z);
  const a=Number.isFinite(lookYaw)?lookYaw:0,b=(Number.isFinite(lookPitch)?limit(lookPitch,-1.35,1.35):0)+VILLA_FLIGHT_EYE.gaze;
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const f=localVector(s,-sa*cb,sb,-ca*cb),r=localVector(s,ca,0,-sa),u=localVector(s,sa*sb,cb,ca*sb);
  return {...eye,yaw:Math.atan2(-f.x,-f.z),pitch:Math.asin(limit(f.y,-1,1)),roll:Math.atan2(r.y,u.y),eyeHeight:0 as const,fov:68};
}
export function villaFlightBoardPoint(s:VillaFlightState) {
  const p=villaFlightLocalPoint(s,FIELD.boarding.z-PAD.z,0,0);
  return {x:p.x,y:FIELD.pavementY,z:p.z};
}
function atStand(s:VillaFlightState) {
  if (s.airborne || Math.abs(s.y-FIELD.pavementY)>.1 || flightDistance(s,PAD)>.86 || Math.abs(flightAngle(s.heading-PAD.heading))>.38) return false;
  const p=villaFlightBoardPoint(s);
  return villaAirfieldPavementContains(p.x,p.z,.24) && villaPrivateWalkContains(p.x,p.z,.24);
}
/** Feet land only on the marked, legal pedestrian parcel of our stand, NEVER midair,
 * on a taxiway/runway or in the middle of the public terminal, even if stopped. */
export function villaFlightExit(s:VillaFlightState) {
  return s.phase==='parked' && !s.autopilot && s.speed<.12 && s.throttle<.02 && atStand(s) ? villaFlightBoardPoint(s):null;
}
export function villaFlightCanBoard(s:VillaFlightState,feet:{x:number;y:number;z:number}) {
  const p=villaFlightExit(s);
  return !!p && villaPrivateWalkContains(feet.x,feet.z,.23) && Math.abs(feet.y-p.y)<.62 && flightDistance(feet,p)<=1.8;
}
/** Power and all physical pose/velocity are retained across the handover. Engaging on
 * foot is the caller's rejected interaction. Airborne engagement requests a return. */
export function toggleVillaFlightAutopilot(s:VillaFlightState):boolean {
  if (s.autopilot) {s.autopilot=false;return false;}
  s.autopilot=true; s.trackS=-1; s.leg=0; s.dockJoin=false;
  if (s.airborne) {
    const onFinal=s.phase==='approach' && Math.cos(s.heading)<-.9 && Math.abs(s.x-CX)<12 && s.z<VILLA_FLIGHT_TOUCHDOWN.z+10;
    s.phase=onFinal?'approach':'return';s.returning=true;
  }
  else if (s.phase==='parked') {s.phase='taxi';s.returning=false;s.departureHeading=0;s.trackS=0;}
  else if (s.returning) {
    s.phase='parking';s.taxiFromNorth=s.z<=FIELD.taxiZ;
    // A pilot may already have passed the stand on the wrong heading. Instead
    // of snapping to the nearest (possibly final!) path point, take the short
    // ground loop by entering at its clear southern tangent.
    s.dockJoin=s.x<=FIELD.apron.maxX-1.68;
    if (s.dockJoin) s.trackS=s.taxiFromNorth?VILLA_FLIGHT_DOCK_ENTRY.northS:VILLA_FLIGHT_DOCK_ENTRY.southS;
  }
  else if (Math.abs(s.x-CX)<4.5 && Math.abs(s.z-FIELD.taxiZ)>7) {
    s.phase='roll';s.departureHeading=s.z<RW.minZ+96?Math.PI:0;
  } else s.phase='taxi';
  return true;
}
function onRunway(x:number,z:number,margin=0) {
  return x>=RW.minX+margin && x<=RW.maxX-margin && z>=RW.minZ+margin && z<=RW.maxZ-margin;
}
export function villaFlightAligned(s:VillaFlightState) {
  return Math.abs(s.x-CX)<5 && Math.abs(Math.sin(s.heading))<.235 && Math.abs(s.bank)<.26;
}
/** Clear strip on the terminal apron, the original z35 fillet and runway. No taxiing
 * through hangars, other parked aircraft, onto grass or along the walking road. */
function taxiFits(x:number,z:number,h:number) {
  // Keep a full nose-wheel turning circle at every legal centre. Wheel tests
  // alone can wedge a rotated plane in a re-entrant fillet corner: neither a
  // tiny forward step nor turning away would then be legal. The narrow link
  // deliberately overlaps BOTH parcels, so there's no invisible seam at its ends.
  const pad=x>=PAD.x-9.4 && x<=FIELD.apron.maxX-1.68 && z>=FIELD.taxiZ-4.1 && z<=FIELD.taxiZ+9.2;
  const link=x>=PAD.x-8 && x<=CX+1.5 && Math.abs(z-FIELD.taxiZ)<=1.70;
  if (!pad && !link && !onRunway(x,z,1.68)) return false;
  const c=Math.cos(h),s=Math.sin(h);
  for (const wheel of VILLA_FLIGHT_GEAR) {
    if (!villaAirfieldPavementContains(x+c*wheel.x-s*wheel.z,z+s*wheel.x+c*wheel.z,.10)) return false;
  }
  return true;
}
function finishParking(s:VillaFlightState) {
  s.phase='parked'; s.autopilot=false; s.returning=false; s.speed=0; s.throttle=0;
  s.leg=0;s.trackS=-1;s.stickPitch=s.stickBank=s.steer=0;s.assist='none';
}
function groundTick(s:VillaFlightState,input:VillaFlightInput,dt:number) {
  s.bank=smooth(s.bank,0,4,dt);s.pitch=smooth(s.pitch,0,3.5,dt);s.verticalSpeed=0;s.assist='none';
  let steer=input.bank, pitch=input.pitch, brake=input.brake;
  const aligned=onRunway(s.x,s.z,1.45) && villaFlightAligned(s);
  let desiredSpeed=0;
  if (s.autopilot) {
    brake=false;
    if (s.phase==='roll') {
      // An aircraft can have been left on the runway facing the opposite way.
      const direction=Math.cos(s.departureHeading)>0?-1:1;
      const aim={x:CX,z:s.z+direction*18}, error=flightAngle(flightBearing(s,aim)-s.heading);
      steer=limit(error*2.4,-1,1);desiredSpeed=Math.abs(error)>.42 ? 1.4:MAX_SPEED*.97;
      pitch=aligned && s.speed>13.1 && Math.abs(error)<.14 ? .88:0;
    } else {
      const track=s.returning ? (s.taxiFromNorth?VILLA_FLIGHT_TAXI_NORTH:VILLA_FLIGHT_TAXI_SOUTH) : VILLA_FLIGHT_TAXI_OUT;
      const joinDistance=s.dockJoin?flightDistance(s,VILLA_FLIGHT_DOCK_ENTRY):0;
      if (s.dockJoin && joinDistance<.42 && s.speed<.65) s.dockJoin=false;
      const g=s.dockJoin?{...VILLA_FLIGHT_DOCK_ENTRY,s:s.trackS,remaining:joinDistance}:
        flightTrackTarget(track,s,s.trackS,limit(s.speed*.42+.8,.9,4.2));s.trackS=g.s;
      // On hand-back from the side of the apron, rejoin the painted line BEFORE
      // moving into its narrower link. A forward look-ahead beyond a concave
      // pavement corner is not itself a legal way to reach the guide.
      const rejoin=!s.returning && s.x<FIELD.apron.maxX && Math.abs(s.z-FIELD.taxiZ)>1.05;
      const aim=rejoin?{x:Math.min(s.x,FIELD.apron.maxX-2.4),z:FIELD.taxiZ}:g;
      const dist=flightDistance(s,aim), error=flightAngle(flightBearing(s,aim)-s.heading);
      const curvature=2*Math.sin(error)/Math.max(.72,dist);
      steer=Math.abs(error)>1.3 ? Math.sign(error):limit(curvature*2.20,-1,1);pitch=0;
      const runwayToTurn=Math.abs(s.z-FIELD.taxiZ);
      desiredSpeed=s.returning && onRunway(s.x,s.z,1.4) ? limit((runwayToTurn-11)*.25,2.7,14):2.75;
      if (Math.abs(error)>.67) {desiredSpeed=0;steer=limit(error*2,-1,1);}
      if (s.returning) {
        if (runwayToTurn<15 || s.x<RW.minX) s.phase='parking';
        desiredSpeed=Math.min(desiredSpeed,Math.max(0,g.remaining)*1.2);
        if (g.remaining<.65 && flightDistance(s,PAD)<.55 && s.speed<.8 && atStand(s)) {finishParking(s);return;}
      } else if (g.remaining<1 && aligned) {s.phase='roll';s.departureHeading=0;}
    }
    s.throttle=chase(s.throttle,limit(desiredSpeed/MAX_SPEED,0,1),dt*1.1);
  } else s.throttle=limit(s.throttle+input.power*.52*dt,0,1);
  if (brake) s.throttle=chase(s.throttle,0,dt*2);
  const cap=aligned?MAX_SPEED:4, target=brake?0:Math.min(cap,s.throttle*MAX_SPEED);
  const speed=chase(s.speed,target,(target>s.speed?4.4:brake?8.5:5.8)*dt);
  s.steer=smooth(s.steer,steer,8,dt);s.stickBank=smooth(s.stickBank,steer,7,dt);s.stickPitch=smooth(s.stickPitch,pitch,6,dt);
  // At walking speed the game has a parking tug assist. Even at a pavement edge
  // the visitor can turn away with the stick; a blocked move never resets the pose.
  const turnSpeed=Math.min(1.3,Math.max(.55,speed/2.20))/(1+Math.max(0,speed-6)*.23);
  const h=flightAngle(s.heading+s.steer*turnSpeed*dt);
  if (taxiFits(s.x,s.z,h)) s.heading=h;
  const dx=Math.sin(s.heading)*speed*dt,dz=-Math.cos(s.heading)*speed*dt;
  if (taxiFits(s.x+dx,s.z+dz,s.heading)) {
    s.speed=speed;s.x+=dx;s.z+=dz;s.distance+=speed*dt;
    s.wheelAngle=(s.wheelAngle+speed*dt/VILLA_FLIGHT_GEAR[1].r)%tau;s.noseWheelAngle=(s.noseWheelAngle+speed*dt/VILLA_FLIGHT_GEAR[0].r)%tau;
  } else {s.speed=0;s.assist='pavement';}
  s.groundY=FIELD.pavementY;s.y=FIELD.pavementY;
  if (!s.autopilot) {
    if (input.power<=0 && !input.bank && atStand(s) && s.speed<.14 && s.throttle<.02) {finishParking(s);return;}
    s.phase=s.returning?(onRunway(s.x,s.z)?'landing':'parking'):(aligned && s.speed>3.8?'roll':'taxi');
  }
  if (aligned && s.speed>13.1 && s.throttle>.40 && s.stickPitch>.22) {
    s.airborne=true;s.phase='takeoff';s.returning=false;s.leg=0;s.flights++;s.airborneSeconds=0;
    s.departureHeading=Math.cos(s.heading)>=0?0:Math.PI;s.pitch=.035;s.verticalSpeed=.9;
  }
}
function tourTarget(s:VillaFlightState) {
  const posts=s.phase==='return'?VILLA_FLIGHT_RETURN:VILLA_FLIGHT_SCENIC;
  return posts[limit(s.leg,0,posts.length-1)];
}
function airTick(s:VillaFlightState,input:VillaFlightInput,dt:number) {
  s.airborneSeconds+=dt;s.assist='none';s.groundY=villaFlightSurfaceY(s.x,s.z);
  const above=s.y-s.groundY;
  if (s.phase==='takeoff' && (above>13 || !s.autopilot && s.airborneSeconds>7)) {s.phase='scenic';s.leg=0;}
  let pitch=input.pitch*MAX_PITCH, bank=input.bank*MAX_BANK;
  let targetAngle=s.heading,targetY=s.y,targetSpeed=27;
  if (s.autopilot) {
    if (s.phase==='takeoff') {targetAngle=s.departureHeading;targetY=70;targetSpeed=30;}
    else if (s.phase==='approach') {
      targetAngle=flightBearing(s,{x:CX,z:s.z+limit(32+Math.abs(s.x-CX)*.7,32,75)});
      targetY=FIELD.pavementY+limit((VILLA_FLIGHT_TOUCHDOWN.z-s.z)*.135-1,-2,64);
      targetSpeed=limit(16+(VILLA_FLIGHT_TOUCHDOWN.z-s.z)*.012,15.5,21.5);
      if (s.z>RW.maxZ-45 || (s.z>VILLA_FLIGHT_TOUCHDOWN.z-6 && !villaFlightAligned(s))) {
        // Fly out again, rather than planting the wheels on a missed alignment.
        s.phase='return';s.leg=0;targetY=s.y+24;
      }
    } else {
      let g=tourTarget(s);targetSpeed=s.phase==='return'?23.2:31;
      if (flightDistance(s,g)<(s.phase==='return'?37:55)) {
        s.leg++;
        if (s.leg>=(s.phase==='return'?VILLA_FLIGHT_RETURN.length:VILLA_FLIGHT_SCENIC.length)) {
          s.phase=s.phase==='return'?'approach':'return';s.returning=true;s.leg=0;
        }
        g=tourTarget(s);
      }
      targetAngle=s.phase==='approach'?Math.PI:flightBearing(s,g);targetY=s.phase==='approach'?48:g.y;
    }
    bank=limit(flightAngle(targetAngle-s.heading)*1.65,-MAX_BANK,MAX_BANK);
    s.throttle=chase(s.throttle,limit((targetSpeed-12)/(MAX_SPEED-12),.10,1),dt*.8);
    const idleSink=2.8*Math.max(0,.5-s.throttle);
    pitch=Math.asin(limit(((targetY-s.y)*.42+idleSink)/Math.max(12,s.speed),-.285,.31));
  } else s.throttle=limit(s.throttle+input.power*.52*dt,0,1);
  // Retained hand power, neutral stick = nearly level scenery viewing. Only the
  // fictional trim and turn envelope are simulated: no stalls, damage or emergencies.
  const targetSpeedFromPower=12+(MAX_SPEED-12)*s.throttle;
  s.speed=chase(s.speed,targetSpeedFromPower,(s.speed>targetSpeedFromPower?3.35:3.6)*dt);
  const vx=Math.sin(s.heading),vz=-Math.cos(s.heading),b=VILLA_FLIGHT_LAND_BOUNDS;
  // Turn in early enough to stay on the real meshed land at maximum speed. No world wrapping.
  if (s.x<b.minX+215 || s.x>b.maxX-215 || s.z<b.minZ+178 || s.z>b.maxZ-178) {
    const inward=flightBearing(s,{x:limit(s.x,b.minX+360,b.maxX-360),z:limit(s.z,b.minZ+280,b.maxZ-280)});
    bank=limit(flightAngle(inward-s.heading)*2,-MAX_BANK,MAX_BANK);s.assist='boundary';
  }
  const runwayLane=Math.abs(s.x-CX)<6 && Math.abs(Math.sin(s.heading))<.30 && Math.abs(s.bank)<.38 && s.z>RW.minZ-170 && s.z<RW.maxZ+170;
  if (!s.autopilot && s.phase!=='takeoff') {
    if (runwayLane && s.airborneSeconds>8 && input.pitch<-.14 && above<48 && s.speed<26) {
      s.phase='approach';s.returning=true;
    } else if (s.phase==='scenic' && flightDistance(s,tourTarget(s))<55) {
      if (++s.leg>=VILLA_FLIGHT_SCENIC.length) {s.leg=0;s.phase='return';s.returning=true;}
    } else if (s.phase==='approach' && input.pitch>.34 && s.throttle>.57) {s.phase='scenic';s.leg=0;s.returning=false;}
  }
  const clear=runwayLane||s.phase==='takeoff'?0:15;
  const peek=limit(s.speed*2.3,28,87);
  const ahead=villaFlightSurfaceY(s.x+vx*peek,s.z+vz*peek);
  const soon=villaFlightSurfaceY(s.x+vx*peek*.43,s.z+vz*peek*.43);
  const floor=Math.max(s.groundY+clear,soon+clear-2,ahead+clear-6);
  const canSettle=onRunway(s.x,s.z,1.6) && villaFlightAligned(s) && s.speed<23 && s.airborneSeconds>2.8 && s.phase!=='takeoff';
  const vFloor=limit((floor-s.y)*.82,-15,13);
  const idleSink=2.8*Math.max(0,.5-s.throttle);
  if (!canSettle && s.phase!=='takeoff' && Math.sin(pitch)*s.speed-idleSink<vFloor) {
    pitch=Math.asin(limit((vFloor+idleSink)/s.speed,-.32,.51));s.assist='terrain';
  }
  const ceiling=Math.max(180,s.groundY+86);
  if (s.y>ceiling-12) pitch=Math.min(pitch,(ceiling-s.y)*.015);
  s.bank=smooth(s.bank,bank,2.25,dt);s.pitch=smooth(s.pitch,pitch,2.15,dt);
  s.heading=flightAngle(s.heading+Math.tan(s.bank)*19.5/Math.max(12,s.speed)*dt);
  s.stickBank=smooth(s.stickBank,limit(bank/MAX_BANK,-1,1),5,dt);
  s.stickPitch=smooth(s.stickPitch,limit(pitch/MAX_PITCH,-1,1),5,dt);s.steer=smooth(s.steer,0,5,dt);
  let climb=Math.sin(s.pitch)*s.speed-idleSink;
  if (s.phase==='takeoff' && above<2) climb=Math.max(climb,1.35);
  if (!canSettle) climb=Math.max(climb,vFloor);
  s.verticalSpeed=smooth(s.verticalSpeed,climb,3.4,dt);
  const travel=s.speed*Math.cos(s.pitch)*dt, x=s.x+travel*Math.sin(s.heading),z=s.z-travel*Math.cos(s.heading);
  const support=villaFlightSurfaceY(x,z),y=s.y+s.verticalSpeed*dt;
  // No instantaneous cliff-climbing: if an exceptionally steep face would overtake
  // our climbing rate, hold horizontal travel there while buoyant trim lifts us past.
  if (y>=support || (canSettle && onRunway(x,z,1.6))) {
    s.x=x;s.z=z;s.distance+=travel;s.groundY=support;
  } else {
    s.verticalSpeed=Math.max(s.verticalSpeed,2);s.assist='terrain';
  }
  s.y+=s.verticalSpeed*dt;
  if (canSettle && onRunway(s.x,s.z,1.6) && s.verticalSpeed<=0 && s.y<=FIELD.pavementY+.02) {
    s.airborne=false;s.landings++;s.phase='landing';s.returning=true;s.y=s.groundY=FIELD.pavementY;
    s.verticalSpeed=0;s.trackS=-1;s.leg=0;s.taxiFromNorth=s.z<FIELD.taxiZ;s.assist='none';
    s.throttle=Math.min(s.throttle,.25);
  }
}
export function advanceVillaFlight(s:VillaFlightState,raw:VillaFlightInput,dt:number):void {
  if (!(Number.isFinite(dt) && dt>0)) return;
  const input={pitch:axis(raw.pitch),bank:axis(raw.bank),power:axis(raw.power),brake:!!raw.brake};
  if (s.phase==='parked' && !s.autopilot && input.power<=0 && !input.bank) return;
  const seconds=Math.min(dt,.25), steps=Math.ceil(seconds/MAX_STEP-1e-12), h=seconds/Math.max(1,steps);
  for (let i=0;i<steps;i++) {
    if (s.airborne) airTick(s,input,h); else groundTick(s,input,h);
    if (s.phase!=='parked') s.propAngle=(s.propAngle+(s.airborne || s.throttle>.008 ? 8+65*s.throttle:0)*h)%tau;
  }
}
const texts:Record<VillaFlightPhase,readonly [string,string]>={parked:['At the stand','已停妥'],taxi:['Taxi out','滑行出坪'],roll:['Runway roll','跑道滑跑'],takeoff:['Climbing','离地爬升'],scenic:['Scenic pass','山谷观景'],return:['Returning','返航'],approach:['Lining up','对准跑道'],landing:['On the runway','着陆滑跑'],parking:['Taxi to stand','滑回机位']};
function marker(s:VillaFlightState,zh:boolean) {
  const g=tourTarget(s);
  if (s.airborne && s.phase!=='approach' && s.phase!=='takeoff') return {at:g,name:zh?g.zh:g.en};
  if (s.phase==='approach') return {at:VILLA_FLIGHT_TOUCHDOWN,name:zh?'跑道':'Runway'};
  if (s.returning || s.phase==='parked') return {at:PAD,name:zh?'机位':'Stand'};
  return {at:{x:CX,z:FIELD.taxiZ},name:zh?'跑道':'Runway'};
}
export function villaFlightTelemetry(s:VillaFlightState) {
  const g=marker(s,false);
  return {x:s.x,y:s.y,z:s.z,heading:s.heading,pitch:s.pitch,bank:s.bank,throttle:s.throttle,speed:s.speed,
    verticalSpeed:s.verticalSpeed,groundY:s.groundY,height:s.y-s.groundY,phase:s.phase,airborne:s.airborne,autopilot:s.autopilot,
    landings:s.landings,flights:s.flights,distance:s.distance,leg:s.leg,canExit:!!villaFlightExit(s),aligned:villaFlightAligned(s),
    guide:g.name,guideDistance:flightDistance(s,g.at),assist:s.assist,propAngle:s.propAngle};
}
export function villaFlightHud(s:VillaFlightState,zh:boolean,touch=false) {
  const g=marker(s,zh),pct=Math.round(s.throttle*100),height=Math.max(0,Math.round(s.y-s.groundY)),speed=Math.round(s.speed*3.6);
  const dir=flightAngle(flightBearing(s,g.at)-s.heading),arrow=Math.abs(dir)<.20?'↑':dir>0?'→':'←';
  const title=`${zh?'柳莺旅行机':'Willow Tourer'} · ${texts[s.phase][zh?1:0]} · ${s.autopilot?(zh?'自动':'Auto'):(zh?'手动':'Manual')}`;
  const telemetry=zh?`时速 ${speed} km/h · 离地 ${height} m · 动力 ${pct}%`:`${speed} km/h · ${height} m above ground · ${pct}% power`;
  let guidance:string;
  if (s.assist==='pavement') guidance=zh?'已到铺面边缘，转向内侧。':'Pavement edge — steer back onto the lane.';
  else if (s.assist==='boundary') guidance=zh?'谷风正引导你转回山谷。':'The valley breeze is turning you back.';
  else if (s.phase==='parked') guidance=touch?(zh?'点自动游览 · ＋ 动力 · 离座':'Tap Auto to tour · + power · Exit'):(zh?'V 游览 · ↑ 加动力 · E 离座':'V tour · ↑ add power · E step out');
  else if (s.autopilot) guidance=`${g.name} ${arrow} · ${touch?(zh?'点自动接管':'tap Auto to take over'):(zh?'V 接管':'V take over')}`;
  else if (!s.airborne && !s.returning) guidance=s.phase==='roll'?(touch?(zh?'摇杆向前抬头 · ＋ 动力':'Stick forward to lift · + power'):(zh?'W 抬头 · ↑ 增加动力':'W lift nose · ↑ add power')):(zh?'沿黄线慢行，左转入跑道':'Follow the yellow lane, then turn left');
  else if (!s.airborne) guidance=zh?`回机位刹停 · ${touch?'点自动':'V'} 泊机`:`Brake on the stand · ${touch?'Auto':'V'} to park`;
  else guidance=`${g.name} ${arrow} ${Math.round(flightDistance(s,g.at))} m · ${zh?`${touch?'点自动':'V'} 返航`:`${touch?'Auto':'V'} return`}`;
  return {title,telemetry,guidance};
}
