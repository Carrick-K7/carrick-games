import type { VillaPosition } from './villaWorld.js';
import type { VillaView } from './villaScene.js';
import type { HolidayHud } from './villaHolidayTypes.js';
import { VILLA_GOLF, southHeight, type SurveyPoint } from './villaSouth.js';
import { GOLF_RADIUS, golfHeight, golfLieAt, golfSolid, type GolfLie } from './villaGolfCourse.js';
import {
  GOLF_CLUBS, PUTTER, WEDGE, clamp, distance, launchGolf, golfProjection, puttPower, stepGolfShot,
  type GolfShot, type GolfResult, type Contact, type GolfSetup,
} from './villaGolfPhysics.js';

export { GOLF_CLUBS } from './villaGolfPhysics.js';
export type GolfAction='prev'|'next'|'align'|'swing'|'continue'|'pickup';
export type GolfEvent='none'|'ready'|'strike'|Contact|GolfResult|'limit'|'pickup'|'complete';
type Phase='idle'|'aim'|'flight'|'roll'|'rest'|'holed'|'complete';
export interface VillaGolfState extends GolfSetup {
  phase:Phase;
  hole:number;
  strokes:number;
  scores:number[];
  penalties:number;
  sequence:number;
  event:GolfEvent;
  origin:VillaPosition;
  impact:VillaPosition|null;
  shot:GolfShot|null;
  preview:VillaPosition;
  path:VillaPosition[];
  assisted:boolean;
  adjusted:boolean;
  guide:number;
  carry:number;
  forecast:number;
  bounces:number;
  elapsed:number;
  revision:number;
}
const ballAt=(p:SurveyPoint):VillaPosition=>({x:p.x,z:p.z,y:golfHeight(p)+GOLF_RADIUS});
export function createVillaGolf():VillaGolfState{
  const start=ballAt(VILLA_GOLF[0].tee);
  return {phase:'idle',hole:1,strokes:0,penalties:0,scores:Array(18).fill(0),sequence:0,event:'none',
    club:0,power:1,heading:0,rain:false,wind:{x:0,z:0},lie:'tee',ball:start,origin:{...start},impact:null,
    shot:null,preview:{...start},path:[],assisted:false,adjusted:false,guide:0,carry:0,forecast:0,bounces:0,elapsed:0,revision:0};
}
const hole=(g:VillaGolfState)=>VILLA_GOLF[g.hole-1];
const bearing=(p:SurveyPoint,q:SurveyPoint)=>Math.atan2(q.x-p.x,q.z-p.z);
const wrapped=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
function signal(g:VillaGolfState,event:GolfEvent){
  g.sequence++;g.event=event;
}
function weather(g:VillaGolfState){
  const a=g.hole*2.39996+.36;
  const speed=1.18+1.54*Math.sin(g.hole*1.7)**2+(g.rain?1.36:0);
  g.wind={x:speed*Math.sin(a),z:speed*Math.cos(a)};
}
function estimate(g:VillaGolfState){
  if(g.lie==='tee'&&!g.strokes){
    g.ball.y=g.origin.y=golfHeight(g.ball)+GOLF_RADIUS+(g.club===PUTTER?0:.025);
  }
  g.path.length=0;
  const result=golfProjection(hole(g),g,g.path);
  g.preview=result.p;g.forecast=distance(g.ball,result.p);
  g.carry=distance(g.ball,result.carry??g.ball);g.revision++;
}

/** Select enough club for a safe approach. A long carry is aimed at
 * landing turf, a shorter one leaves a putt. The estimate never moves a
 * live ball and never bypasses the flight or cup tests. */
