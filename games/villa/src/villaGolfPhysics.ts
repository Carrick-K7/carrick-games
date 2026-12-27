import { GOLF_CUP, GOLF_RADIUS, golfHeight, golfLieAt, golfOutside, golfTreeAt, type GolfHole, type GolfLie } from './villaGolfCourse.js';
import type { SurveyPoint } from './villaSouth.js';
import type { VillaPosition } from './villaWorld.js';

/** Speeds in m/s, launch angles in degrees, drag in 1/s. These are
 * gameplay profiles. A higher loft also takes more spin off the bounce. */
export const GOLF_CLUBS=[
  {zh:'一号木', en:'Driver',speed:72,angle:15,drag:.155,lift:.404,run:.56},
  {zh:'三号木', en:'3 wood',speed:65,angle:17,drag:.153,lift:.341,run:.54},
  {zh:'五号铁', en:'5 iron',speed:58,angle:20,drag:.151,lift:.31,run:.5},
  {zh:'七号铁', en:'7 iron',speed:52,angle:24,drag:.158,lift:.23,run:.45},
  {zh:'九号铁', en:'9 iron',speed:46,angle:29,drag:.16,lift:.17,run:.41},
  {zh:'劈起杆', en:'Pitching wedge',speed:40,angle:34,drag:.17,lift:.13,run:.35},
  {zh:'沙坑杆', en:'Sand wedge',speed:33,angle:40,drag:.177,lift:.08,run:.3},
  {zh:'推杆', en:'Putter',speed:7.8,angle:0,drag:0,lift:0,run:0},
] as const;
export const PUTTER=GOLF_CLUBS.length-1;
export const WEDGE=PUTTER-1;
export const distance=(a:SurveyPoint,b:SurveyPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
export const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,Number.isFinite(v)?v:0));
export type GolfResult='cup'|'rest'|'sand'|'water'|'out';
export type Contact='tree'|'bounce'|'roll';
export interface GolfSetup {
  ball:VillaPosition;
  lie:GolfLie;
  club:number;
  power:number;
  heading:number;
  wind:SurveyPoint;
  rain:boolean;
}
export interface GolfShot {
  ball:VillaPosition;
  velocity:VillaPosition;
  airborne:boolean;
  xWind:number; zWind:number;
  drag:number; gravity:number; run:number;
  time:number; bounces:number; rain:boolean;
  contact:Contact|null; first:VillaPosition|null;
  hitTree:boolean;
}
const resistance:Record<GolfLie,number>={
  green:1.29,fringe:2.25,tee:3.48,fairway:3.22,rough:5.65,sand:10.4,water:32,
};
function lieFactor(lie:GolfLie,club:number){
  if(lie==='sand')return club===WEDGE?.86:club===WEDGE-1?.65:club===PUTTER?.3:.48;
  if(lie==='rough')return club===0?.7:club<WEDGE-2?.82:.91;
  if(lie==='fringe')return club===PUTTER?.97:.98;
  return lie==='tee'||club===PUTTER?1:club===0?.92:.985;
}

export function launchGolf(g:GolfSetup):GolfShot {
  const c=GOLF_CLUBS[g.club],a=c.angle*Math.PI/180,airborne=g.club!==PUTTER;
  const speed=g.power*c.speed*lieFactor(g.lie,g.club)*(g.rain&&airborne?.976:1);
  const horizontal=speed*Math.cos(a);
  const ball={...g.ball};
  if(!airborne)ball.y=golfHeight(ball)+GOLF_RADIUS;
  return {ball,airborne,velocity:{x:Math.sin(g.heading)*horizontal,y:speed*Math.sin(a),z:Math.cos(g.heading)*horizontal},
    xWind:g.wind.x,zWind:g.wind.z,gravity:9.81*(1-c.lift*g.power*g.power),
    drag:c.drag,run:c.run,time:0,bounces:0,contact:null,first:null,hitTree:false,rain:g.rain};
}

/** Sweep the real mouth of the cup on every roll step. A glancing hit
 * only has the short chord of the hole to fall in and a fast one lips out. */
function catchCup(h:GolfHole,b:GolfShot,before:SurveyPoint,speed:number){
  const p=b.ball,dx=p.x-before.x,dz=p.z-before.z,xx=h.green.x-before.x,zz=h.green.z-before.z;
  const t=clamp((dx*xx+dz*zz)/(dx*dx+dz*dz||1),0,1);
  const eccentricity=Math.hypot(xx-dx*t,zz-dz*t)/(GOLF_CUP-.005);
  if(eccentricity>1||speed>1.68*Math.sqrt(1-eccentricity*eccentricity))return false;
  const r=Math.hypot(xx,zz);
  // Leave clearance between the ball, the flagstick and the cup liner.
  p.x=h.green.x-(r?.0315*xx/r:.0315);p.z=h.green.z-(r?.0315*zz/r:0);
  p.y=golfHeight(h.green)-.05;
  return true;
}

