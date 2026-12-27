import { alongCircuit, CIRCUITS, CIRCUIT_SPLITS, circuitAt, circuitMix, circuitPose,
  type CircuitId, type CircuitPose, type CircuitVehicle } from './villaCircuitLayout.js';
import { CircuitBook, CircuitRecorder, circuitLimits, ghostDelta, ghostPose, ghostPreference,
  type CircuitResult, type CircuitRecord } from './villaCircuitRecords.js';

export { CIRCUITS, CIRCUIT_SPLITS, circuitAt, circuitPose, circuitGrid } from './villaCircuitLayout.js';
export type { CircuitId, CircuitVehicle, CircuitPose, CircuitLocation } from './villaCircuitLayout.js';
export type { CircuitResult } from './villaCircuitRecords.js';
export type CircuitEvent = 'start'|'split'|'finish'|'best'|'invalid'|null;
export interface CircuitTrial {
  id: CircuitId|null;
  vehicle: CircuitVehicle|null;
  phase: 'idle'|'ready'|'running'|'invalid';
  reason: 'wrong-way'|'off-track'|'shortcut'|null;
  elapsed: number;
  /** Metres from the chequered line. Splits are cumulative seconds. */
  progress: number;
  splits: number[];
  best: CircuitResult|null;
  last: CircuitResult|null;
  /** Seconds behind the personal record at this position. */
  delta: number|null;
  ghost: boolean;
  laps: number;
}

interface Run {
  book: CircuitBook;
  previous?: CircuitPose;
  trace?: CircuitRecorder;
  best?: CircuitRecord|null;
  high: number;
  signed: number;
}
// Keep the recorder out of the HUD, snapshots and serialized game state.
const runs=new WeakMap<CircuitTrial,Run>();
function run(t:CircuitTrial) {
  let r=runs.get(t);
  if(!r) { r={book:new CircuitBook(),high:0,signed:0}; runs.set(t,r); }
  return r;
}
function result(record:CircuitResult|null):CircuitResult|null {
  return record ? {time:record.time,splits:[...record.splits]} : null;
}
export function createCircuitTrial():CircuitTrial {
  return {id:null,vehicle:null,phase:'idle',reason:null,elapsed:0,progress:0,splits:[],
    best:null,last:null,delta:null,ghost:ghostPreference(),laps:0};
}
export function circuitBest(t:CircuitTrial,id:CircuitId,vehicle:CircuitVehicle) {
  return result(run(t).book.best(id,vehicle));
}
export function setCircuitGhost(t:CircuitTrial,on:boolean) { t.ghost=ghostPreference(on); }

export function cancelCircuit(t:CircuitTrial) {
  t.id=null; t.vehicle=null; t.phase='idle'; t.reason=null;
  t.elapsed=t.progress=t.laps=0; t.splits=[]; t.best=t.last=null; t.delta=null;
  const r=run(t);
  r.trace=r.previous=r.best=undefined; r.high=r.signed=0;
}
export function armCircuit(t:CircuitTrial,id:CircuitId,vehicle:CircuitVehicle) {
  cancelCircuit(t);
  t.id=id; t.vehicle=vehicle; t.phase='ready';
  const r=run(t);
  r.best=r.book.best(id,vehicle,true);
  t.best=result(r.best);
}
export function circuitGhostAt(t:CircuitTrial,elapsed=t.elapsed) {
  if(!t.ghost||t.phase!=='running')return null;
  const best=run(t).best;
  return best?ghostPose(best.trail,elapsed):null;
}

function lines(id:CircuitId) {
  return [0,...CIRCUIT_SPLITS[id]].map(s=>{
    const p=circuitPose(id,s);
    return {...p,s,dx:Math.sin(p.yaw),dz:Math.cos(p.yaw)};
  });
}
const gates={shanghai:lines('shanghai'),nordschleife:lines('nordschleife')};

/** Physical finite lines with the exact normal of the painted grid. Avoid
 * scoring a crossing of an infinite extension on a different straight. */
function crossing(id:CircuitId,index:number,from:CircuitPose,to:CircuitPose) {
  const g=gates[id][index];
  const a=(from.x-g.x)*g.dx+(from.z-g.z)*g.dz;
  const b=(to.x-g.x)*g.dx+(to.z-g.z)*g.dz;
  if((a<0)===(b<0)||Math.abs(b-a)<1e-10)return;
  const f=a/(a-b), point=circuitMix(from,to,f);
  if(Math.abs((point.x-g.x)*g.dz-(point.z-g.z)*g.dx)>CIRCUITS[id].width/2+1.1)return;
  const forward=b>a&&Math.cos(point.yaw-g.yaw)>.1;
  return {point,forward,f};
}

