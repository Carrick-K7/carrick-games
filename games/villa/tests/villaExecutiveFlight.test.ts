import { describe, expect, it } from 'vitest';
import { advanceVillaFlight as step, createVillaFlight, toggleVillaFlightAutopilot as toggle, villaFlightAligned,
  villaFlightBoardPoint, villaFlightCanBoard, villaFlightControls as controls, villaFlightExit, villaFlightHud, villaFlightLocalPoint,
  villaFlightTelemetry, villaFlightView, villaFlightSurfaceY, type VillaFlightState } from '../src/villaFlight.js';
import { VILLA_FLIGHT_LAND_BOUNDS as bounds } from '../src/villaDownlandRelief.js';
import { createVillaExecutiveFlight, VILLA_EXECUTIVE_MAX_SPEED } from '../src/villaExecutiveFlight.js';
import { EXECUTIVE_CABIN_LAYOUT } from '../src/villaExecutiveCabinLayout.js';
import { VILLA_EXECUTIVE_JET_GEAR } from '../src/villaExecutiveJetModelDatums.js';
import { VILLA_AIRFIELD as field, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_SKYLARK, villaAirfieldPavementContains,
  villaPrivateTaxiFits, villaPrivateWalkContains } from '../src/villaAirfieldLayout.js';
import { VILLA_FLIGHT_RUNWAY_X as rx, flightAngle, flightBearing, flightDistance } from '../src/villaFlightRoute.js';