function align(g:VillaGolfState,precision=true){
  const h=hole(g),d=distance(g.ball,h.green),angle=bearing(g.ball,h.green);
  g.assisted=precision;g.adjusted=false;g.heading=angle;
  const putt=d<22&&g.lie!=='sand'?puttPower(h,g):Infinity;
  if(putt<=1){
    g.club=PUTTER;g.power=clamp(putt,.016,1);
  }else{
    const goal=Math.min(248,d-Math.min(6.25,d*.21));
    g.power=1;
    for(let i=WEDGE;i>=0;i--){
      g.club=i;
      if(g.lie==='sand'||distance(g.ball,golfProjection(h,g).p)>=goal*1.015)break;
    }
    for(let pass=0;pass<2;pass++){
      let lo=.08,hi=1;
      for(let i=0;i<9;i++){
        g.power=(lo+hi)*.5;
        const range=distance(g.ball,golfProjection(h,g).p);
        if(range>goal)hi=g.power;else lo=g.power;
      }
      g.power=(lo+hi)*.5;
      const predicted=golfProjection(h,g).p;
      const drift=wrapped(angle-bearing(g.ball,predicted));
      g.heading=wrapped(g.heading+clamp(drift,-.13,.13));
    }
  }
  g.guide=g.power;
  if(!precision){
    // On address, look straight down the pin line and offer a round
    // strength. Wind correction and a precise pace are deliberate assists.
    const increment=d<=1?.02:d<6?.05:.1;
    g.power=clamp(Math.round(g.power/increment)*increment,.016,1);
    g.heading=angle;
  }
  estimate(g);
}
function address(g:VillaGolfState,p:SurveyPoint){
  g.phase='aim';g.ball=ballAt(p);g.lie=golfLieAt(p);
  if(g.lie==='tee'&&!g.strokes)g.ball.y+=.025;
  g.origin={...g.ball};g.shot=null;g.elapsed=0;g.impact=null;g.bounces=0;
  weather(g);align(g,false);signal(g,'ready');
}
function teeOff(g:VillaGolfState,n:number){
  g.hole=n;g.strokes=0;g.penalties=0;
  address(g,hole(g).tee);
}
export function startGolf(g:VillaGolfState,n=1){
  g.scores.fill(0);
  teeOff(g,Number.isInteger(n)&&n>=1&&n<=VILLA_GOLF.length?n:1);
}
export function leaveGolf(g:VillaGolfState){
  g.phase='idle';g.path.length=0;g.impact=null;g.shot=null;g.event='none';g.revision++;
}
export function golfTarget(p:SurveyPoint & {y?:number}){
  if(!Number.isFinite(p.x+p.z+(p.y??0))||p.y!==undefined&&Math.abs(p.y-southHeight(p.x,p.z))>.9)return null;
  return VILLA_GOLF.find(h=>distance(h.tee,p)<=8)?.number??null;
}
function closeHole(g:VillaGolfState,event:'cup'|'limit'|'pickup'){
  const cap=hole(g).par+5;
  if(event!=='cup')g.strokes=cap;
  g.scores[g.hole-1]=g.strokes;
  g.phase=g.scores.every(v=>v>0)?'complete':'holed';
  signal(g,g.phase==='complete'?'complete':event);
}
export function golfAction(g:VillaGolfState,a:GolfAction):boolean{
  if(a==='continue'){
    if(g.phase==='rest'){ address(g,g.ball);return true; }
    if(g.phase==='holed')for(let i=1;i<=18;i++){
      const n=(g.hole+i-1)%18;
      if(!g.scores[n]){teeOff(g,n+1);return true;}
    }
    return false;
  }
  if(a==='pickup'&&(g.phase==='aim'||g.phase==='rest')){
    closeHole(g,'pickup');return true;
  }
  if(g.phase!=='aim')return false;
  if(a==='align'){align(g);return true;}
  if(a==='prev'||a==='next'){
    const n=GOLF_CLUBS.length;
    g.club=(g.club+n+(a==='prev'?-1:1))%n;
    g.assisted=false;g.adjusted=true;estimate(g);return true;
  }
  if(a!=='swing')return false;
  g.strokes++;g.shot=launchGolf(g);g.bounces=0;g.elapsed=0;
  g.phase=g.shot.airborne?'flight':'roll';g.carry=0;g.origin={...g.ball};
  g.ball=g.shot.ball;g.impact=null;
  signal(g,'strike');
  return true;
}

/** Drop back toward the last stroke, out of the hazard, charging exactly
 * one penalty. A ball beyond this hole's limits is replayed from its lie. */
function relief(g:VillaGolfState){
  const a=g.ball,b=g.origin,d=distance(a,b);
  for(let back=1.5;back<d;back+=.5){
    const p={x:a.x+(b.x-a.x)*back/d,z:a.z+(b.z-a.z)*back/d};
    if(golfLieAt(p)!=='water'&&!golfSolid(p,0,1,1))return ballAt(p);
  }
  return ballAt(b);
}
function stop(g:VillaGolfState,result:GolfResult){
  g.impact={...g.ball};
  if(result==='water'||result==='out'){
    g.penalties++;g.strokes=Math.min(hole(g).par+5,g.strokes+1);
    g.ball=result==='water'?relief(g):ballAt(g.origin);
  }
  g.lie=golfLieAt(g.ball);g.elapsed=0;g.shot=null;
  if(result==='cup'){closeHole(g,'cup');return;}
  if(g.strokes>=hole(g).par+5){closeHole(g,'limit');return;}
  g.phase='rest';signal(g,result);
}

