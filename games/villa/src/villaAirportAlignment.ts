/** Pure survey, also read directly by the game's Node art study. No renderer,
 * vehicle-controller state or test-only telemetry is involved. */
type Point={x:number;z:number};
export interface VillaApproachStation extends Point {s:number;nx:number;nz:number;half:number}
export const VILLA_AIRPORT_ROAD_WIDTH=10.2;
export const villaApproachOffset=(p:VillaApproachStation,offset:number):Point=>({x:p.x+p.nx*offset,z:p.z+p.nz*offset});
export function surveyVillaAirportAlignment(gate:Point,head:Point & {radius:number}):VillaApproachStation[]{
  const points:Point[]=[{x:gate.x,z:150.77881}];
  function line(b:Point){
    const a=points[points.length-1]!,steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/2);
    for(let i=1;i<=steps;i++)points.push({x:a.x+(b.x-a.x)*i/steps,z:a.z+(b.z-a.z)*i/steps});
  }
  function bend(b:Point,c:Point,d:Point,steps:number){
    const a=points[points.length-1]!;
    for(let i=1;i<=steps;i++){
      const t=i/steps,u=1-t;
      const cubic=(k:'x'|'z')=>u**3*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t**3*d[k];
      points.push({x:cubic('x'),z:cubic('z')});
    }
  }
  line({x:gate.x,z:160});line(gate);line({x:gate.x,z:166});
  bend({x:14,z:184},{x:30,z:195},{x:53,z:195},32);
  // Shared tangent directions through two open vales and a north-facing arrival.
  bend({x:124,z:195},{x:217,z:156},{x:297,z:171},34);
  bend({x:393,z:189},{x:469,z:239},{x:552,z:221},35);
  bend({x:635,z:203},{x:727,z:152},{x:822,z:169},37);
  bend({x:869.5,z:177.5},{x:908,z:181},{x:940,z:177},16);
  bend({x:980,z:172},{x:head.x,z:155},{x:head.x,z:124},23);
  line({x:head.x,z:97});line(head);
  let s=0;const half=VILLA_AIRPORT_ROAD_WIDTH/2;
  return points.map((p,i)=>{
    const a=points[Math.max(0,i-1)]!,b=points[Math.min(points.length-1,i+1)]!;
    s+=Math.hypot(p.x-a.x,p.z-a.z);const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),t=Math.max(0,Math.min(1,(97-p.z)/(97-head.z)));
    return {...p,s,nx:dz/len,nz:-dx/len,half:half+(head.radius-half)*t*t*(3-2*t)};
  });
}
