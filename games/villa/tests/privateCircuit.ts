import {flightAngle, flightDistance,flightBearing} from '../src/villaFlightRoute.js';
import {advanceVillaFlight, villaFlightControls, type VillaFlightState} from '../src/villaFlight.js';

/** Independent pilot using only keyboard controls, with observed movement
 * after every frame. No writes to the controls, aircraft pose or AP route. */
export function flyPrivateCircuit(s:VillaFlightState,watch:(dt:number)=>void){
  const dt=1/30,home={x:s.x,z:s.z},jet=s.aircraft!=='willow';
  const speed=s.aircraft==='g700'?68:jet?51:36;
  const axis=(n:number,e=.1)=>Math.abs(n)<e?0:Math.sign(n);
  function hand(pitch:number,bank:number,wanted:number,brake=false){
    const d=wanted-s.throttle;
    advanceVillaFlight(s,villaFlightControls(axis(pitch,.01),axis(bank,.01),d>.007,d<-.007,brake),dt);
    if(s.autopilot)throw Error('Unexpected autopilot');
    watch(dt);
  }
  function taxi(x:number,z:number,pace=3){
    for(let i=0;i<10000;i++){
      const d=flightDistance(s,{x,z}),err=flightAngle(flightBearing(s,{x,z})-s.heading);
      if(d<.27 && s.speed<.14)return;
      const turning=Math.abs(err)>.39;
      hand(0,d<.27?0:axis(err,.025),turning?0:Math.min(pace,d*1.18)/speed,turning||d<.27);
    }
    throw Error('Missed ground turn '+[x,z,s.x,s.z,s.heading,s.speed,s.assist]);
  }
  // Push back from the north-facing bay. Align down the driveway and
  // drive an S turn to enter the eastbound runway.
  hand(0,0,.1);
  for(let i=0;i<1600 && s.z<149.99;i++)hand(0,0,0);
  const turns=[[220,150],[248,162],[260,190],[260,220],[272,248],[300,260]];
  for(const [x,z] of turns)taxi(x,z);
  taxi(342,260);
  for(let i=0;i<900&&Math.abs(s.heading-Math.PI/2)>.028;i++)hand(0,Math.PI/2-s.heading,0,true);
  for(let i=0;i<1500&&s.y<65;i++)hand(1,axis(Math.PI/2-s.heading,.01),.96);
  if(!s.airborne||s.y<64)throw Error('No liftoff '+[s.x,s.z,s.speed,s.heading]);
  for(const [x,z] of [[1250,260],[1830,-50],[2350,-80],[2750,56],[2810,260],[2540,260]]){
    let hit=false;
    for(let i=0;i<3400;i++){
      if(flightDistance(s,{x,z})<52){hit=true;break;}
      const turn=flightAngle(flightBearing(s,{x,z})-s.heading);
      hand(axis(76-s.y,1.5),axis(turn,.045),.52);
    }
    if(!hit)throw Error('Missed turn '+[x,z,s.x,s.z,s.heading,s.y]);
  }
  for(let i=0;i<3100&&s.airborne;i++){
    const aim=flightAngle(flightBearing(s,{x:s.x-46,z:260})-s.heading),height=(s.x-1860)*.127;
    hand(axis(height-s.y,.55),axis(aim,.016),.20);
  }
  if(s.airborne||s.landings!==1)throw Error('No touchdown '+[s.x,s.y,s.z,s.bank,s.heading,s.speed]);
  taxi(340,260,10);
  for(const [x,z] of turns.reverse())taxi(x,z);
  const r=s.aircraft==='g700'?40:jet?26:16;
  taxi(home.x+r,150);taxi(home.x+r*.293,150-r*.293);taxi(home.x,150-r);
  taxi(home.x,home.z);
  for(let i=0;i<55;i++)hand(0,0,0,true);
}