/** Inputs are analogue, +aim to screen right and +power to hit harder.
 * Use a fixed integration clock so the last few centimetres of a putt
 * have the same outcome on a phone and a wide monitor. */
export const GOLF_WINDUP=.275;
const step=1/120;
export function advanceGolf(g:VillaGolfState,dt:number,input:{aim:number;power:number;rain:boolean}){
  if(!Number.isFinite(dt)||dt<=0||g.phase==='idle')return;
  const t=Math.min(dt,.15);
  g.elapsed+=t;
  if(g.phase==='aim'){
    const aim=clamp(input.aim,-1,1),power=clamp(input.power,-1,1),changed=g.rain!==input.rain;
    if(changed){
      g.rain=input.rain;weather(g);
      if(!g.adjusted)align(g,g.assisted);
    }
    if(aim||power){
      g.assisted=false;g.adjusted=true;
      const reach=distance(g.ball,hole(g).green);
      g.heading=wrapped(g.heading-aim*t*(g.club===PUTTER?.24:reach<25?.47:.62));
      g.power=clamp(g.power+power*t*(g.club===PUTTER?.32:.42),.016,1);
    }
    if(aim||power||changed&&g.adjusted)estimate(g);
    return;
  }
  const shot=g.shot;
  if(!shot||g.phase!=='flight'&&g.phase!=='roll')return;
  while(g.elapsed-GOLF_WINDUP-shot.time>=step-1e-9){
    const result=stepGolfShot(hole(g),shot,step);
    g.ball=shot.ball;g.bounces=shot.bounces;
    if(shot.first)g.carry=distance(g.origin,shot.first);
    if(result){stop(g,result);return;}
    if(shot.contact)signal(g,shot.contact);
    if(!shot.airborne)g.phase='roll';
  }
}

/** Keep the true first-person exit point dry even after a shot beside a
 * pond. Flying cameras never move the person out over water. */
