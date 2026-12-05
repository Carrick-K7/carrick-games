import type { VillaDrivingPose } from './villaDriving.js';

/** Distances throughout the navigator are metres along a particular directed
 * ribbon. Coincident positions on another lane/lap do not advance this cursor. */
export interface RoadPoint { x: number; z: number }
export type RoadDirection = 1 | -1;
export const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(b.x - a.x, b.z - a.z);
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const reverse = <T>(a: readonly T[]): T[] => a.slice().reverse();
const mix = (a: RoadPoint, b: RoadPoint, t: number) => ({ x: a.x + (b.x-a.x)*t, z: a.z + (b.z-a.z)*t });
export function cubic(a: RoadPoint, b: RoadPoint, c: RoadPoint, d: RoadPoint): RoadPoint[] {
  const n = Math.max(2, Math.ceil((distance(a,b)+distance(b,c)+distance(c,d))/.7));
  return Array.from({length: n+1}, (_,i) => {
    const t = i/n, u = 1-t;
    return {x: u**3*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t**3*d.x, z: u**3*a.z+3*u*u*t*b.z+3*u*t*t*c.z+t**3*d.z};
  });
}
export function link(a: VillaDrivingPose, b: VillaDrivingPose, fromHandle: number, toHandle: number) {
  return cubic(a, {x:a.x+fromHandle*Math.sin(a.yaw),z:a.z+fromHandle*Math.cos(a.yaw)},
    {x:b.x-toHandle*Math.sin(b.yaw),z:b.z-toHandle*Math.cos(b.yaw)}, b);
}
/** Fillet only the few corners of the surveyed access ribbons. Long straight
 * runs and the bay doorway remain straight; this does not smooth the whole map. */
export function rounded(waypoints: readonly RoadPoint[], radius: number): RoadPoint[] {
  const out=[waypoints[0]!];
  for(let i=1;i+1<waypoints.length;i++) {
    const a=waypoints[i-1]!, b=waypoints[i]!, c=waypoints[i+1]!, ab=distance(a,b), bc=distance(b,c);
    const turn=Math.abs(angleDelta(Math.atan2(c.x-b.x,c.z-b.z),Math.atan2(b.x-a.x,b.z-a.z)));
    const trim=Math.min(.47*ab,.47*bc,radius*Math.tan(turn/2));
    if(trim<.08) {out.push(b);continue;}
    const p=mix(b,a,trim/ab), q=mix(b,c,trim/bc);
    const control=4/3*Math.tan(turn/4)/Math.tan(turn/2);
    out.push(...cubic(p,mix(p,b,control),mix(q,b,control),q));
  }
  out.push(waypoints[waypoints.length-1]!);return out;
}

export interface Projection extends VillaDrivingPose { s: number; gap: number }
export class RoadPath {
  readonly points: RoadPoint[] = [];
  readonly chain: number[] = [];
  readonly length: number;
  constructor(points: readonly RoadPoint[]) {
    let sum=0;
    for(const p of points) {
      const last=this.points[this.points.length-1], d=last ? distance(last,p) : 0;
      if(last && d<.001) continue;
      sum+=d;this.points.push(p);this.chain.push(sum);
    }
    this.length=sum;
  }
  index(s: number): number {
    let lo=0,hi=this.chain.length-1;
    while(lo+1<hi) {const mid=(lo+hi)>>>1;if(this.chain[mid]!<=s)lo=mid;else hi=mid;}
    return lo;
  }
  at(s: number, direction: RoadDirection=1): VillaDrivingPose {
    s=clamp(s,0,this.length);
    const i=this.index(s), a=this.points[i]!, b=this.points[i+1]!, t=(s-this.chain[i]!)/(this.chain[i+1]!-this.chain[i]!);
    return {...mix(a,b,t),yaw:Math.atan2(direction*(b.x-a.x),direction*(b.z-a.z))};
  }
  project(p: RoadPoint, lo=0, hi=this.length): Projection {
    lo=clamp(lo,0,this.length);hi=clamp(hi,lo,this.length);
    let s=lo,gap2=Infinity;
    for(let i=this.index(lo),end=this.index(hi);i<=end;i++) {
      const a=this.points[i]!,b=this.points[i+1]!,dx=b.x-a.x,dz=b.z-a.z,n=this.chain[i+1]!-this.chain[i]!;
      const along=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/n,Math.max(0,lo-this.chain[i]!),Math.min(n,hi-this.chain[i]!));
      const d=(p.x-a.x-dx*along/n)**2+(p.z-a.z-dz*along/n)**2;
      if(d<gap2) {gap2=d;s=this.chain[i]!+along;}
    }
    return {...this.at(s),s,gap:Math.sqrt(gap2)};
  }
  slice(from: number, to: number): RoadPoint[] {
    if(from>to) return reverse(this.slice(to,from));
    const out:RoadPoint[]=[this.at(from)];
    for(let i=this.index(from)+1;i<this.points.length && this.chain[i]!<to-.001;i++) out.push(this.points[i]!);
    out.push(this.at(to));return out;
  }
}

export interface RoadSection { points: RoadPoint[]; pace: number }
export interface RoadLeg { path: RoadPath; limits: number[]; direction: RoadDirection; shunt?: {steer:number; endYaw:number; radius:number} }
/** Resample the selected finite trip once. The speed envelope sees both the
 * curve itself and the brake distance before it, including the final stop. */
export function makeLeg(sections: RoadSection[], direction: RoadDirection): RoadLeg {
  const points:RoadPoint[]=[], limits:number[]=[];
  for(const section of sections) for(const p of section.points) {
    const prev=points[points.length-1],d=prev?distance(prev,p):0;
    if(!prev) {points.push(p);limits.push(section.pace);continue;}
    if(d<.001) {limits[limits.length-1]=Math.min(limits[limits.length-1]!,section.pace);continue;}
    const count=Math.ceil(d/1.25);
    for(let i=1;i<=count;i++){points.push(mix(prev,p,i/count));limits.push(section.pace);}
  }
  const path=new RoadPath(points);
  for(let i=1;i+1<points.length;i++) {
    const s=path.chain[i]!,a=path.at(s-1.6),b=path.at(s+1.6);
    const k=Math.abs(angleDelta(b.yaw,a.yaw))/Math.min(3.2,s+1.6,path.length-s+1.6);
    if(k>.001) limits[i]=Math.min(limits[i]!,Math.sqrt(2.4/k));
  }
  limits[limits.length-1]=0;
  for(let i=limits.length-2;i>=0;i--) limits[i]=Math.min(limits[i]!,Math.sqrt(limits[i+1]!**2+2*2.4*(path.chain[i+1]!-path.chain[i]!)));
  return {path,limits,direction};
}