function offTree(b:GolfShot,old:SurveyPoint){
  const p=b.ball,v=b.velocity,t=golfTreeAt(p,GOLF_RADIUS,true);
  if(!t)return;
  const height=p.y-golfHeight(p),gap=Math.hypot(p.x-t.x,p.z-t.z);
  const trunk=gap<t.rx+GOLF_RADIUS&&height<t.height*.79;
  // A light crown contact cuts the carry. A solid trunk redirects the
  // horizontal velocity along the contact normal, losing most energy.
  if(!trunk&&(gap>=t.crown||height<t.height*.43||height>t.height||b.hitTree))return;
  b.hitTree=true;b.contact='tree';
  if(!trunk){ v.x*=.34;v.z*=.34;v.y=Math.min(0,v.y);return; }
  const d=Math.hypot(old.x-t.x,old.z-t.z)||1,nx=(old.x-t.x)/d,nz=(old.z-t.z)/d;
  const amount=Math.min(0,nx*v.x+nz*v.z);
  v.x=(v.x-2*amount*nx)*.33;v.z=(v.z-2*amount*nz)*.33;
  p.x=t.x+nx*(t.rx+GOLF_RADIUS+.01);p.z=t.z+nz*(t.rz+GOLF_RADIUS+.01);
}

function air(b:GolfShot,dt:number){
  const v=b.velocity,p=b.ball;
  const drag=b.drag,ky=drag*.85,k=-Math.expm1(-drag*dt)/drag,m=-Math.expm1(-ky*dt)/ky;
  const correction=b.gravity/ky;
  p.x+=(v.x-b.xWind)*k+b.xWind*dt;p.z+=(v.z-b.zWind)*k+b.zWind*dt;
  p.y+=(v.y+correction)*m-correction*dt;
  v.x+=(b.xWind-v.x)*drag*k;v.z+=(b.zWind-v.z)*drag*k;
  v.y-=(v.y+correction)*ky*m;
}
function roll(b:GolfShot,dt:number){
  const v=b.velocity,p=b.ball;
  const a=resistance[golfLieAt(p)]*(b.rain?1.21:1),u=Math.hypot(v.x,v.z);
  if(!u)return;
  const time=Math.min(dt,u/a),fraction=time*(1-.5*a*time/u);
  p.x+=fraction*v.x;p.z+=fraction*v.z;
  const slow=Math.max(0,1-a*time/u);
  v.x*=slow;v.z*=slow;
}

/** One bounded physical step. Flight uses an exact linear-drag integral
 * relative to the wind. Rolling deceleration is integrated to the actual
 * stopping time. No screen, wall-clock, score or player mutations here. */
export function stepGolfShot(h:GolfHole,b:GolfShot,dt:number,guide=false):GolfResult|null{
  b.time+=dt;b.contact=null;
  const p=b.ball,v=b.velocity,old={x:p.x,z:p.z};
  if(b.airborne)air(b,dt);
  else roll(b,dt);
  offTree(b,old);
  const surface=golfLieAt(p),y=golfHeight(p,surface)+GOLF_RADIUS;
  if(b.airborne&&p.y>y)return null;
  p.y=y;
  if(golfOutside(h,p))return 'out';
  if(surface==='water')return 'water';
  if(b.airborne){
    if(!b.first)b.first={...p};
    const sand=surface==='sand';
    const grip=sand?.24:surface==='rough'?.65:surface==='green'?1:.87;
    const bounce=Math.max(0,-v.y)*(sand?.026:.265*grip)*(b.rain?.69:1);
    const retention=(b.bounces?.67:b.run)*grip*(b.rain?.86:1);
    v.x*=retention;v.z*=retention;b.bounces++;
    if(bounce>.86&&b.bounces<4) {
      v.y=bounce;b.contact='bounce';b.gravity=9.81;
      // Once the grass has killed the spin, short hops follow gravity.
      b.xWind*=.08;b.zWind*=.08;
      return null;
    }
    b.airborne=false;v.y=0;b.contact='roll';
  }
  const speed=Math.hypot(v.x,v.z);
  if(!guide&&surface==='green'&&catchCup(h,b,old,speed))return 'cup';
  if(speed<=.002)return surface==='sand'?'sand':'rest';
  return null;
}

/** Coarser samples of the same free flight drive the range hint.
 * An estimate never awards the score or overrides the actual trajectory. */
export function golfProjection(h:GolfHole,g:GolfSetup,points?:VillaPosition[]){
  const b=launchGolf(g);
  if(points)points.push({...b.ball});
  for(let i=0;i<550;i++){
    const result=stepGolfShot(h,b,1/30,true);
    if(points&&(result||i%5===0))points.push({...b.ball});
    if(result)return {p:b.ball,carry:b.first,result};
  }
  return {p:b.ball,carry:b.first,result:'out' as const};
}

/** Pace on level grass from the work required along each strip of turf.
 * A slight run-through makes the player aim for the back of the cup. */
export function puttPower(h:GolfHole,g:GolfSetup){
  const d=distance(g.ball,h.green),steps=Math.max(1,Math.ceil(10*d));
  let work=.18*resistance.green;
  for(let i=0;i<steps;i++){
    const t=(i+.5)/steps;
    const lie=golfLieAt({x:g.ball.x+(h.green.x-g.ball.x)*t,z:g.ball.z+(h.green.z-g.ball.z)*t});
    work+=resistance[lie]*d/steps;
  }
  return Math.sqrt(2*work*(g.rain?1.21:1))/(GOLF_CLUBS[PUTTER].speed*lieFactor(g.lie,PUTTER));
}
