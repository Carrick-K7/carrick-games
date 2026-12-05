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
  for(;time<290;time+=step) {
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
    // The 900 m field put the stands 130 m from the runway and the runway
    // itself four times longer, so the ground legs are far longer than on
    // the 450 m survey field this bound was written for.
    expect(d.time).toBeGreaterThan(65);expect(d.time).toBeLessThan(285);expect(d.allFinite).toBe(true);
    expect(d.minX).toBeLessThan(70);expect(d.minZ).toBeLessThan(-480);expect(d.peak).toBeGreaterThan(75);
    expect(d.terrainError).toBeLessThan(.03);expect(d.minClear).toBeGreaterThan(-.025);
    expect(d.distanceJump).toBeLessThan(36.01);expect(d.verticalJump).toBeLessThan(15.0);expect(d.unsupported).toBe(0);expect(d.groundExit).toBe(0);
    expect(d.touchdown).toHaveLength(1);const t=d.touchdown[0];expect(t.z).toBeGreaterThan(field.runway.minZ+3);expect(t.z).toBeLessThan(field.taxiZ-40);
    expect(Math.abs(t.x-rx)).toBeLessThan(1.5);expect(Math.abs(flightAngle(t.heading-Math.PI))).toBeLessThan(.08);
    expect(d.s.flights).toBe(1);expect(d.s.landings).toBe(1);expect(d.s.autopilot).toBe(false);expect(d.s.speed).toBe(0);
    const exit=villaFlightExit(d.s)!;expect(exit).not.toBeNull();expect(villaPrivateWalkContains(exit.x,exit.z,.23)).toBe(true);expect(villaFlightCanBoard(d.s,exit)).toBe(true);
  });
  it('keeps retained power and all six pose axes on handoff; a second V returns from manual sightseeing',()=>{
    const s=createVillaFlight();toggleVillaFlightAutopilot(s);let t=0;
    for(;t<5000 && !(s.phase==='scenic'&&s.leg>=2);t++) advanceVillaFlight(s,neutral,.033);
    expect(s.phase).toBe('scenic');const at=pose(s);expect(toggleVillaFlightAutopilot(s)).toBe(false);expect(pose(s)).toEqual(at);
    tick(s,1,{pitch:-1,bank:.9,power:-1,brake:false});expect(s.throttle).toBeLessThan(at[8]-.30);expect(s.bank).toBeGreaterThan(.30);expect(s.pitch).toBeLessThan(-.16);
    const saved=s.throttle;tick(s,1);expect(s.throttle).toBe(saved);const after=pose(s);expect(toggleVillaFlightAutopilot(s)).toBe(true);expect(pose(s)).toEqual(after);expect(s.phase).toBe('return');
    for(t=0;t<10000 && !villaFlightExit(s);t++) advanceVillaFlight(s,neutral,.025);
    expect(s.phase,JSON.stringify(s)).toBe('parked');expect(s.flights).toBe(1);expect(s.landings).toBe(1);
  });
  it('can be hand-flown from cold stand to the same stand using only game controls — no AP, pose writes or path follower',()=>{
    const s=createVillaFlight(),phases=new Set([s.phase]);const dt=1/30;
    const clip=(v:number)=>Math.max(-1,Math.min(1,v));
    const hand=(pitch:number,bank:number,wantedPower:number,brake=false)=>{
      const diff=wantedPower-s.throttle, i=villaFlightControls(pitch,bank,diff>.006,diff<-.006,brake);
      advanceVillaFlight(s,i,dt);phases.add(s.phase);if(s.autopilot)throw Error('Unexpected AP');
    };
    // Pilot uses the coloured lane, stopping before each sharp ground turn. There's
    // no call to the tourer's track planner, nor a special manual-test movement API.
    function taxi(x:number,z:number,speed=3.0) {
      for(let i=0;i<3600;i++) {
        const d=Math.hypot(x-s.x,z-s.z),err=flightAngle(flightBearing(s,{x,z})-s.heading);
        if(d<.27 && s.speed<.14) return;
        const turning=Math.abs(err)>.39;
        hand(0,d<.27?0:clip(err*4),turning?0:Math.min(speed,d*1.18)/36,turning||d<.27);
      }
      throw Error(`Cannot reach manual taxi mark ${x},${z}: ${JSON.stringify(s)}`);
    }
    // Out along the straight lead-in lane, up the parallel taxiway, through
    // the connector and onto the runway centre line.
    taxi(1115.5,130);taxi(1121.5,124);taxi(1121.5,41);taxi(1127.5,35);taxi(1165.5,35);taxi(1171.5,29);
    for(let i=0;i<480 && Math.abs(s.heading)>.028;i++) hand(0,clip(-s.heading*3.2),0,true);
    for(let i=0;i<1150 && s.y<57;i++) hand(.87,clip(-s.heading*2),.76);
    expect(s.airborne).toBe(true);expect(s.y).toBeGreaterThan(56);
    for(const [x,z] of [[832,-216],[740,-401],[876,-576],[998,-615],[rx,-505]]) {
      for(let i=0;i<2400;i++) {
        if(Math.hypot(x-s.x,z-s.z)<43) break;
        const turn=flightAngle(flightBearing(s,{x,z})-s.heading);hand(clip((65-s.y)*.11),clip(turn*2.02),.53);
        if(i===2399)throw Error(`Manual scenic turn missed ${x},${z}: ${JSON.stringify(s)}`);
      }
    }
    for(let i=0;i<3000 && s.airborne;i++) {
      const desired=(-150-s.z)*.125,turn=flightAngle(flightBearing(s,{x:rx,z:s.z+39})-s.heading);
      hand(clip((desired-s.y)*.118),clip(turn*2.12),.245);
    }
    expect(s.airborne,JSON.stringify(s)).toBe(false);expect(villaFlightAligned(s)).toBe(true);expect(s.landings).toBe(1);expect(s.z).toBeLessThan(field.taxiZ-35);
    // Home again: back along the runway, west through the connector, down
    // the taxiway and west along the lane. The stand is a dead end, so the
    // aeroplane swings round on the apron to face east before it stops.
    taxi(1171.5,29,8);taxi(1165.5,35);taxi(1127.5,35);taxi(1121.5,41);taxi(1121.5,124);taxi(1115.5,130);
    taxi(1050,130);taxi(1050,136);taxi(1038,136);taxi(1038,130);taxi(field.privateStand.x,field.privateStand.z);
    for(let i=0;i<35;i++)hand(0,0,0,true);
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
    for(const [x,z] of [[1040,126],[1042,134],[1038,128],[1046,131]])for(const h of [.1,1.57,-2.7])for(const inbound of [false,true]) {
      const s:VillaFlightState={...createVillaFlight(),phase:inbound?'parking':'taxi',x,z,heading:h,returning:inbound};
      toggleVillaFlightAutopilot(s);
      // The ground run to the runway is 130 m of lane plus the taxiway and
      // the connector, so the hand-back needs a longer hand than it did on
      // the 450 m survey field.
      for(let i=0;i<1500 && !(inbound?villaFlightExit(s):s.airborne);i++)advanceVillaFlight(s,neutral,.1);
      expect(inbound?Boolean(villaFlightExit(s)):s.airborne,JSON.stringify(s)).toBe(true);
    }
  });
  it('gives localised device-specific guidance and rejects stopped aircraft or visitors off the marked walk',()=>{
    const s=createVillaFlight();expect(villaFlightHud(s,false,true).guidance).toContain('Tap');expect(villaFlightHud(s,true).title).toContain('柳莺');
    expect(villaFlightTelemetry(s)).toMatchObject({canExit:true,autopilot:false,height:0,guide:'Stand'});
    expect(villaFlightCanBoard(s,{x:field.boarding.x+1.5,y:s.y,z:field.boarding.z})).toBe(false);
    for(const m of [{x:rx,z:0},{heading:0},{airborne:true},{y:3},{speed:.8},{throttle:.13}])expect(villaFlightExit({...s,...m})).toBeNull();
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
