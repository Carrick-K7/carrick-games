import { VILLA_AIRPORT_ROAD_WIDTH, VILLA_AIRPORT_SHOULDER } from './villaAirportApproachLayout.js';
import { VILLA_SCENIC_ROAD } from './villaDriving.js';
import { VILLA_SOUTH_ROAD_SAMPLES, villaRoadCrossSection } from './villaDrivingCourse.js';
import { VILLA_SOUTH_GATE as gate } from './villaSouthGateLayout.js';

export type VillaPavingRow = { half:number; point:(offset:number)=>{x:number;z:number} };
export const VILLA_AIRPORT_THROAT_END = 160;
const smooth = (n:number) => { const t=Math.max(0,Math.min(1,n));return t*t*(3-2*t); };
const mix = (a:number,b:number,t:number) => a+(b-a)*t;
function mouthRows(): VillaPavingRow[] {
  // Intersect each meridian with the original loop's ACTUAL southern seal. A
  // fan of turning fillets closes the T without a gravel stripe through it.
  const rim=VILLA_SOUTH_ROAD_SAMPLES.flatMap((p,i)=>p.z>139?[villaRoadCrossSection(VILLA_SOUTH_ROAD_SAMPLES,i,VILLA_SCENIC_ROAD.width).reduce((a,b)=>a.z>b.z?a:b)]:[]);
  const rimZ=(x:number)=>{let z=-Infinity;for(let i=1;i<rim.length;i++){const a=rim[i-1]!,b=rim[i]!;
    if(x>=Math.min(a.x,b.x)&&x<=Math.max(a.x,b.x)&&a.x!==b.x)z=Math.max(z,mix(a.z,b.z,(x-a.x)/(b.x-a.x)));}return z;};
  return Array.from({length:11},(_,i)=>{const t=i/10,half=VILLA_AIRPORT_ROAD_WIDTH/2+6*(1-t)**2;
    return {half,point:(d:number)=>{const x=gate.x+d,lap=smooth((Math.abs(d)-half)/VILLA_AIRPORT_SHOULDER);
      return {x,z:mix(rimZ(x)-.65+1.08*lap,VILLA_AIRPORT_THROAT_END,t*t)};}};});
}
export const VILLA_AIRPORT_MOUTH: readonly VillaPavingRow[] = mouthRows();
const rows=VILLA_AIRPORT_MOUTH, half=VILLA_AIRPORT_ROAD_WIDTH/2, shoulder=VILLA_AIRPORT_SHOULDER;
const outer=[...rows.map(r=>r.point(-r.half-shoulder)),{x:gate.x-half-shoulder,z:gate.z},{x:gate.x+half+shoulder,z:gate.z},
  ...rows.map(r=>r.point(r.half+shoulder)).reverse(),...Array.from({length:11},(_,i)=>rows[0]!.point(rows[0]!.half*(1-i/5)))];
/** Static planting mask only. Exactly the flared shoulder/old seal union, plus
 * blade reach; no rectangle of spare mown lawn beside the gate. */
export function villaAirportMouthExcludesPlant(x:number,z:number):boolean {
  const reach=.16;
  if (z<147 || z>gate.z+reach || Math.abs(x-gate.x)>rows[0]!.half+shoulder+reach)return false;
  let inside=false;
  for(let i=0,j=outer.length-1;i<outer.length;j=i++){
    const a=outer[j]!,b=outer[i]!,dx=b.x-a.x,dz=b.z-a.z;
    if((a.z>z)!==(b.z>z)&&x<a.x+(z-a.z)*dx/dz)inside=!inside;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
    if((x-a.x-t*dx)**2+(z-a.z-t*dz)**2<=reach*reach)return true;
  }
  return inside;
}
