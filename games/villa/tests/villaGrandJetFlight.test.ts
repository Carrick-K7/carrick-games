import { flyPrivateCircuit } from './privateCircuit.js';
import { describe, expect, it } from 'vitest';
import { advanceVillaFlight as step, createVillaFlight, toggleVillaFlightAutopilot as toggle, villaFlightAligned,
  villaFlightBoardPoint, villaFlightCanBoard, villaFlightControls as controls, villaFlightExit, villaFlightHud,
  villaFlightLocalPoint, villaFlightTelemetry, villaFlightView, villaFlightSurfaceY, type VillaFlightState } from '../src/villaFlight.js';
import { createVillaGrandJetFlight, VILLA_GRAND_JET_MAX_SPEED } from '../src/villaGrandJetFlight.js';
import { GRAND_JET_CABIN_LAYOUT } from '../src/villaGrandJetCabinLayout.js';
import { VillaGrandJetVisit } from '../src/villaGrandJetVisit.js';
import { VILLA_GRAND_JET as jet, VILLA_GRAND_JET_GEAR, VILLA_GRAND_JET_STEPS } from '../src/villaGrandJetModelDatums.js';
import { VILLA_AIRFIELD as field, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_G700, VILLA_PRIVATE_PIVOT, VILLA_PRIVATE_WALK_PANELS,
  villaAirfieldPavementContains, villaPrivateTaxiFits, villaPrivateWalkContains } from '../src/villaAirfieldLayout.js';
import { VILLA_FLIGHT_RUNWAY_X as rx, flightAngle, flightBearing, flightDistance } from '../src/villaFlightRoute.js';

