import { flyPrivateCircuit } from './privateCircuit.js';
import { describe, expect, it } from 'vitest';
import { createVillaFlight, advanceVillaFlight, toggleVillaFlightAutopilot, villaFlightControls, villaFlightExit, villaFlightCanBoard,
  villaFlightAligned, villaFlightHud, villaFlightView, villaFlightSurfaceY, villaFlightTelemetry, VILLA_FLIGHT_GEAR,
  type VillaFlightState, type VillaFlightInput } from '../src/villaFlight.js';
import { VILLA_AIRFIELD as field, villaAirfieldPavementContains, villaPrivateWalkContains } from '../src/villaAirfieldLayout.js';
import { flightAngle, flightBearing, VILLA_FLIGHT_RUNWAY_X as rx } from '../src/villaFlightRoute.js';
import { VILLA_FLIGHT_LAND_BOUNDS as bounds } from '../src/villaDownlandRelief.js';
const neutral=villaFlightControls(0,0,false,false);
function tick(s:VillaFlightState,t:number,input=neutral) { for(let i=0;i<Math.round(t*60);i++) advanceVillaFlight(s,input,1/60); }
function pose(s:VillaFlightState) {return [s.x,s.y,s.z,s.heading,s.pitch,s.bank,s.speed,s.verticalSpeed,s.throttle];}
function circuit(step:number) {
  const s=createVillaFlight();let time=0,distanceJump=0,verticalJump=0,minClear=10,unsupported=0,groundExit=0,terrainError=0;
  let allFinite=true,peak=0,minX=s.x,minZ=s.z;const phases:string[]=['parked'],touchdown:VillaFlightState[]=[];
  toggleVillaFlightAutopilot(s);
  for(;time<680;time+=step) {
    const {x,y,z,airborne}=s;advanceVillaFlight(s,neutral,step);
    if(phases.at(-1)!==s.phase) phases.push(s.phase);
    distanceJump=Math.max(distanceJump,Math.hypot(s.x-x,s.z-z)/step);verticalJump=Math.max(verticalJump,Math.abs(s.y-y)/step);
    allFinite &&= pose(s).every(Number.isFinite);minX=Math.min(minX,s.x);minZ=Math.min(minZ,s.z);peak=Math.max(peak,s.y);
    if(s.airborne) {
      terrainError=Math.max(terrainError,Math.abs(s.groundY-villaFlightSurfaceY(s.x,s.z)));
      minClear=Math.min(minClear,s.y-s.groundY);
    } else {
      const c=Math.cos(s.heading),sine=Math.sin(s.heading);
      for(const w of VILLA_FLIGHT_GEAR) if(!villaAirfieldPavementContains(s.x+c*w.x-sine*w.z,s.z+sine*w.x+c*w.z)) unsupported++;
      if(airborne) touchdown.push({...s});
    }
    if(s.phase!=='parked' && villaFlightExit(s)) groundExit++;
    if(s.phase==='parked') break;
  }
  return {s,time,distanceJump,verticalJump,terrainError,minClear,unsupported,groundExit,allFinite,peak,minX,minZ,phases,touchdown};
}
describe('Willow Tourer, observed motion rather than checkpoint teleports',()=>{
  it.each([1/60,1/17,.10])('flies the full airport–garden–saddle–airport circuit at dt=%f',step=>{
    const d=circuit(step);const report=JSON.stringify({phase:d.s.phase,x:d.s.x,z:d.s.z,y:d.s.y,heading:d.s.heading,track:d.s.trackS,leg:d.s.leg,time:d.time,phases:d.phases});
    expect(d.phases,report).toEqual(['parked','taxi','roll','takeoff','scenic','return','approach','landing','parking','parked']);
    expect(d.time).toBeGreaterThan(65);expect(d.time).toBeLessThan(655);expect(d.allFinite).toBe(true);
    expect(d.minX).toBeLessThan(70);expect(d.minZ).toBeLessThan(-200);expect(d.peak).toBeGreaterThan(75);
    expect(d.terrainError).toBeLessThan(.03);expect(d.minClear).toBeGreaterThan(-.025);
    expect(d.distanceJump).toBeLessThan(36.01);expect(d.verticalJump).toBeLessThan(15.0);expect(d.unsupported).toBe(0);expect(d.groundExit).toBe(0);
    expect(d.touchdown).toHaveLength(1);const t=d.touchdown[0];expect(t.z).toBeGreaterThan(field.runway.minZ+3);expect(t.z).toBeLessThan(field.runway.maxZ-3);
    expect(Math.abs(t.z-260)).toBeLessThan(1.5);expect(Math.abs(flightAngle(t.heading+Math.PI/2))).toBeLessThan(.08);
    expect(d.s.flights).toBe(1);expect(d.s.landings).toBe(1);expect(d.s.autopilot).toBe(false);expect(d.s.speed).toBe(0);
    const exit=villaFlightExit(d.s)!;expect(exit).not.toBeNull();expect(villaPrivateWalkContains(exit.x,exit.z,.23)).toBe(true);expect(villaFlightCanBoard(d.s,exit)).toBe(true);
  });
  it('keeps retained power and all six pose axes on handoff; a second V returns from manual sightseeing',()=>{
    const s=createVillaFlight();toggleVillaFlightAutopilot(s);let t=0;
    for(;t<7900 && !(s.phase==='scenic'&&s.leg>=2);t++) advanceVillaFlight(s,neutral,.033);
    expect(s.phase).toBe('scenic');const at=pose(s);expect(toggleVillaFlightAutopilot(s)).toBe(false);expect(pose(s)).toEqual(at);
    tick(s,1,{pitch:-1,bank:.9,power:-1,brake:false});expect(s.throttle).toBeLessThan(at[8]-.30);expect(s.bank).toBeGreaterThan(.30);expect(s.pitch).toBeLessThan(-.16);
    const saved=s.throttle;tick(s,1);expect(s.throttle).toBe(saved);const after=pose(s);expect(toggleVillaFlightAutopilot(s)).toBe(true);expect(pose(s)).toEqual(after);expect(s.phase).toBe('return');
    for(t=0;t<26000 && !villaFlightExit(s);t++) advanceVillaFlight(s,neutral,.025);
    expect(s.phase,JSON.stringify(s)).toBe('parked');expect(s.flights).toBe(1);expect(s.landings).toBe(1);
  });
  it('can be hand-flown from cold stand to the same stand using only game controls — no AP, pose writes or path follower',()=>{
    const s=createVillaFlight(),phases=new Set([s.phase]);
    flyPrivateCircuit(s,()=>phases.add(s.phase));
    expect(s.phase,JSON.stringify(s)).toBe('parked');expect(villaFlightExit(s)).toBeTruthy();expect(s.flights).toBe(1);
    for(const p of ['taxi','roll','takeoff','scenic','approach','landing','parking','parked'] as const)expect(phases.has(p),p).toBe(true);
  });
  it('keeps stubborn manual descents over grass, village and rock above the actual mesh, inside the finite valley',()=>{
    // Start in the air to isolate unusual pilot inputs; end-to-end tests above always start on the stand.
    for(const [x,z,h] of [[-112,-328,0],[35,-10,.75],[1190,-450,Math.PI*.43],[270,-595,0]]) {
      const s:VillaFlightState={...createVillaFlight(),x,z,y:villaFlightSurfaceY(x,z)+38,groundY:villaFlightSurfaceY(x,z),
        phase:'scenic',airborne:true,airborneSeconds:40,speed:34,throttle:.92,heading:h};
      let minClear=100,edge=Infinity,worstStep=0,count=0;
      for(let i=0;i<4400;i++) {
        const prev={x:s.x,y:s.y,z:s.z};const turn=i<680?0:i%660<153?.91:i%660>595?-.8:0;
        advanceVillaFlight(s,{pitch:-1,bank:turn,power:i<25?1:0,brake:false},1/30);
        const clearance=s.y-villaFlightSurfaceY(s.x,s.z);
        minClear=Math.min(minClear,clearance);edge=Math.min(edge,s.x-bounds.minX,bounds.maxX-s.x,s.z-bounds.minZ,bounds.maxZ-s.z);
        worstStep=Math.max(worstStep,Math.hypot(s.x-prev.x,s.z-prev.z,s.y-prev.y));count+=Number(s.assist!=='none');
      }
      expect(s.airborne).toBe(true);expect(villaFlightExit(s)).toBeNull();expect(minClear,`${x},${z}`).toBeGreaterThanOrEqual(-.006);
      expect(edge).toBeGreaterThan(0);expect(worstStep).toBeLessThan(1.33);expect(count).toBeGreaterThan(100);
    }
  });
  it('can rejoin from either side of the marked apron including a missed parking spot on the wrong heading',()=>{
    for(const [x,z] of [[144,150],[200,149],[259,201],[300,260]])for(const h of [.1,1.57,-2.7])for(const inbound of [false,true]) {
      const s:VillaFlightState={...createVillaFlight(),phase:inbound?'parking':'taxi',x,z,heading:h,returning:inbound};
      toggleVillaFlightAutopilot(s);
      for(let i=0;i<1500 && !(inbound?villaFlightExit(s):s.airborne);i++)advanceVillaFlight(s,neutral,.1);
      expect(inbound?Boolean(villaFlightExit(s)):s.airborne,JSON.stringify(s)).toBe(true);
    }
  });
  it('gives localised device-specific guidance and rejects stopped aircraft or visitors off the marked walk',()=>{
    const s=createVillaFlight();expect(villaFlightHud(s,false,true).guidance).toContain('Tap');expect(villaFlightHud(s,true).title).toContain('柳莺');
    expect(villaFlightTelemetry(s)).toMatchObject({canExit:true,autopilot:false,height:0,guide:'Stand'});
    expect(villaFlightCanBoard(s,{x:field.boarding.x+1.5,y:s.y,z:field.boarding.z})).toBe(false);
    for(const m of [{x:rx,z:0},{heading:1},{airborne:true},{y:3},{speed:.8},{throttle:.13}])expect(villaFlightExit({...s,...m})).toBeNull();
    const look=villaFlightView(s,Infinity,NaN);expect(Object.values(look).every(Number.isFinite)).toBe(true);
  });
  it('freezes without a clock step and repairs hostile input, not the visitor’s position',()=>{
    const fresh=createVillaFlight(),s=createVillaFlight();tick(s,2);expect(s).toEqual(fresh);
    const feet={...field.boarding,y:field.pavementY};expect(villaFlightCanBoard(s,feet)).toBe(true);expect(villaFlightCanBoard(s,{...feet,y:feet.y+3})).toBe(false);
    toggleVillaFlightAutopilot(s);tick(s,3);const copy={...s};
    for(const dt of [0,-3,NaN,Infinity]) advanceVillaFlight(s,{pitch:NaN,bank:Infinity,power:-Infinity,brake:false},dt);
    expect(s).toEqual(copy);advanceVillaFlight(s,{pitch:NaN,bank:Infinity,power:-Infinity,brake:false},1e18);
    expect(pose(s).every(Number.isFinite)).toBe(true);expect(Math.hypot(s.x-copy.x,s.z-copy.z)).toBeLessThan(1.5);
    expect(createVillaFlight()).toEqual(fresh);expect(villaFlightExit(s)).toBeNull();
  });
});
