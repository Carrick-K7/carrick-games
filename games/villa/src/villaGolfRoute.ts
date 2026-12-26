import { GOLF_GROVES } from './villaGolfGroveLayout.js';
import { GOLF_BOUNDS, GOLF_FIELDS, GOLF_TREES, golfCuts, type GolfOval } from './villaGolfCourse.js';
import type { SurveyPoint } from './villaSouth.js';

/** Include the corners of the buggy for every heading. For an ellipse
 * the sum of radial lengths is not a safe offset near the tips.
 * The weighted Cauchy bound encloses the whole swept disc. */
function verge(o:GolfOval):GolfOval {
  const r=1.85,k=r/Math.sqrt(o.rx*o.rz);
  const stretch=(v:number)=>Math.sqrt((1+k)*v*v+(1+1/k)*r*r);
  return {x:o.x,z:o.z,rx:stretch(o.rx),rz:stretch(o.rz)};
}
const verges=[
  ...GOLF_FIELDS.flatMap(f=>[f.fringe,f.tee,...f.sand,...(f.water?[f.water]:[])]),
  ...GOLF_TREES.flat(),...GOLF_GROVES,
].map(verge);
const arrival={left:742,right:815,near:555};
const {left,right,near,far}=GOLF_BOUNDS;
const distance=(a:SurveyPoint,b:SurveyPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
function inside(p:SurveyPoint){
  return Number.isFinite(p.x+p.z)&&p.x>=left&&p.x<=right&&p.z<=far&&
    (p.z>=near||p.z>=arrival.near&&p.x>=arrival.left&&p.x<=arrival.right);
}
function clearLine(a:SurveyPoint,b:SurveyPoint){
  if(!inside(a)||!inside(b))return false;
  if((a.z<near)!==(b.z<near)){
    const x=a.x+(b.x-a.x)*(near-a.z)/(b.z-a.z);
    if(x<arrival.left||x>arrival.right)return false;
  }
  for(const o of verges)if(golfCuts(a,b,o))return false;
  return true;
}

export function golfCartClear(p:SurveyPoint){return clearLine(p,p);}

function nearest(p:SurveyPoint,toward:SurveyPoint){
  const x=Math.min(right,Math.max(left,p.x));
  const z=Math.min(far,Math.max(x>=arrival.left&&x<=arrival.right?arrival.near:near,p.z));
  const start={x,z};
  if(golfCartClear(start))return start;
  const angle=Math.atan2(toward.z-z,toward.x-x);
  // Prefer the near bank of a pond or the approach edge of the green.
  for(let r=.5;r<60;r+=.5)for(let j=0;j<40;j++){
    const a=angle+Math.ceil(j/2)*(j%2?1:-1)*Math.PI/20;
    const q={x:x+r*Math.cos(a),z:z+r*Math.sin(a)};
    if(golfCartClear(q))return q;
  }
  return null;
}

interface Node extends SurveyPoint { key:number; travelled:number; cost:number; previous?:Node }
const step=7;
function simplify(end:Node,destination:SurveyPoint){
  const path:SurveyPoint[]=[destination];
  for(let n:Node|undefined=end;n;n=n.previous){
    const p={x:n.x,z:n.z};
    while(path.length>1&&clearLine(p,path[path.length-2]))path.pop();
    path.push(p);
  }
  return path.reverse();
}

/** A direct line where possible, then A* around protected ground. Every
 * supplied leg, including the shorter first and last leg, is checked as
 * a continuous segment. No jump between disconnected slices of a shore. */
export function golfCartRoute(from:SurveyPoint,to:SurveyPoint):SurveyPoint[]{
  if(!Number.isFinite(from.x+from.z+to.x+to.z))return [];
  const a=nearest(from,to),b=nearest(to,from);
  if(!a||!b)return [];
  if(clearLine(a,b))return [a,b];
  const queue:Node[]=[{...a,key:-1,travelled:0,cost:distance(a,b)}],best=new Map<number,number>();
  while(queue.length){
    let winner=0;
    for(let i=1;i<queue.length;i++)if(queue[i].cost<queue[winner].cost)winner=i;
    const n=queue[winner];
    queue[winner]=queue[queue.length-1];queue.pop();
    if(n.key!==-1&&n.travelled!==best.get(n.key))continue;
    if(clearLine(n,b))return simplify(n,b);
    const radius=n.key===-1?3:1;
    for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
      const ix=Math.round(n.x/step)+i,iz=Math.round(n.z/step)+j,key=ix*1024+iz;
      if(n.key===key)continue;
      const p={x:ix*step,z:iz*step};
      const travelled=n.travelled+distance(n,p);
      if((best.get(key)??Infinity)<=travelled||!clearLine(n,p))continue;
      best.set(key,travelled);
      queue.push({...p,key,travelled,cost:travelled+distance(p,b),previous:n});
    }
  }
  return [];
}