const neutral=controls(0,0,false,false);
/** The Grand Jet stands on its own reserved stand in the private apron, nose north. */
const stand=VILLA_PRIVATE_G700;
const aircraft=VILLA_PRIVATE_AIRCRAFT.g700;
/** It may only roll where its own stand's corridor allows, and every wheel has to stand on pavement. */
const taxiFits=(x:number,z:number,h:number)=>villaPrivateTaxiFits(x,z,h,stand,aircraft);
const axis=(v:number,gap=.008)=>Math.abs(v)<gap?0:Math.sign(v);
const clip=(v:number)=>Math.max(-1,Math.min(1,v));
function observe(s:VillaFlightState) {
  const phases=new Set([s.phase]),gear=new Set<string>(),touch:VillaFlightState[]=[];
  let previous={...s},badSupport=0,exitAway=0,bank=0,peak=0,distanceRate=0,pitchRate=0,gearRate=0,minX=s.x,maxSpeed=s.speed,time=0,gearError=0,held=0;
  let firstHold:{x:number;y:number;z:number;phase:string}|undefined;const lift:VillaFlightState[]=[];
  return { phases,gear,touch,lift,read:()=>({badSupport,exitAway,bank,peak,distanceRate,pitchRate,gearRate,minX,maxSpeed,time,gearError,held,firstHold}),
    tick(dt:number){ time+=dt;if(s.airborne && !previous.airborne)lift.push({...s});phases.add(s.phase);peak=Math.max(peak,s.y);bank=Math.max(bank,Math.abs(s.bank));maxSpeed=Math.max(maxSpeed,s.speed);
      gear.add(s.gearExtension===1?'down':s.gearExtension===0?'up':'moving');gearRate=Math.max(gearRate,Math.abs(s.gearExtension-previous.gearExtension)/dt);
      if(s.airborne && previous.airborne && flightDistance(previous,s)<Math.cos(s.pitch)*s.speed*dt*.65){held+=dt;firstHold??={x:s.x,y:s.y,z:s.z,phase:s.phase};}
      minX=Math.min(minX,s.x);distanceRate=Math.max(distanceRate,flightDistance(previous,s)/dt);pitchRate=Math.max(pitchRate,Math.abs(s.pitch-previous.pitch)/dt);
      if(!s.airborne){if(previous.airborne)touch.push({...s});
        if(!taxiFits(s.x,s.z,s.heading))badSupport++;
        let lowest=Infinity;
        for(const g of VILLA_GRAND_JET_GEAR){const w=villaFlightLocalPoint(s,g.x,g.r,g.z);lowest=Math.min(lowest,w.y-g.r);
          if(!villaAirfieldPavementContains(w.x,w.z))badSupport++;}
        gearError=Math.max(gearError,Math.abs(lowest-field.pavementY));if(Math.abs(lowest-field.pavementY)>.001)badSupport++;
      }
      if(s.phase!=='parked' && villaFlightExit(s))exitAway++;
      previous={...s};
    }};
}
describe('Grand Jet — a third, independently occupied aircraft',()=>{
  it('stands on its own reserved stand, on its own walk, with its own eye and identity',()=>{
    const grand=createVillaGrandJetFlight(),willow=createVillaFlight(),skylark=createVillaFlight('skylark');
    expect(grand).not.toBe(willow);expect(grand).not.toBe(skylark);expect(grand.aircraft).toBe('g700');
    expect(grand.x).toBe(stand.x);expect(grand.z).toBe(stand.z);
    // The board point comes from the airframe's own door sill, the stand's
    // boarding place from the transcribed outboard figure; they agree to a
    // millimetre, never to a rounding-free equality.
    const board=villaFlightBoardPoint(grand);
    expect(board.x).toBeCloseTo(stand.boarding.x,3);expect(board.z).toBeCloseTo(stand.boarding.z,3);expect(board.y).toBe(field.pavementY);
    expect(villaFlightCanBoard(grand,{...stand.boarding,y:field.pavementY})).toBe(true);
    expect(villaFlightCanBoard(willow,{...stand.boarding,y:field.pavementY})).toBe(false);
    expect(villaFlightCanBoard(skylark,{...stand.boarding,y:field.pavementY})).toBe(false);
    expect(villaFlightHud(grand,true).title).toContain('G700');expect(villaFlightHud(grand,false,true).title).toContain('G700');
    expect(villaFlightTelemetry(grand)).toMatchObject({aircraft:'g700',canExit:true,autopilot:false});
    const eye=GRAND_JET_CABIN_LAYOUT.driverEye;
    expect(villaFlightView(grand)).toMatchObject(villaFlightLocalPoint(grand,eye.x,eye.y,eye.z));
    const cold={...grand};expect(toggle(grand,false)).toBe(false);step(grand,controls(1,1,true,false),.22,false);expect(grand).toEqual(cold);
    expect(villaFlightExit(willow)).not.toBeNull();expect(willow.aircraft).toBe('willow');
  });
  it('tours, flares, loads three tyres and turns on the main gear back to its own door',()=>{
    const s=createVillaGrandJetFlight(),watch=observe(s),other=createVillaFlight();toggle(s);
    let t=0;for(;t<480 && s.phase!=='parked';t+=1/60){step(s,neutral,1/60);watch.tick(1/60);}
    const d=watch.read();
    expect([...watch.phases],JSON.stringify(s)).toEqual(['parked','taxi','roll','takeoff','scenic','return','approach','landing','parking']);
    expect(s.phase,JSON.stringify({s,d})).toBe('parked');expect([s.flights,s.landings]).toEqual([1,1]);
    expect(t).toBeGreaterThan(65);expect(t).toBeLessThan(455);
    expect(d.minX).toBeLessThan(70);expect(d.bank).toBeGreaterThan(.42);expect(d.peak).toBeGreaterThan(78);
    expect(d.maxSpeed).toBeGreaterThan(40);expect(d.maxSpeed).toBeLessThan(VILLA_GRAND_JET_MAX_SPEED+.01);
    expect(d.exitAway+d.badSupport).toBe(0);expect(d.held,JSON.stringify(d.firstHold)).toBe(0);expect(d.gearRate).toBeLessThan(.49);
    expect([...watch.gear]).toEqual(['down','moving','up']);expect(watch.touch).toHaveLength(1);expect(watch.touch[0].gearExtension).toBe(1);
    // The whole take-off roll and the whole landing roll stay on the 2000 m runway.
    expect(watch.touch[0].z).toBeGreaterThan(field.runway.minZ+8);expect(watch.touch[0].z).toBeLessThan(field.runway.maxZ-8);
    expect(d.minX).toBeLessThan(70);
    // It parks on its own stand, nose north, and the exit is its own door.
    expect(flightDistance(s,stand)).toBeLessThan(.05);expect(Math.abs(flightAngle(s.heading-stand.heading))).toBeLessThan(.02);
    const exit=villaFlightExit(s)!;expect(exit).not.toBeNull();
    expect(villaPrivateWalkContains(exit.x,exit.z,.24)).toBe(true);expect(villaFlightCanBoard(s,exit)).toBe(true);
    expect(other).toEqual(createVillaFlight());
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('Grand Jet auto',{time:t,peak:d.peak,touchZ:watch.touch[0].z,standError:flightDistance(s,stand),gearError:d.gearError});
  });
  it('keeps its take-off and landing rolls inside the surveyed 2000 m runway',()=>{
    const s=createVillaGrandJetFlight();toggle(s);
    let rollStart:VillaFlightState|null=null,rotate:VillaFlightState|null=null,touch:VillaFlightState|null=null,stop:VillaFlightState|null=null;
    let previous={...s};
    for(let i=0;i<30000 && s.phase!=='parked';i++){
      step(s,neutral,1/60);
      if(s.phase==='roll'&&!rollStart)rollStart={...s};
      if(rollStart&&!rotate&&s.airborne)rotate={...s};
      if(previous.airborne&&!s.airborne&&!touch)touch={...s};
      if(touch&&!stop&&s.phase==='parking')stop={...s};
      previous={...s};
    }
    expect(s.phase).toBe('parked');
    const takeOff=rollStart&&rotate?rotate.x-rollStart.x:0;
    const landing=touch&&stop?touch.x-stop.x:0;
    expect(takeOff).toBeGreaterThan(40);expect(takeOff).toBeLessThan(400);
    expect(landing).toBeGreaterThan(40);expect(landing).toBeLessThan(1900);
    // Both ends of every roll are on the paved runway, never past a threshold.
    expect(rollStart!.x).toBeGreaterThan(field.runway.minX);expect(rotate!.x).toBeLessThan(field.runway.maxX);
    expect(touch!.x).toBeLessThan(field.runway.maxX);expect(stop!.x).toBeGreaterThan(field.runway.minX);
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('Grand Jet rolls',{takeOff,landing,rollStart:rollStart!.z,rotate:rotate!.z,touch:touch!.z,stop:stop!.z});
  });
  it('can be hand-flown from the cold stand back to the same stand using ordinary digital controls only',()=>{
    const s=createVillaGrandJetFlight(),watch=observe(s);
    flyPrivateCircuit(s,watch.tick);
    expect(s.phase,JSON.stringify(s)).toBe('parked');expect(villaFlightCanBoard(s,villaFlightExit(s)!)).toBe(true);
    const d=watch.read();expect(d.exitAway+d.badSupport).toBe(0);expect(d.bank).toBeGreaterThan(.40);expect(d.maxSpeed).toBeGreaterThan(44);
    expect(s.distance).toBeGreaterThan(1500);expect(watch.gear.size).toBe(3);
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('Grand Jet digital controls',{time:d.time,peak:d.peak,bank:d.bank,maxSpeed:d.maxSpeed,lift:watch.lift[0].speed,touchZ:watch.touch[0].z,standError:flightDistance(s,stand)});
  });
  it('keeps its boarding place and its step-off point on the marked private walk, and its wing off it',()=>{
    const s=createVillaGrandJetFlight();
    const exit=villaFlightExit(s)!;
    expect(exit).not.toBeNull();
    expect(villaPrivateWalkContains(exit.x,exit.z,.24)).toBe(true);
    expect(villaAirfieldPavementContains(exit.x,exit.z,.24)).toBe(true);
    // The parked wing hangs 0.99 m over the pavement, so no marked walk may
    // run under it: the whole wing footprint stays off every walk panel.
    const wing=VILLA_PRIVATE_AIRCRAFT.g700.wing;
    for(const row of wing){
      const z0=stand.z+row.leading,z1=stand.z+row.trailing;
      const x0=stand.x-row.span,x1=stand.x+row.span;
      for(const {minX,maxX,minZ,maxZ} of VILLA_PRIVATE_WALK_PANELS){
        expect(x1>=minX&&x0<=maxX&&z1>=minZ&&z0<=maxZ).toBe(false);
      }
    }
    const pivot=VILLA_PRIVATE_PIVOT.g700;
    expect(pivot.x).toBeCloseTo(stand.x,2);
    expect(pivot.z).toBeCloseTo(stand.z+aircraft.mainGearZ,2);
    expect(pivot.x-pivot.radius).toBeGreaterThan(131.5);
    // The stair is the eight published treads and the door sill, in that order.
    expect(VILLA_GRAND_JET_STEPS).toHaveLength(8);
    expect(jet.door.foot.x).toBeLessThan(VILLA_GRAND_JET_STEPS[0]!.x);
    expect(VILLA_GRAND_JET_STEPS[7]!.x).toBeLessThan(jet.door.sill.x);
  });
  it('boards, walks the aisle, takes the captain seat, stands and leaves down the stairs',()=>{
    const v=new VillaGrandJetVisit(),land={...jet.door.foot,x:jet.door.foot.x-.08};
    expect(v.board(land,1.60)).toBe(true);
    expect(v.board(land,1.60)).toBe(false);expect(v.enterPilotSeat()).toBe(false);
    const waiting={...v.eye};for(let j=0;j<38;j++)v.advance(1/60);
    expect(v.eye).toEqual(waiting);expect(v.door).toBeLessThan(1);expect(v.readyToFly).toBe(false);
    const climb=new Set<number>();let last={...v.eye};
    const trace=(seen:Set<number>)=>{const p=v.eye;expect(Math.hypot(last.x-p.x,last.y-p.y,last.z-p.z)).toBeLessThan(1/60*1.19);last={...p};
      VILLA_GRAND_JET_STEPS.forEach((st,j)=>{if(Math.abs(p.x-st.x)<.021&&Math.abs(p.y-GRAND_JET_CABIN_LAYOUT.standingEyeHeight-st.y)<.022)seen.add(j);});};
    for(let i=0;i<520&&v.phase!=='cabin';i++){v.advance(1/60);trace(climb);}
    expect(climb.size).toBe(8);expect(v.phase).toBe('cabin');expect(v.door).toBe(1);expect(v.leave()).toBe(false);
    expect(v.eye).toMatchObject({x:GRAND_JET_CABIN_LAYOUT.entry.x,y:GRAND_JET_CABIN_LAYOUT.entry.y+GRAND_JET_CABIN_LAYOUT.standingEyeHeight,z:GRAND_JET_CABIN_LAYOUT.entry.z});
    // Walk forward along the aisle to the flight deck, then sit down.
    for(let i=0;i<200;i++)v.walk(1,0,0,1/60);
    expect(v.action).toBe('pilot');expect(v.enterPilotSeat()).toBe(true);
    for(let i=0;i<300&&v.phase!=='pilot';i++)v.advance(1/60);
    expect(v.eye).toEqual({x:GRAND_JET_CABIN_LAYOUT.driverEye.x,y:GRAND_JET_CABIN_LAYOUT.driverEye.y,z:GRAND_JET_CABIN_LAYOUT.driverEye.z});
    expect(v.door).toBe(0);expect(v.readyToFly).toBe(true);
    expect(v.leave()).toBe(false);expect(v.stand()).toBe(true);
    for(let i=0;i<400&&v.phase!=='cabin';i++)v.advance(1/60);
    expect(v.phase).toBe('cabin');
    // Back to the left entry, then down the stairs to the apron.
    for(let i=0;i<160&&v.eye.z<GRAND_JET_CABIN_LAYOUT.entry.z-.012;i++)v.walk(-1,0,0,1/60);
    for(let i=0;i<60;i++)v.walk(0,-1,0,1/60);
    expect(v.action).toBe('door');expect(v.leave()).toBe(true);
    const descend=new Set<number>();last={...v.eye};
    for(let i=0;i<420&&v.phase!=='outside';i++){v.advance(1/60);trace(descend);}
    expect(descend.size).toBe(8);expect(v.phase).toBe('outside');
    expect(v.eye).toMatchObject({x:jet.door.foot.x,z:jet.door.foot.z,y:GRAND_JET_CABIN_LAYOUT.standingEyeHeight});
  });
});
