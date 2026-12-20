import { VILLA_STREAM as home, VILLA_STREAM_SECTIONS } from './villaStream.js';

/** One surveyed stream, ordered downstream (+X). The fine estate section is
 * also the chart origin. Negative chainages run upstream; nothing restarts at
 * a property line, a material boundary, or an aerial rendering sector. */
const clamp = (x:number,a:number,b:number) => Math.max(a,Math.min(b,x));
export const brookEase = (x:number) => { const t=clamp(x,0,1); return t*t*(3-2*t); };
export const brookMix = (a:number,b:number,t:number) => a+(b-a)*t;
const sq = (n:number) => n*n;
const first=VILLA_STREAM_SECTIONS[0]!, last=VILLA_STREAM_SECTIONS[VILLA_STREAM_SECTIONS.length-1]!;
// Valley plan surveyed in world metres [east, south, wetted half breadth NORMAL
// to the run]. Confined necks lead into wider pools; neighbouring bends do not
// all have the same radius, spacing, width, amplitude or turn direction.
// Past the flight box, both courses turn away into *opposite* distant corners.
const west = [
  // The western headwaters wind north of the new southern drives.
  [-11000,-1140,3.7],[-10100,-880,4.8],[-9400,-1230,3.2],[-8550,-1040,4.0],[-7780,-1310,5.1],[-7040,-930,3.7],
  [-6320,-1000,4.6],[-5580,-620,3.6],[-4940,-850,4.3],[-4510,-780,3.8],[-4200,-490,4.3],[-4000,-620,3.7],[-3710,-680,5.4],[-3490,-220,4.6],[-3260,-110,3.7],[-2960,-490,5.2],
  [-2720,-320,4.1],[-2480,20,3.4],[-2210,110,5.6],[-1970,-280,4.0],[-1710,-380,5.3],[-1530,-70,3.4],
  [-1300,-126,4.8],[-1070,84,3.6],[-916,28,4.1],[-805,123,3.2],[-673,191,4.0],[-548,111,2.9],
  [-487,130,3.6],[-399,91,3.1],[-344,-34,2.3],[-292,-70,3.5],[-236,-141,2.4],[-209,-139,2.9],
  [-168,-36,2.1],[-140,19,2.8],[-108,-18,1.8],[-82,-30,2.3],[-63,-43,1.65],[first.x,first.z,first.halfWidth],
] as const;
const east = [
  [last.x,last.z,last.halfWidth],[83,-52,1.75],[107,-61,2.6],[134,-67,1.85],[158,-54,2.9],[182,-67,2.15],
  [212,-126,3.6],[248,-157,2.65],[292,-146,3.1],[331,-103,2.35],[387,-70,3.9],[420,-75,2.9],
  [491,-131,4.1],[540,-146,3.1],[603,-110,4.8],[668,-119,3.35],[726,-166,4.1],[767,-172,3.45],
  [825,-253,4.3],[892,-367,3.6],[955,-394,5.1],[1012,-469,4.55],[1086,-494,3.65],[1167,-459,5.2],
  [1240,-474,4.3],[1352,-628,5.35],[1470,-647,3.9],[1590,-574,6.0],[1710,-596,4.25],[1840,-835,5.6],
  [2030,-904,4.5],[2280,-1340,6.4],[2470,-1400,4.9],[2720,-1870,5.9],[2940,-1990,4.5],[3220,-2450,6.8],
  [3480,-2565,4.5],[3790,-3020,6.1],[4050,-3180,4.8],[4320,-3615,6.8],[4570,-3695,5.4],[4800,-3840,6.4],[5240,-3650,5.1],[5810,-3730,6.9],[6420,-3340,5.2],[7140,-3450,6.1],[7980,-3020,5.4],
  [8650,-3280,7.0],[9320,-3140,5.2],[10030,-3640,6.3],[10900,-3380,5.3],[12000,-3790,7.1],[12900,-3460,5.2],[13800,-3800,5.4],
] as const;
type Knot=readonly [number,number,number];
const coreSlope = (a:typeof first,b:typeof first)=>(b.z-a.z)/(b.x-a.x);
const westSlope=coreSlope(first,VILLA_STREAM_SECTIONS[1]!),eastSlope=coreSlope(VILLA_STREAM_SECTIONS[VILLA_STREAM_SECTIONS.length-2]!,last);
function slope(knots:readonly Knot[],i:number){
  const k=knots[i]!,p=knots[Math.max(0,i-1)]!,q=knots[Math.min(knots.length-1,i+1)]!;
  if(k[0]===first.x)return westSlope;if(k[0]===last.x)return eastSlope;
  const a=(k[1]-p[1])/(k[0]-p[0]),b=(q[1]-k[1])/(q[0]-k[0]);
  // A horizontal turn at a pool head. Weighted harmonic derivatives do not
  // overshoot a neck/airfield clearance when adjacent runs differ in length.
  return i===0?b:i===knots.length-1?a:a*b<=0?0:3*(q[0]-p[0])/((2*q[0]-k[0]-p[0])/a+(q[0]+k[0]-2*p[0])/b);
}
export interface BrookStation { x:number; z:number; halfWidth:number; level:number; bar:number; depth:number; onset:number; north:number; south:number; tx:number; tz:number; arc:number }
function reach(knots:readonly Knot[]):BrookStation[]{
  const out:BrookStation[]=[];
  for(let i=1;i<knots.length;i++){
    const a=knots[i-1]!,b=knots[i]!,dx=b[0]-a[0],m=slope(knots,i-1),n=slope(knots,i),len=Math.hypot(dx,b[1]-a[1]);
    const d=Math.min(Math.abs(a[0]-first.x),Math.abs(a[0]-last.x)),pitch=1.15+Math.min(68,d*.046)+Math.min(195,Math.max(0,d-3900)*.105);
    const count=Math.max(4,Math.ceil(len/pitch));
    for(let j=i===1?0:1;j<=count;j++){
      const t=j/count,x=a[0]+dx*t,dz=b[1]-a[1],h=t*t*(3-2*t);
      const z=a[1]+dz*h+dx*t*(1-t)*(m*(1-t)-n*t);
      const dzdx=6*t*(1-t)*dz/dx+(1-4*t+3*t*t)*m+(3*t*t-2*t)*n;
      const curvature=((6-12*t)*dz/dx+(6*t-4)*m+(6*t-2)*n)/(dx*(1+dzdx*dzdx)**1.5);
      const inland=Math.max(first.x-x,x-last.x,0),onset=brookEase(inland/17),stretch=Math.hypot(1,dzdx);
      const neck=1+onset*(.075*Math.sin(x*.031+z*.009)+.044*Math.cos(z*.042-x*.013));
      const h0=brookMix(a[2],b[2],h)*brookMix(1,stretch,onset)*neck;
      // Bar points to the inside of a bend; the thread of deeper, faster water
      // and the short cut bank sit against its outside. A small straight-reach
      // bias prevents alternation at a mathematically perfect inflection.
      const bar=onset*Math.tanh(curvature*(18+.025*Math.min(1300,inland))+.28*Math.sin(x*.023));
      const depth=brookMix(home.waterY-home.bedY,.32+.19*(.5+.5*Math.cos(.027*x+.008*z))+.11*Math.abs(bar),onset);
      // Longitudinal grade fades to zero at both ends of the original flat reach.
      const drainage=inland-17*(-Math.expm1(-inland/17));
      const drop=(x>last.x ? -1:1)*(x>last.x?.00235:.0028)*2100*(-Math.expm1(-drainage/2100));
      const breadth=(side:number)=>brookMix(home.bankWidth,(1.55+.28*h0/stretch+(.46+.43*Math.sin(.039*x+side))+(1+side*bar)**2*1.25)*stretch,onset);
      out.push({x,z,halfWidth:h0,level:home.waterY+drop,bar,depth,onset,north:breadth(-1),south:breadth(1),tx:1/stretch,tz:dzdx/stretch,arc:0});
    }
  }
  return out;
}
const upper=reach(west),lower=reach(east);
const core:BrookStation[]=VILLA_STREAM_SECTIONS.map((s,i,rows)=>{
  const dzdx=coreSlope(rows[Math.max(0,i-1)]!,rows[Math.min(rows.length-1,i+1)]!),len=Math.hypot(1,dzdx);
  return {...s,level:home.waterY,bar:0,depth:home.waterY-home.bedY,onset:0,north:home.bankWidth,south:home.bankWidth,tx:1/len,tz:dzdx/len,arc:0};
});
/** Exact project-wide material coordinates, bit-identical at duplicated sector faces. */
export const VILLA_BROOK_STATIONS:readonly BrookStation[]=[...upper.slice(0,-1),...core,...lower.slice(1)];
const origin=upper.length-1,end=origin+core.length-1;
for(let i=origin-1;i>=0;i--){const s=VILLA_BROOK_STATIONS[i]!,a=VILLA_BROOK_STATIONS[i+1]!;s.arc=a.arc-Math.hypot(s.x-a.x,s.z-a.z);}
for(let i=origin+1;i<VILLA_BROOK_STATIONS.length;i++){const s=VILLA_BROOK_STATIONS[i]!,a=VILLA_BROOK_STATIONS[i-1]!;s.arc=a.arc+Math.hypot(s.x-a.x,s.z-a.z);}
export const VILLA_BROOK_HOME={start:origin,end};
export function brookIndex(x:number){
  const rows=VILLA_BROOK_STATIONS;let lo=0,hi=rows.length-2;
  while(lo<hi){const m=(lo+hi)>>>1;if(x>rows[m+1]!.x)lo=m+1;else hi=m;}return lo;
}
export const brookRim=(s:BrookStation,side:number)=>s.z+side*(s.halfWidth+(side<0?s.north:s.south));
/** Positive METRES to the nearest dry bank rim, negative in its drainage strip.
 * This is a plan distance to the actual segmented edges (not |z-centreline|,
 * which overstates clearance on a diagonal). For field placement allow room
 * for the whole crown/footprint beyond the returned margin. */
