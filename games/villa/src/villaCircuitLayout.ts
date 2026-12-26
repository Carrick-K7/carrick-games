import { VILLA_CIRCUITS, type SurveyPoint } from './villaSouth.js';
import type { VillaRoadVehicle } from './villaFleet.js';

export type CircuitId = 'shanghai' | 'nordschleife';
export type CircuitVehicle = VillaRoadVehicle | 'scooter';
export interface CircuitPose extends SurveyPoint {
  yaw: number;
  speed?: number;
  distance?: number;
  bank?: number;
}
export interface CircuitLocation {
  id: CircuitId;
  s: number;
  lateral: number;
  yaw: number;
  onRoad: boolean;
}

const course = <T extends CircuitId>(id: T) => ({ ...VILLA_CIRCUITS.find(c=>c.id===id)!, id });
export const CIRCUITS = { shanghai: course('shanghai'), nordschleife: course('nordschleife') };
/** Game timing lines, placed on straights clear of both hairpins and the
 * access cuts. Distances use the same plan calibration as southSigns. */
export const CIRCUIT_SPLITS = { shanghai: [1700,3300], nordschleife: [7120,14000] } as const;

type Segment = {
  id: CircuitId; p: SurveyPoint; s: number; length: number; dx: number; dz: number; yaw: number;
};
const tile = (x: number) => Math.floor(x/48);
const index = new Map<number,Segment[]>();
const key = (i:number,j:number) => i*4096+j;

function build(id: CircuitId) {
  const {route,width}=CIRCUITS[id], pad=width/2+8;
  let s=0;
  return route.slice(1).map((q,i)=>{
    const p=route[i], length=Math.hypot(q.x-p.x,q.z-p.z);
    const dx=(q.x-p.x)/length, dz=(q.z-p.z)/length;
    const leg={id,p,s,length,dx,dz,yaw:Math.atan2(dx,dz)};
    s+=length;
    for(let a=tile(Math.min(p.x,q.x)-pad);a<=tile(Math.max(p.x,q.x)+pad);a++)
      for(let b=tile(Math.min(p.z,q.z)-pad);b<=tile(Math.max(p.z,q.z)+pad);b++) {
        const k=key(a,b), list=index.get(k);
        if(list)list.push(leg); else index.set(k,[leg]);
      }
    return leg;
  });
}
const legs = {shanghai:build('shanghai'),nordschleife:build('nordschleife')};

/** Zero is the centre of the chequered line. Negative positions wrap
 * around to the run-up. Yaw follows the vehicle's local +Z axis. */
export function circuitPose(id:CircuitId, metres:number) {
  const list=legs[id], length=CIRCUITS[id].metres;
  const s=metres>=0&&metres<length?metres:((metres%length)+length)%length;
  let lo=0, hi=list.length;
  while(lo+1<hi) {
    const mid=(lo+hi)>>1;
    if(list[mid].s>s)hi=mid; else lo=mid;
  }
  const {p,dx,dz,s:start,yaw}=list[lo];
  return { x:p.x+dx*(s-start), z:p.z+dz*(s-start), yaw };
}

/** Project onto the actual finite segments. Some SVG stations are more
 * than 600 metres apart. Approaches are deliberately absent from this index.
 * Lateral is signed in the car's local +X direction. */
/** Both circuits finish on a slight change in heading. A grid spot 45 m
 * before the line follows the chord to the first straight, so a standing
 * start can clear the gates without immediately countersteering. */
export function circuitGrid(id:CircuitId) {
  const p=circuitPose(id,-45),ahead=circuitPose(id,20);
  return {...p,yaw:Math.atan2(ahead.x-p.x,ahead.z-p.z)};
}

export function circuitAt(p: SurveyPoint): CircuitLocation|null {
  const candidates=index.get(key(tile(p.x),tile(p.z)));
  if(!candidates)return null;
  let best:Segment|undefined, nearest=Infinity, along=0, lateral=0;
  for(const seg of candidates) {
    const x=p.x-seg.p.x,z=p.z-seg.p.z;
    const t=Math.max(0,Math.min(seg.length,x*seg.dx+z*seg.dz));
    const d2=(x-seg.dx*t)**2+(z-seg.dz*t)**2;
    if(d2<nearest) {
      best=seg; nearest=d2; along=t;
      lateral=x*seg.dz-z*seg.dx;
    }
  }
  if(!best)return null;
  const {id,yaw}=best, {width,metres}=CIRCUITS[id];
  if(nearest>(width/2+8)**2)return null;
  const distance=best.s+along;
  return {id,s:distance>=metres-1e-7?0:distance,lateral,yaw,onRoad:nearest<=(width/2+1.1)**2};
}

export function alongCircuit(id:CircuitId,a:number,b:number) {
  const m=CIRCUITS[id].metres, d=b-a;
  return d>m/2 ? d-m : d< -m/2 ? d+m : d;
}

export function circuitMix(a: CircuitPose, b: CircuitPose, f: number) {
  const turn=b.yaw-a.yaw;
  return { x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,
    yaw:a.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*f,
    bank:(a.bank??0)+((b.bank??0)-(a.bank??0))*f };
}
