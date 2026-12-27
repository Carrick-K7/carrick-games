import { VILLA_ROAD_SPECS } from './villaFleet.js';
import { VILLA_SCOOTER_LIMITS } from './villaScooter.js';
import { alongCircuit, CIRCUITS, CIRCUIT_SPLITS, circuitAt, circuitMix, circuitPose,
  type CircuitId, type CircuitPose, type CircuitVehicle } from './villaCircuitLayout.js';

export interface CircuitResult {
  time: number;
  /** Cumulative seconds at the two sector lines, excluding the finish. */
  splits: readonly number[];
}

// Integer milliseconds, world centimetres, milliradians, travelled decimetres,
// and motorcycle roll. Never store engine state, scene nodes or asset URLs.
type Sample = [ms:number, x:number, z:number, yaw:number, s:number, bank:number];
export interface CircuitRecord extends CircuitResult { trail: Sample[] }
export const circuitKey = (id:CircuitId,vehicle:CircuitVehicle) => 'carrick:villa:circuit:v1:'+id+':'+vehicle;
export const circuitLimits = (v:CircuitVehicle) => v==='scooter'?VILLA_SCOOTER_LIMITS:VILLA_ROAD_SPECS[v].limits;
const ghostKey='carrick:villa:circuit-ghost:v1';
const cap=6000, maxSize=268000;
export function ghostPreference(on?:boolean) {
  try {
    if(on===undefined)return window.localStorage.getItem(ghostKey)!=='0';
    window.localStorage.setItem(ghostKey,on?'1':'0');
  } catch { /* The session can run entirely in memory. */ }
  return on??true;
}

function decode(point:Sample) {
  return {x:point[1]/100,z:point[2]/100,yaw:point[3]/1000,bank:point[5]/1000};
}

export class CircuitRecorder {
  private step=1;
  readonly trail:Sample[]=[];
  sample(p:CircuitPose,t:number,s:number,finish=false) {
    const a=this.trail, prev=a[a.length-1], ms=Math.round(t*1000);
    if(prev) {
      if(ms<=prev[0] && !finish)return;
      const angle=p.yaw-prev[3]/1000;
      if(!finish && ms-prev[0]<150*this.step && Math.hypot(100*p.x-prev[1],100*p.z-prev[2])<600*this.step &&
        Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<.19*this.step)return;
      if(ms<=prev[0])a.pop();
    }
    const frame:Sample=[ms,Math.round(p.x*100),Math.round(p.z*100),
      Math.round(1000*Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw))),Math.round(s*10),Math.round((p.bank??0)*1000)];
    // Preserve the arrival and departure of a standstill, even when one
    // lasts much longer than the remainder of the lap.
    if(!finish&&a.length>1) {
      const older=a[a.length-2];
      if(frame.every((n,k)=>!k||n===prev[k]&&n===older[k])) { prev[0]=ms; return; }
    }
    if(a.length>=cap) {
      // A long stationary spell must not exhaust storage. Thin in place
      // and change the future sampling rate, retaining the start forever.
      for(let i=0;i<cap/2;i++)a[i]=a[2*i];
      a.length=cap/2; this.step*=2;
    }
    a.push(frame);
  }
}

function bracket(trail:Sample[], value:number, index:0|4) {
  let lo=0,hi=trail.length-1;
  while(lo+1<hi) {
    const j=(lo+hi)>>1;
    if(trail[j][index]<value)lo=j; else hi=j;
  }
  const a=trail[lo],b=trail[hi], gap=b[index]-a[index];
  return {a,b,f:gap?Math.min(1,Math.max(0,(value-a[index])/gap)):0};
}
export function ghostPose(trail:Sample[],time:number) {
  if(trail.length<2||!Number.isFinite(time)||time<0||time*1000>trail[trail.length-1][0]+1e-6)return null;
  const {a,b,f}=bracket(trail,time*1000,0);
  return circuitMix(decode(a),decode(b),f);
}
export function ghostDelta(trail:Sample[],time:number,s:number) {
  if(trail.length<2)return null;
  const {a,b,f}=bracket(trail,s*10,4);
  return time-(a[0]+(b[0]-a[0])*f)/1000;
}