function invalidate(t:CircuitTrial,reason:NonNullable<CircuitTrial['reason']>):CircuitEvent {
  const r=run(t);
  r.trace=undefined; r.high=r.signed=0;
  t.phase='invalid'; t.reason=reason; t.delta=null;
  return 'invalid';
}
const distance=(a:CircuitPose,b:CircuitPose)=>Math.hypot(b.x-a.x,b.z-a.z);
const finite=(p:CircuitPose)=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isFinite(p.yaw)
  &&Number.isFinite(p.bank??0)&&Number.isFinite(p.speed??0)&&Number.isFinite(p.distance??0);
const seconds=(time:number)=>Math.round(time*1000)/1000;

/** Call with the actual chassis centre immediately before and after one manual
 * physics step. No wall clock, background interval or input prediction. */
export function advanceCircuit(t:CircuitTrial,vehicle:CircuitVehicle,before:CircuitPose,after:CircuitPose,dt:number):CircuitEvent {
  if(!Number.isFinite(dt)||dt<=0)return null;
  if(t.vehicle&&t.vehicle!==vehicle)cancelCircuit(t);
  if(!finite(before)||!finite(after))return t.phase==='running'?invalidate(t,'shortcut'):null;
  const end=circuitAt(after);
  if(t.id&&end?.id!==t.id&&t.phase!=='running')cancelCircuit(t);
  if(!t.id) {
    if(!end?.onRoad)return null;
    armCircuit(t,end.id,vehicle);
  }
  const id=t.id!, r=run(t), active=t.phase==='running', length=CIRCUITS[id].metres;
  const start=circuitAt(before), moved=distance(before,after);
  const maxStep=circuitLimits(vehicle).maxSpeed*Math.min(dt,.25)+.025;
  const odo=after.distance!==undefined&&before.distance!==undefined?after.distance-before.distance:moved;
  const jumped=moved>maxStep||odo+.025<moved||odo>maxStep||
    (active&&r.previous&&distance(before,r.previous)>.01);
  r.previous={x:after.x,z:after.z,yaw:after.yaw};
  if(jumped)return active?invalidate(t,'shortcut'):null;
  if(!end?.onRoad||!start?.onRoad||end.id!==id||start.id!==id) {
    if(active)return invalidate(t,'off-track');
    r.signed=r.high=0;
    return null;
  }

  // A fast approach can traverse several metres in a single frame. Sweep
  // across the kerb at metre spacing, including the unguarded access turn.
  const count=Math.max(1,Math.ceil(moved));
  let s=start.s;
  for(let j=1;j<=count;j++) {
    const q=j===count ? end : circuitAt({x:before.x+(after.x-before.x)*j/count,z:before.z+(after.z-before.z)*j/count});
    if(!q?.onRoad||q.id!==id)return active?invalidate(t,'off-track'):null;
    const ds=alongCircuit(id,s,q.s);
    if(Math.abs(ds)>10)return active?invalidate(t,'shortcut'):null;
    r.signed+=ds;
    r.high=Math.max(r.high,r.signed);
    s=q.s;
  }
  const line=crossing(id,0,before,after);
  if(!active)t.progress=end.s;
  if(line&&!line.forward||r.high-r.signed>5) {
    if(t.phase!=='invalid')return invalidate(t,'wrong-way');
    r.signed=r.high=0;
    return null;
  }

  let event:CircuitEvent=null;
  if(line?.forward) {
    if(active) {
      // Both timed gates AND a complete continuous traversal are required.
      if(t.splits.length!==2||r.signed<length-12||!r.trace)return invalidate(t,'shortcut');
      const time=seconds(t.elapsed+dt*line.f);
      r.trace.sample(line.point,time,length,true);
      const finished={time,splits:[...t.splits],trail:r.trace.trail};
      r.best=r.book.finish(id,vehicle,finished);
      t.best=result(r.best); t.last=result(finished); t.laps++;
      event=r.best===finished?'best':'finish';
    } else event='start';
    // The remainder of this same step belongs to the next lap.
    t.phase='running'; t.reason=null; t.splits=[];
    t.elapsed=dt*(1-line.f);
    r.high=r.signed=Math.max(0,alongCircuit(id,0,end.s));
    r.trace=new CircuitRecorder();
    r.trace.sample(line.point,0,0);
  } else if(active) {
    if(t.splits.length<2) {
      const next=t.splits.length+1, gate=gates[id][next];
      const split=crossing(id,next,before,after);
      if(split?.forward&&Math.abs(r.signed-gate.s)<=maxStep+9) {
        t.splits.push(seconds(t.elapsed+dt*split.f)); event='split';
      } else if(r.signed>gate.s+12)return invalidate(t,'shortcut');
    }
    t.elapsed+=dt;
  }
  if(t.phase==='running') {
    t.progress=Math.max(0,Math.min(length,r.signed));
    r.trace!.sample(after,t.elapsed,Math.min(length,r.high));
    t.delta=r.best ? ghostDelta(r.best.trail,t.elapsed,t.progress) : null;
  }
  return event;
}