export function golfSpot(g:VillaGolfState):VillaPosition{
  const p=g.shot?g.origin:g.ball;
  for(const radius of [.94,1.7,2.4])for(let j=0;j<12;j++){
    const a=g.heading-1.96+j*Math.PI/6;
    const x=p.x+radius*Math.sin(a),z=p.z+radius*Math.cos(a);
    if(!golfSolid({x,z},0,.25,.25))return {x,z,y:southHeight(x,z)};
  }
  return {x:g.origin.x,z:g.origin.z,y:southHeight(g.origin.x,g.origin.z)};
}
export function golfView(g:VillaGolfState,aspect=1.6):VillaView|null{
  if(g.phase==='idle')return null;
  const p=g.impact&&g.event==='water'?g.impact:g.ball;
  const active=!!g.shot,addressed=g.phase==='aim'||active&&g.elapsed<GOLF_WINDUP;
  const putt=g.club===PUTTER,done=g.phase==='holed'||g.phase==='complete';
  const heading=active||addressed||done||g.event==='water'?g.heading:bearing(p,hole(g).green);
  const v=g.shot?.velocity;
  const speed=v?Math.hypot(v.x,v.z):0;
  // Hold the composition through contact and watch the follow-through,
  // then ease up behind the ball. Portrait screens need room to the
  // right of the aim line for the golfer's stance and shoulder turn.
  const t=active?clamp((g.elapsed-GOLF_WINDUP-.11)/(putt?.53:.72),0,1):0;
  const blend=t*t*(3-2*t),stance=addressed||active;
  const ratio=Number.isFinite(aspect)&&aspect>0?aspect:1.6;
  const d=stance?Math.max(putt?2.89:3.38,.54+3.01/ratio):done?1.18:putt?1.53:2.82;
  const height=stance?Math.min(2.28,.48+.32*d):done?.72:putt?.89:1.45;
  const target=active?g.origin:p;
  const offset=active?Math.hypot(p.x-target.x,p.z-target.z):0;
  const reach=(d+offset)*(1-blend)+(1.23+speed*.089)*blend;
  const y=(target.y+height)*(1-blend)+(p.y+.78+speed*.049)*blend;
  const x=p.x-Math.sin(heading)*reach,z=p.z-Math.cos(heading)*reach;
  const margin=stance?(ratio<.72?.123:putt?.221:.196):done?.09:.21;
  return {x,z,y,eyeHeight:0,yaw:Math.PI+heading,
    pitch:Math.atan2(p.y-y,reach)+margin+(.112-margin)*blend,fov:52+(putt?0:6)*blend};
}
const lieName:Record<GolfLie,[string,string]>={
  tee:['发球台','Tee'],fairway:['球道','Fairway'],rough:['长草','Rough'],sand:['沙坑','Bunker'],
  green:['果岭','Green'],fringe:['果岭边','Apron'],water:['水障碍','Water'],
};
const metres=(n:number)=>(n<10?n.toFixed(2):n.toFixed(0))+' m';
export function golfHud(g:VillaGolfState,zh:boolean):HolidayHud{
  const t=(cn:string,en:string)=>zh?cn:en,h=hole(g),lie=t(...lieName[g.lie]);
  const title=t('第 '+g.hole+' 洞','Hole '+g.hole)+'  ·  PAR '+h.par+'  ·  '+t(g.strokes+' 杆',g.strokes+' strokes');
  const pin=metres(distance(g.ball,h.green));
  if(g.phase==='aim'){
    const c=GOLF_CLUBS[g.club],wind=relativeWind(g);
    const breeze=g.club===PUTTER?t('推杆贴地滚动','Roll on the green'):
      t('风','Wind')+' '+wind.arrow+' '+wind.speed+' m/s';
    return {title,detail:t(c.zh,c.en)+'  '+(g.power*100).toFixed(1)+'%  ·  '+metres(g.forecast)+'  /  '+pin,
      primary:t('挥杆','Swing'),secondary:t('辅助瞄准','Align'),prev:t('上支杆','Prev club'),next:t('下支杆','Next club'),
      extra:t('捡球','Pick up'),
      note:lie+'  ·  '+breeze+(g.rain?t(' · 湿地',' · Wet'):'')+'  ·  '+t('预计距离 / 距旗','Range / pin'),value:g.power,
      target:!g.adjusted?[Math.max(0,g.guide-.015),Math.min(1,g.guide+.015)]:undefined};
  }
  if(g.phase==='complete'){
    const total=g.scores.reduce((a,b)=>a+b,0);
    return {title:t('完成 18 洞','18 holes complete'),detail:t('合计 '+total+' 杆','Total '+total)+'  ·  PAR 72',
      note:t('前九 / 后九','Out / In')+'  '+[0,9].map(i=>g.scores.slice(i,i+9).reduce((a,b)=>a+b,0)).join(' / ')};
  }
  if(g.phase==='holed'){
    const diff=g.strokes-h.par;
    return {title,detail:g.event==='cup'?t('进洞','Holed')+'  ·  '+(diff===0?'PAR':(diff>0?'+':'')+diff):
      t('已按本洞上限计分','Hole limit recorded'),primary:t('下一洞','Next hole')};
  }
  if(g.phase==='rest'){
    const why=g.event==='water'?t('落水 · 罚 1 杆','Water · +1'):g.event==='out'?t('出界 · 罚 1 杆','Out · +1'):lie;
    return {title,detail:why+'  ·  '+t('距旗 ','Pin ')+pin,primary:t('到球旁','To ball'),
      note:g.event==='water'?t('回到岸边继续','Play from the bank'):g.event==='out'?t('原位重打','Replay from the last lie'):
        t('本杆 ','Stroke ')+metres(distance(g.origin,g.ball))};
  }
  return {title,detail:(g.phase==='roll'?t('滚动中','Rolling'):t('飞行中','In flight'))+'  ·  '+t('距旗 ','Pin ')+pin};
}
function relativeWind(g:VillaGolfState){
  const arrow=['↑','↗','→','↘','↓','↙','←','↖'];
  const a=wrapped(g.heading-Math.atan2(g.wind.x,g.wind.z));
  return {arrow:arrow[(8+Math.round(a*4/Math.PI))%8],speed:Math.hypot(g.wind.x,g.wind.z).toFixed(1)};
}
