import { golfCartClear, golfCartRoute } from './villaGolfRoute.js';
import { southHeight, type SurveyPoint } from './villaSouth.js';
import type { VillaView } from './villaScene.js';
import type { HolidayHud, HolidayInput } from './villaHolidayTypes.js';

export interface VillaBuggy extends SurveyPoint {
  active:boolean; parked:boolean; yaw:number; speed:number; steer:number; travel:number;
  following:boolean; blocked:boolean; cab:boolean; path:SurveyPoint[]; next:number;
  to:SurveyPoint; left:number;
}
const distance=(a:SurveyPoint,b:SurveyPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
const delta=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const towards=(a:number,b:number,rate:number)=>a+Math.max(-rate,Math.min(rate,b-a));

export function createBuggy():VillaBuggy {
  return {active:false,parked:false,x:0,z:0,yaw:0,speed:0,steer:0,travel:0,following:false,
    blocked:false,cab:false,path:[],next:1,to:{x:0,z:0},left:0};
}

/** Preserve the actual parking place between strokes. Even the first pickup
 * and the landing position are moved to firm ground by the course survey. */
export function callBuggy(b:VillaBuggy,from:SurveyPoint,to:SurveyPoint) {
  if(!Number.isFinite(from.x+from.z+to.x+to.z))return false;
  const start=b.parked?b:from;
  let route=golfCartRoute(start,to);
  // Do not stop on the ball or roll across the next stance. Keep the original
  // destination for "resume" so repeat takeovers cannot accumulate a drift.
  const end=route[route.length-1];
  if(end&&distance(end,to)<3.8){
    const a=Math.atan2(to.x-start.x,to.z-start.z);
    for(const turn of [Math.PI/2,-Math.PI/2,Math.PI,0]){
      const side={x:to.x+4.5*Math.sin(a+turn),z:to.z+4.5*Math.cos(a+turn)};
      if(!golfCartClear(side))continue;
      const path=golfCartRoute(start,side);
      if(path.length&&distance(path[path.length-1],to)>3.8){route=path;break;}
    }
  }
  const p=route[0];
  if(!p||!route.every(q=>Number.isFinite(q.x+q.z)&&golfCartClear(q)))return false;
  if(!b.parked)b.yaw=route.length>1?Math.atan2(route[1].x-p.x,route[1].z-p.z):0;
  b.path=route.map(({x,z})=>({x,z}));b.next=1;b.to={x:to.x,z:to.z};
  b.parked=true;b.active=true;b.blocked=false;
  b.x=p.x;b.z=p.z;b.steer=b.speed=0;
  b.left=route.slice(1).reduce((d,q,i)=>d+distance(q,route[i]),0);
  b.following=b.left>.1;
  return true;
}
export function parkBuggy(b:VillaBuggy){
  b.active=false;b.speed=0;b.steer=0;b.following=false;b.blocked=false;
}
export function brakeBuggy(b:VillaBuggy) {
  b.speed=0;b.following=false;b.steer=0;
}
export function toggleBuggyPath(b:VillaBuggy){
  if(b.following){brakeBuggy(b);return;}
  if(!callBuggy(b,b,b.to))b.blocked=true;
}

const clamp=(n:number)=>Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0;
const wheelbase=1.72;
function stepBuggy(b:VillaBuggy,dt:number,forward:number,side:number){
  let speed=b.speed,heading=b.yaw;
  if(forward||side)b.following=false;
  let travel:number,stepX:number,stepZ:number;
  if(b.following){
    while(b.next<b.path.length&&distance(b,b.path[b.next])<.00001)b.next++;
    if(b.next>=b.path.length){b.left=0;brakeBuggy(b);return;}
    const q=b.path[b.next],d=distance(q,b);
    const target=Math.atan2(q.x-b.x,q.z-b.z),turn=delta(target-b.yaw);
    // Keep the wheels on the surveyed polyline at doglegs. The chassis
    // catches up to a new tangent before leaving a tight bend.
    heading=b.yaw+Math.max(-2.5*dt,Math.min(2.5*dt,turn));
    const cap=Math.min(8.8,Math.sqrt(8*b.left),Math.abs(turn)>.55?1.8:8.8);
    speed=towards(speed,cap,(speed>cap?6.5:3.7)*dt);
    travel=Math.abs(turn)>1.05?0:Math.min(d,dt*speed);
    b.steer=towards(b.steer,clamp(turn*2)*.48,dt*3.6);
    stepX=travel*(q.x-b.x)/d;stepZ=travel*(q.z-b.z)/d;
  }else{
    const target=forward*(forward>=0?8.8:3.4);
    const braking=speed*target<0||Math.abs(target)<Math.abs(speed);
    speed=towards(speed,target,(braking?8.3:4.1)*dt);
    b.steer=towards(b.steer,-side*(.65-.027*Math.abs(speed)),dt*3.8);
    travel=dt*speed;
    heading=b.yaw+Math.tan(b.steer)*travel/wheelbase;
    stepX=travel*Math.sin((heading+b.yaw)/2);stepZ=travel*Math.cos((heading+b.yaw)/2);
  }
  const p={x:b.x+stepX,z:b.z+stepZ};
  if(!golfCartClear(p)){brakeBuggy(b);b.blocked=true;return;}
  b.speed=speed;b.yaw=delta(heading);b.x=p.x;b.z=p.z;b.travel+=travel;
  if(Math.abs(travel)>.00001)b.blocked=false;
  if(b.following){
    b.left=Math.max(0,b.left-travel);
    if(b.left<.0001){b.left=0;brakeBuggy(b);}
  }else b.left=distance(b,b.path[b.path.length-1]??b.to);
}
export function advanceBuggy(b:VillaBuggy,dt:number,input:HolidayInput){
  if(!b.active||!Number.isFinite(dt)||dt<=0)return;
  const n=Math.ceil(Math.min(dt,.1)*60);
  for(let i=0;i<n;i++)stepBuggy(b,Math.min(dt,.1)/n,clamp(input.forward),clamp(input.side));
}

export function buggyView(b:VillaBuggy):VillaView {
  const x=Math.sin(b.yaw),z=Math.cos(b.yaw);
  const dx=b.cab?-.326:0,dz=b.cab?.04:-4.7;
  return {x:b.x+dz*x+dx*z,z:b.z+dz*z-dx*x,y:southHeight(b.x,b.z),eyeHeight:b.cab?1.43:2.54,
    yaw:b.yaw+Math.PI,pitch:b.cab?-.095:-.237,fov:b.cab?77:60};
}
export function buggyHud(b:VillaBuggy,zh:boolean):HolidayHud{
  const t=(z:string,e:string)=>zh?z:e;
  const mode=b.following?t('沿球道行驶','Following the course'):b.left<1?t('已到达','Arrived'):t('手动驾驶','Manual drive');
  const close=b.left<1;
  return {title:t('球车','Golf cart')+'  ·  '+Math.round(Math.abs(b.speed)*3.6)+' km/h',
    detail:mode+'　'+Math.round(b.left)+' m',
    note:b.blocked?t('前方不宜通行，倒车或重新领航。','Reverse or resume the route to find firm ground.'):
      t('方向键或左侧摇杆接管驾驶。','Steer or use the stick for manual control.'),
    primary:t('回到球局','Back to play'),
    secondary:b.following?t('停车接管','Take over'):close?undefined:t('自动领航','Follow route'),
    extra:b.cab?t('跟车视角','Follow view'):t('驾驶视角','Driver view')};
}
