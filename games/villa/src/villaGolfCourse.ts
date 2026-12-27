import { GOLF_GROVES } from './villaGolfGroveLayout.js';
import { southHeight, VILLA_GOLF, type SurveyPoint } from './villaSouth.js';

/** The survey and the meshes use metres. Local +Z runs from tee to cup.
 * When facing +Z in Three, positive local X is the player's left. */
export type GolfHole = (typeof VILLA_GOLF)[number];
export type GolfLie = 'tee'|'fairway'|'rough'|'fringe'|'green'|'sand'|'water';
export interface GolfOval extends SurveyPoint { rx:number; rz:number }
export const GOLF_CUP = .054;
export const GOLF_RADIUS = .02135;
export const GOLF_TURF = {rough:-.043, tee:.02, fairway:.012, sand:.022, water:.021, fringe:.031, green:.037};
export const GOLF_BOUNDS = {left:127,right:1476,near:588,far:1662};
const axis = (h:GolfHole)=>({ x:(h.green.x-h.tee.x)/h.metres, z:(h.green.z-h.tee.z)/h.metres });

export function golfPoint(h:GolfHole,x:number,z:number):SurveyPoint{
  const a=axis(h);
  return { x:h.tee.x + a.z*x + a.x*z, z:h.tee.z - a.x*x + a.z*z };
}
export function golfLocal(h:GolfHole,p:SurveyPoint){
  const a=axis(h), x=p.x-h.tee.x, z=p.z-h.tee.z;
  return { x:x*a.z-z*a.x, z:x*a.x+z*a.z };
}
export function golfStripe(t:number) {
  const v=Math.min(1,Math.max(0,(t-.07)/.92));
  return {x:9*Math.sin(t*Math.PI*2),width:13+7*Math.sqrt(Math.sin(v*Math.PI))+2*Math.cos(10*t)};
}
export function golfWater(h:GolfHole){ return h.number%3===2?{x:-27,z:.54*h.metres,rx:11,rz:44}:null; }
export function golfSand(h:GolfHole){
  return [-1,1].map(side=>({x:17*side,z:h.metres-18+side*8,rx:7,rz:11}));
}
/** The two loops use cardinal bearings. Rotate both the centre and
 * the axes of every ellipse, including the holes across the ends. */
function world(h:GolfHole,o:GolfOval):GolfOval{
  return {...golfPoint(h,o.x,o.z),...(Math.abs(axis(h).x)>.5?{rx:o.rz,rz:o.rx}:{rx:o.rx,rz:o.rz})};
}
export const GOLF_FIELDS=VILLA_GOLF.map(h=>{
  const a=axis(h), w=golfWater(h);
  return {
    hole:h, axis:a, tee:world(h,{x:0,z:0,rx:7,rz:6}),
    green:world(h,{x:0,z:h.metres,rx:13,rz:14}),
    fringe:world(h,{x:0,z:h.metres,rx:16,rz:17}),
    sand:golfSand(h).map(o=>world(h,o)), water:w&&world(h,w),
    markers:[golfPoint(h,-3,0),golfPoint(h,3,0),golfPoint(h,-6,0)],
    minX:Math.min(h.tee.x,h.green.x)-47,maxX:Math.max(h.tee.x,h.green.x)+47,
    minZ:Math.min(h.tee.z,h.green.z)-47,maxZ:Math.max(h.tee.z,h.green.z)+47,
  };
});
export const GOLF_PONDS=GOLF_FIELDS.flatMap(f=>f.water?[f.water]:[]);
const offLimits=[...GOLF_PONDS,...GOLF_GROVES];
export const GOLF_SAND=GOLF_FIELDS.flatMap(f=>f.sand);
/** Keep both outer shelter belts clear of the eighth and seventeenth
 * landing zones. The exact same trees also stop a ball or a vehicle. */
export const GOLF_TREES=[158,790,1430].map(base=>Array.from({length:70},(_,i)=>{
  const x=base-2.6*Math.sin(i*137.4),z=620+14*(i+.35);
  const scale=.9+.18*Math.sin((x*.73-z*.39)*3);
  return {x,z,rx:.38*scale,rz:.38*scale,height:(i%5===1?15:12)*scale,crown:(i%5===1?2.6:4.3)*scale};
}));
export type GolfTree=typeof GOLF_TREES[number][number];
export function golfTreeAt(p:SurveyPoint,pad:number,includeCrown=false){
  if(p.z<609||p.z>1610)return;
  for(const row of GOLF_TREES){
    if(Math.abs(row[0].x-p.x)>9+pad)continue;
    const j=Math.round((p.z-row[0].z)/14);
    for(let i=Math.max(0,j-1);i<=Math.min(j+1,row.length-1);i++){
      const t=row[i];
      if(Math.hypot(p.x-t.x,p.z-t.z)<(includeCrown?t.crown:t.rx)+pad)return t;
    }
  }
}