export function villaBrookBankClearance(x:number,z:number):number{
  if(!Number.isFinite(x)||!Number.isFinite(z))return Infinity;
  const rows=VILLA_BROOK_STATIONS,k=brookIndex(x),s=rows[k]!,next=rows[k+1]!,t=clamp((x-s.x)/(next.x-s.x),0,1);
  const inside=x>=rows[0]!.x&&x<=rows[rows.length-1]!.x&&z>=brookMix(brookRim(s,-1),brookRim(next,-1),t)&&z<=brookMix(brookRim(s,1),brookRim(next,1),t);
  let best=Infinity;
  const check=(i:number)=>{const a=rows[i]!,b=rows[i+1]!,dx=b.x-a.x;
    for(const side of [-1,1]){const az=brookRim(a,side),dz=brookRim(b,side)-az,v=clamp(((x-a.x)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
      best=Math.min(best,sq(x-a.x-v*dx)+sq(z-az-v*dz));}};
  check(k);for(let i=k-1;i>=0&&sq(x-rows[i+1]!.x)<best;i--)check(i);
  for(let i=k+1;i+1<rows.length&&sq(rows[i]!.x-x)<best;i++)check(i);
  return Math.sqrt(best)*(inside?-1:1);
}
/** Curved gravel/silt transect. Its first/last rows (dry grass banks) and the
 * two water edges are shared vertices with the adjoining pasture/water mesh.
 * The two junction transects reproduce all eleven original bed coordinates. */
export function brookBedSection(s:BrookStation){
  const {x,z,halfWidth:w,level:y,bar,depth,onset}=s;
  const row=(dz:number,dy:number)=>({x,z:z+dz,y:y+dy});
  const bank=(side:-1|1)=>{const b=side<0?s.north:s.south,cut=(1-side*bar)/2;
    const top=brookMix(.12,.34+.54*cut+.12*Math.sin(.016*x+side),onset);
    return [row(side*(w+b),top),row(side*(w+b*(.9/1.4)),top*brookMix(.095/.12,.63+.14*cut,onset)),
      row(side*(w+b*(.4/1.4)),top*brookMix(.055/.12,.18+.18*cut,onset)),row(side*w,0),
      row(side*w*(.72-.12*side*bar),-depth*brookMix(.3/.38,.56+.29*cut,onset))];};
  return [...bank(-1),row(-.32*w*bar,-depth),...bank(1).reverse()];
}
// Rounded envelopes are for eroding the UNDERLYING coarse grass only. The
// exact bed, banks, material chart and field clearance never use these boxes.
const catchments:{x0:number;x1:number;z0:number;z1:number;floor:number}[]=[];
for(let i=0;i+1<VILLA_BROOK_STATIONS.length;){
  const p=VILLA_BROOK_STATIONS[i]!,h={x0:p.x,x1:p.x,z0:Infinity,z1:-Infinity,floor:Infinity};
  do {const s=VILLA_BROOK_STATIONS[i]!;h.x1=s.x;h.z0=Math.min(h.z0,brookRim(s,-1));h.z1=Math.max(h.z1,brookRim(s,1));h.floor=Math.min(h.floor,s.level-s.depth-.36);if(s.x-p.x>=12||i===VILLA_BROOK_STATIONS.length-1)break;i++;}while(true);
  catchments.push(h);
}
/** For each grass vertex include all cells using it. If a triangle straddles
 * the channel, ALL THREE vertices are therefore below the actual sediment,
 * even on the 460 m distant grid. A shallow graded cut continues into both
 * sides of the original folds. Unaffected distant land keeps its exact value. */
export function excavateBrookValley(raw:number,x0:number,x1:number,z0:number,z1:number){
  let cap=raw+4;
  for(const h of catchments){const dx=Math.max(0,x0-h.x1,h.x0-x1),dz=Math.max(0,z0-h.z1,h.z0-z1);
    if(dx+dz>(cap-h.floor+6)*5)continue;
    const d=Math.hypot(dx,dz),ceiling=h.floor+.60*d*d/(d+9);if(ceiling<cap)cap=ceiling;
  }
  const rounding=Math.max(0,1-Math.abs(raw-cap)/3.2);return Math.min(raw,cap)-.8*rounding*rounding;
}