const neutral=controls(0,0,false,false);
/** The jet stands on its own reserved stand in the private apron, nose east. */
const stand=VILLA_PRIVATE_SKYLARK;
const aircraft=VILLA_PRIVATE_AIRCRAFT.skylark;
/** It may only roll where its own stand's corridor allows, and every wheel has to stand on pavement. */
const taxiFits=(x:number,z:number,h:number)=>villaPrivateTaxiFits(x,z,h,stand,aircraft);
const axis=(v:number,gap=.008)=>Math.abs(v)<gap?0:Math.sign(v);
const clip=(v:number)=>Math.max(-1,Math.min(1,v));
function observe(s:VillaFlightState) {
  const phases=new Set([s.phase]),gear=new Set<string>(),touch:VillaFlightState[]=[];
  let previous={...s},badSupport=0,exitAway=0,bank=0,peak=0,distanceRate=0,pitchRate=0,gearRate=0,minX=s.x,maxSpeed=s.speed,time=0,gearError=0,held=0;let firstHold:{x:number;y:number;z:number;phase:string}|undefined;const lift:VillaFlightState[]=[];
  return { phases,gear,touch,lift,read:()=>({badSupport,exitAway,bank,peak,distanceRate,pitchRate,gearRate,minX,maxSpeed,time,gearError,held,firstHold}),
    tick(dt:number){ time+=dt;if(s.airborne && !previous.airborne)lift.push({...s});phases.add(s.phase);peak=Math.max(peak,s.y);bank=Math.max(bank,Math.abs(s.bank));maxSpeed=Math.max(maxSpeed,s.speed);
      gear.add(s.gearExtension===1?'down':s.gearExtension===0?'up':'moving');gearRate=Math.max(gearRate,Math.abs(s.gearExtension-previous.gearExtension)/dt);
      if(s.airborne && previous.airborne && flightDistance(previous,s)<Math.cos(s.pitch)*s.speed*dt*.65){held+=dt;firstHold??={x:s.x,y:s.y,z:s.z,phase:s.phase};}
      minX=Math.min(minX,s.x);distanceRate=Math.max(distanceRate,flightDistance(previous,s)/dt);pitchRate=Math.max(pitchRate,Math.abs(s.pitch-previous.pitch)/dt);
      if(!s.airborne){if(previous.airborne)touch.push({...s});
        if(!taxiFits(s.x,s.z,s.heading))badSupport++;
        let lowest=Infinity;
        for(const g of VILLA_EXECUTIVE_JET_GEAR){const w=villaFlightLocalPoint(s,g.x,g.r,g.z);lowest=Math.min(lowest,w.y-g.r);
          if(!villaAirfieldPavementContains(w.x,w.z))badSupport++;}
        gearError=Math.max(gearError,Math.abs(lowest-field.pavementY));if(Math.abs(lowest-field.pavementY)>.001)badSupport++;
      }
      if(s.phase!=='parked' && villaFlightExit(s))exitAway++;
      previous={...s};
    }};
}
describe('Skylark — a second, independently occupied aircraft',()=>{
  it('keeps full-power dives inside the rendered valley without jumping over the mesh',()=>{
    for(const [x,z,h] of [[1120,-388,0],[340,-451,-.53],[1154,188,1.31],[-108,-264,-1.29]]){
      const s:VillaFlightState={...createVillaExecutiveFlight(),x,z,y:villaFlightSurfaceY(x,z)+52,heading:h,phase:'scenic',airborne:true,airborneSeconds:8,speed:56,throttle:1,engineSpool:1,gearExtension:0};
      let clearance=100,edge=Infinity,jump=0;
      for(let i=0;i<2300;i++){
        const p={...s};step(s,controls(-1,i%525<85?-1:i%525>480?1:0,true,false),1/30);
        clearance=Math.min(clearance,s.y-villaFlightSurfaceY(s.x,s.z));edge=Math.min(edge,s.x-bounds.minX,bounds.maxX-s.x,s.z-bounds.minZ,bounds.maxZ-s.z);
        jump=Math.max(jump,Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z));
      }
      expect(clearance).toBeGreaterThanOrEqual(-.007);expect(edge).toBeGreaterThan(0);expect(jump).toBeLessThan(2.01);
      expect(s.airborne).toBe(true);expect(villaFlightExit(s)).toBeNull();
    }
  });
  it('shares the real left eye, refuses V/steps off-seat and never lends the other airframe a gate',()=>{
    const jet=createVillaExecutiveFlight(),willow=createVillaFlight();
    expect(jet).not.toBe(willow);expect(jet.aircraft).not.toBe(willow.aircraft);
    expect(villaFlightBoardPoint(jet)).toEqual({...stand.boarding,y:field.pavementY});
    expect(villaFlightCanBoard(jet,{...stand.boarding,y:field.pavementY})).toBe(true);expect(villaFlightCanBoard(willow,{...stand.boarding,y:field.pavementY})).toBe(false);
    expect(villaFlightCanBoard(jet,{...field.boarding,y:jet.y})).toBe(false);
    expect(villaFlightHud(jet,true).title).toContain('云雀');expect(villaFlightHud(jet,false,true).title).toContain('Skylark');
    const eye=EXECUTIVE_CABIN_LAYOUT.driverEye;
    expect(villaFlightView(jet)).toMatchObject(villaFlightLocalPoint(jet,eye.x,eye.y,eye.z));
    const cold={...jet};expect(toggle(jet,false)).toBe(false);step(jet,controls(1,1,true,false),.22,false);expect(jet).toEqual(cold);
    for(let i=0;i<30;i++)step(jet,controls(0,0,true,false),1/60);
    expect(jet.throttle).toBeGreaterThan(.22);expect(jet.engineSpool).toBeGreaterThan(0);expect(jet.engineSpool).toBeLessThan(jet.throttle*.4);expect(jet.fanAngle).toBeGreaterThan(0);
    expect(jet.wheelAngle).not.toBe(jet.noseWheelAngle);expect(villaFlightExit(jet)).toBeNull();
    expect(willow).toEqual(createVillaFlight());const moving={...jet};
    for(let i=0;i<180;i++){step(jet,neutral,.1,false);step(willow,controls(0,0,true,false),1/60);}
    expect(jet).toEqual(moving);expect(willow.distance).toBeGreaterThan(6);
    for(const m of [{heading:0},{airborne:true},{phase:'landing' as const},{speed:.3},{gearExtension:.8},{x:field.privateStand.x,z:field.privateStand.z}])expect(villaFlightExit({...cold,...m})).toBeNull();
  });
  it.each([1/60,.085])('tours, flares, loads three tyres and rolls back to its own stand at dt=%f',dt=>{
    const s=createVillaExecutiveFlight(),watch=observe(s),other=createVillaFlight();toggle(s);
    let t=0;for(;t<310 && s.phase!=='parked';t+=dt){step(s,neutral,dt);watch.tick(dt);}
    const d=watch.read();
    expect([...watch.phases],JSON.stringify(s)).toEqual(['parked','taxi','roll','takeoff','scenic','return','approach','landing','parking']);
    expect(s.phase,JSON.stringify({s,d})).toBe('parked');expect([s.flights,s.landings]).toEqual([1,1]);expect(t).toBeLessThan(270);
    expect(d.minX).toBeLessThan(70);expect(d.bank).toBeGreaterThan(.42);expect(d.peak).toBeGreaterThan(78);expect(d.distanceRate).toBeLessThan(VILLA_EXECUTIVE_MAX_SPEED+.01);
    expect(d.maxSpeed).toBeGreaterThan(39);expect(d.exitAway+d.badSupport).toBe(0);expect(d.held,JSON.stringify(d.firstHold)).toBe(0);expect(d.gearRate).toBeLessThan(.49);
    expect([...watch.gear]).toEqual(['down','moving','up']);expect(watch.touch).toHaveLength(1);expect(watch.touch[0].gearExtension).toBe(1);
    expect(watch.touch[0].z).toBeGreaterThan(field.runway.minZ+8);expect(watch.touch[0].z).toBeLessThan(0);
    const exit= villaFlightExit(s)!;expect(exit).not.toBeNull();expect(villaPrivateWalkContains(exit.x,exit.z,.24)).toBe(true);expect(villaFlightCanBoard(s,exit)).toBe(true);
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('Skylark auto',{dt,time:t,peak:d.peak,lift:watch.lift[0].speed,touchZ:watch.touch[0].z,standError:flightDistance(s,stand),gearError:d.gearError,held:d.held,firstHold:d.firstHold});
    expect(other).toEqual(createVillaFlight());
  });
  it('can hand a legally rolling jet back to guidance on either end of the ground journey',()=>{
    for(const [x,z,h,inbound] of [[1060,108,Math.PI/2,0],[rx,-221,0,0],[1100,108,-Math.PI/2,1],[1121.5,60,Math.PI,1],[rx,-221,0,1]]){
      // Isolate a handover at poses the private apron really allows; the full
      // manual and full auto journeys below always start cold at the stair.
      expect(taxiFits(x,z,h)).toBe(true);
      const s:VillaFlightState={...createVillaExecutiveFlight(),x,z,heading:h,phase:inbound?'parking':'taxi',returning:!!inbound};
      toggle(s);for(let i=0;i<2100 && !(inbound?villaFlightExit(s):s.airborne);i++)step(s,neutral,.06);
      expect(inbound?!!villaFlightExit(s):s.airborne,JSON.stringify(s)).toBe(true);
    }
  });
  it('takes over without changing an axis, coasts through roll inertia and re-engages an airborne return',()=>{
    const s=createVillaExecutiveFlight();toggle(s);
    for(let i=0;i<3200 && !(s.phase==='scenic'&&s.leg>=2);i++)step(s,neutral,1/30);
    expect(s.phase).toBe('scenic');const save=()=>[s.x,s.y,s.z,s.heading,s.pitch,s.bank,s.speed,s.verticalSpeed,s.throttle,s.engineSpool,s.gearExtension];
    const pose=save();toggle(s);expect(save()).toEqual(pose);
    const dt=1/60,bank0=s.bank;step(s,controls(1,1,true,false),dt);expect(Math.abs(s.bank-bank0)).toBeLessThan(.024);
    for(let i=0;i<230;i++)step(s,controls(1,1,true,false),dt);
    expect(s.bank).toBeGreaterThan(.54);expect(s.speed).toBeGreaterThan(47);expect(villaFlightExit(s)).toBeNull();
    const hand=save();expect(toggle(s)).toBe(true);expect(save()).toEqual(hand);expect(s.phase).toBe('return');
    for(let i=0;i<4500 && s.phase!=='parked';i++)step(s,neutral,.05);
    expect(villaFlightTelemetry(s),JSON.stringify(s)).toMatchObject({aircraft:'skylark',flights:1,landings:1,canExit:true});
  });
  it('leaves, turns, hand-flies an approach and brakes at its own door using ordinary digital controls only',()=>{
    const s=createVillaExecutiveFlight(),dt=1/30,watch=observe(s);
    const hand=(pitch:number,bank:number,wanted:number,brake=false)=>{
      const d=wanted-s.throttle;step(s,controls(axis(pitch),axis(bank),d>.007,d<-.007,brake),dt);watch.tick(dt);
      if(s.autopilot)throw Error('pilot did not fly this segment');
    };
    function taxi(x:number,z:number,speed=3){
      for(let i=0;i<3600;i++){
        const d=flightDistance(s,{x,z}),err=flightAngle(flightBearing(s,{x,z})-s.heading);
        if(d<.27 && s.speed<.14)return;
        const turning=Math.abs(err)>.39;
        hand(0,d<.27?0:clip(err*4),turning?0:Math.min(speed,d*1.18)/VILLA_EXECUTIVE_MAX_SPEED,turning||d<.27);
      }
      throw Error(`manual taxi missed (${x},${z}): ${JSON.stringify(s)}`);
    }
    // No tour checkpoints or writes to any pose/velocity. Out along the straight
    // lead-in lane, up the parallel taxiway, through the connector and onto the
    // runway centre line, then a northbound roll and the lift.
    taxi(1115.5,108);taxi(1121.5,102);taxi(1121.5,41);taxi(1127.5,35);taxi(1165.5,35);taxi(1171.5,29);
    for(let i=0;i<600 && Math.abs(s.heading)>.028;i++)hand(0,clip(-s.heading*3.2),0,true);
    for(let i=0;i<1250 && s.y<61;i++)hand(1,clip(-s.heading*.010),.96);
    expect(s.airborne,JSON.stringify(s)).toBe(true);expect(s.y).toBeGreaterThan(60);
    for(const [x,z] of [[800,-203],[711,-453],[860,-590],[1004,-621],[rx,-501]]) {
      let hit=false;for(let i=0;i<2000;i++){
        if(flightDistance(s,{x,z})<52){hit=true;break;}
        const turn=flightAngle(flightBearing(s,{x,z})-s.heading);hand(axis(71-s.y,1.5),axis(turn,.045),.52);
      }expect(hit,`missed manual turn ${x},${z}: ${JSON.stringify(s)}`).toBe(true);
    }
    for(let i=0;i<2000 && s.airborne;i++){
      const aim=flightAngle(flightBearing(s,{x:rx,z:s.z+46})-s.heading),height=(-148-s.z)*.127;
      hand(axis(height-s.y,.55),axis(aim,.016),.20);
    }
    expect(s.airborne,JSON.stringify(s)).toBe(false);expect(s.landings).toBe(1);expect(villaFlightAligned(s)).toBe(true);
    // Home again: back along the runway, west through the connector, down the
    // taxiway and west along the lane to the stand.
    taxi(1171.5,29,8);taxi(1165.5,35);taxi(1127.5,35);taxi(1121.5,41);taxi(1121.5,102);taxi(1115.5,108);taxi(stand.x,stand.z);
    // The stand is a dead end for a nose-east aeroplane, so the pilot swings the
    // nose round on the stand's own pavement, the same turn the automatic
    // pilot makes on the main gear.
    for(let i=0;i<900 && Math.abs(flightAngle(Math.PI/2-s.heading))>.04;i++)hand(0,axis(flightAngle(Math.PI/2-s.heading),.02),0,true);
    for(let i=0;i<40;i++)hand(0,0,0,true);
    expect(s.phase,JSON.stringify(s)).toBe('parked');expect(villaFlightCanBoard(s,villaFlightExit(s)!)).toBe(true);
    const d=watch.read();expect(d.exitAway+d.badSupport).toBe(0);expect(d.bank).toBeGreaterThan(.48);expect(d.maxSpeed).toBeGreaterThan(42);
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('Skylark digital controls',{time:d.time,peak:d.peak,bank:d.bank,maxSpeed:d.maxSpeed,lift:watch.lift[0].speed,touchZ:watch.touch[0].z,gearError:d.gearError,standError:flightDistance(s,stand),headingError:Math.abs(flightAngle(s.heading-stand.heading)),distance:s.distance});
    expect(s.distance).toBeGreaterThan(1500);expect(watch.gear.size).toBe(3);
  });
});