/** A line segment in the unit-disc coordinates of an oval. This also
 * tests a stationary point. Endcaps matter to avoid grazing the bank. */
export function golfCuts(a:SurveyPoint,b:SurveyPoint,o:GolfOval){
  if(Math.max(a.x,b.x)<o.x-o.rx||Math.min(a.x,b.x)>o.x+o.rx||
     Math.max(a.z,b.z)<o.z-o.rz||Math.min(a.z,b.z)>o.z+o.rz)return false;
  const x=(a.x-o.x)/o.rx,z=(a.z-o.z)/o.rz,dx=(b.x-a.x)/o.rx,dz=(b.z-a.z)/o.rz;
  const t=Math.max(0,Math.min(1,-(x*dx+z*dz)/(dx*dx+dz*dz||1)));
  return (x+t*dx)**2+(z+t*dz)**2<=1;
}
const contains=(o:GolfOval,p:SurveyPoint)=>((p.x-o.x)/o.rx)**2+((p.z-o.z)/o.rz)**2<=1;

/** In overlapping painted layers, take the actual uppermost surface. */
export function golfLieAt(p:SurveyPoint):GolfLie{
  let lie:GolfLie='rough';
  for(const f of GOLF_FIELDS){
    if(p.x<f.minX||p.x>f.maxX||p.z<f.minZ||p.z>f.maxZ)continue;
    if(contains(f.green,p))return 'green';
    if(contains(f.fringe,p))return 'fringe';
    if(contains(f.sand[0],p)||contains(f.sand[1],p))return 'sand';
    if(f.water&&contains(f.water,p))return 'water';
    if(contains(f.tee,p))return 'tee';
    const dx=p.x-f.tee.x,dz=p.z-f.tee.z,t=(dx*f.axis.x+dz*f.axis.z)/f.hole.metres;
    if(t<.07||t>.99)continue;
    const stripe=golfStripe(t);
    if(Math.abs(dx*f.axis.z-dz*f.axis.x-stripe.x)<=stripe.width)lie='fairway';
  }
  return lie;
}
export const golfHeight=(p:SurveyPoint,lie=golfLieAt(p))=>southHeight(p.x,p.z)+GOLF_TURF[lie];
export function golfOutside(h:GolfHole,p:SurveyPoint){
  const {x,z}=golfLocal(h,p),b=GOLF_BOUNDS;
  return Math.abs(x)>64||z< -35||z>h.metres+44||p.x<b.left||p.x>b.right||p.z<b.near||p.z>b.far;
}

const woodedBounds=[...offLimits,...GOLF_TREES.flat()].reduce((b,o)=>({
  left:Math.min(b.left,o.x-o.rx),right:Math.max(b.right,o.x+o.rx),
  near:Math.min(b.near,o.z-o.rz),far:Math.max(b.far,o.z+o.rz),
}),{...GOLF_BOUNDS});

/** A standing visitor, a golf buggy, and each road vehicle share the
 * visible shore and grove boundaries. The four oriented edges also catch long, oblique noses. */
export function golfSolid(p:SurveyPoint,yaw:number,halfWidth:number,halfLength:number){
  const bounds=woodedBounds,pad=halfWidth+halfLength;
  if(p.x<bounds.left-pad||p.x>bounds.right+pad||p.z<bounds.near-pad||p.z>bounds.far+pad)return false;
  const r=Math.hypot(halfWidth,halfLength);
  for(const o of offLimits){
    if(Math.abs(o.x-p.x)>o.rx+r||Math.abs(o.z-p.z)>o.rz+r)continue;
    if(contains(o,p))return true;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const point=(x:number,z:number)=>({x:p.x+x*c+z*s,z:p.z-x*s+z*c});
    const a=point(halfWidth,halfLength),b=point(halfWidth,-halfLength);
    const d=point(-halfWidth,-halfLength),e=point(-halfWidth,halfLength);
    if(golfCuts(a,b,o)||golfCuts(b,d,o)||golfCuts(d,e,o)||golfCuts(e,a,o))return true;
  }
  const trunk=golfTreeAt(p,r);
  if(!trunk)return false;
  const c=Math.cos(yaw),s=Math.sin(yaw),x=trunk.x-p.x,z=trunk.z-p.z;
  return Math.hypot(Math.max(0,Math.abs(c*x-s*z)-halfWidth),Math.max(0,Math.abs(s*x+c*z)-halfLength))<=trunk.rx;
}