/** A corrupt recording can never feed arbitrary transforms to the renderer.
 * Keep the independently valid time, even if its optional trail cannot play. */
function validTrail(trail:unknown,id:CircuitId,time:number,vmax:number):trail is Sample[] {
  const length=CIRCUITS[id].metres, line=circuitPose(id,0);
  if(!Array.isArray(trail)||trail.length<2||trail.length>cap)return false;
  let prev:Sample|undefined;
  for(const frame of trail) {
    if(!Array.isArray(frame)||frame.length!==6||!frame.every(Number.isSafeInteger))return false;
    const p=frame as Sample, [ms,x,z,yaw,s,bank]=p;
    if(ms<0||ms>86400000||Math.abs(yaw)>3142||s<0||s>length*10||Math.abs(bank)>1580)return false;
    if(!prev) { if(ms!==0 || s!==0)return false; }
    else if(ms<=prev[0]||s<prev[4]||s-prev[4]>900||Math.hypot(x-prev[1],z-prev[2])>(ms-prev[0])*vmax/10+14)return false;
    const point=decode(p),where=circuitAt(point);
    if(where?.id!==id||Math.abs(alongCircuit(id,where.s,s/10))>12)return false;
    // Allow centimetre rounding at the verge and start line. Large holes,
    // or endpoints on another part of the road, must not animate a jump.
    if(!where.onRoad) {
      const ref=circuitPose(id,where.s);
      if(Math.hypot(ref.x-point.x,ref.z-point.z)>CIRCUITS[id].width/2+1.11)return false;
    }
    if(!prev||frame===trail[trail.length-1]) {
      const depth=(point.x-line.x)*Math.sin(line.yaw)+(point.z-line.z)*Math.cos(line.yaw);
      if(Math.abs(depth)>.01||Math.cos(point.yaw-line.yaw)<.099)return false;
    }
    prev=p;
  }
  return !!prev && prev[0]===Math.round(time*1000) && prev[4]===length*10;
}

export function readCircuitRecord(raw:string|null,id:CircuitId,vehicle:CircuitVehicle):CircuitRecord|null {
  if(!raw||raw.length>maxSize)return null;
  try {
    const data=JSON.parse(raw), {time,splits,trail}=data;
    if(data.v!==1||data.id!==id||data.vehicle!==vehicle||!Number.isFinite(time)||time>86400||
      !Array.isArray(splits)||splits.length!==2||!splits.every(Number.isFinite))return null;
    const [s1,s2]=CIRCUIT_SPLITS[id],vmax=circuitLimits(vehicle).maxSpeed;
    if(splits[0]<.74*s1/vmax||splits[1]-splits[0]<.74*(s2-s1)/vmax||
      time-splits[1]<.74*(CIRCUITS[id].metres-s2)/vmax)return null;
    return {time,splits,trail:validTrail(trail,id,time,vmax)?trail:[]};
  } catch { return null; }
}

export class CircuitBook {
  private readonly records=new Map<string,CircuitRecord|null>();
  private reload(id:CircuitId,vehicle:CircuitVehicle) {
    const key=circuitKey(id,vehicle);
    let record=this.records.get(key)??null, writable=false;
    try {
      const raw=window.localStorage.getItem(key), saved=readCircuitRecord(raw,id,vehicle);
      writable=raw===null||!!saved;
      if(saved&&(!record||saved.time<record.time))record=saved;
    } catch { /* Never overwrite a result we could not inspect. */ }
    this.records.set(key,record);
    return writable;
  }
  best(id:CircuitId,vehicle:CircuitVehicle,refresh=false) {
    const key=circuitKey(id,vehicle);
    if(refresh||!this.records.has(key))this.reload(id,vehicle);
    return this.records.get(key)??null;
  }
  finish(id:CircuitId,vehicle:CircuitVehicle,next:CircuitRecord) {
    const key=circuitKey(id,vehicle), writable=this.reload(id,vehicle), old=this.records.get(key);
    if(old&&old.time<=next.time)return old;
    this.records.set(key,next);
    if(!writable)return next;
    try {
      const raw=JSON.stringify({v:1,id,vehicle,...next});
      if(raw.length<=maxSize)window.localStorage.setItem(key,raw);
    } catch { /* Keep both the session best and any last durable time. */ }
    return next;
  }
}
