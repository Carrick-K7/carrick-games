import type { VillaLifeMoment } from './villaHouseClock.js';
import { VILLA_PET_REST_BOXES, VILLA_PET_REST_SPOTS, villaPetGrazes, villaPetRestDestination, villaPetRestEntry, villaRestContact, type VillaPetRestId } from './villaPetRoutine.js';
import type { VillaPet, VillaPetId, VillaPetsState } from './villaPets.js';
import type { VillaCollider } from './villaWorld.js';

export type VillaPetRoutine = 'active' | 'to-rest' | 'settling' | 'asleep' | 'waking' | 'to-bowl' | 'returning';
export interface VillaPetMealOffer {
  x: number; y: number; z: number; approachX: number; approachZ: number;
  food: 'dog-kibble' | 'cat-kibble' | 'bird-mix' | 'rabbit-pellets' | 'hay'; token: number;
}
export interface VillaPetFeedingPort {
  /** Read only; calling this never dispenses or consumes a portion. */
  offer(id: VillaPetId, allowHay?: boolean): VillaPetMealOffer | null;
  /** Atomic validation + debit of the SAME serving. Only called with the mouth at the outlet. */
  take(id: VillaPetId, offer: VillaPetMealOffer): boolean;
}
export interface VillaPetLife {
  routine: VillaPetRoutine; restSpot: VillaPetRestId | null; restProgress: number; restBlend: number;
  launchX: number; launchZ: number; wakeGrace: number; dailyRoute: string | null; wantsRest: boolean;
  bowlOffer: VillaPetMealOffer | null; bowlFeedCount: number; bowlTaken: boolean; foodCheck: number;
}
export const newVillaPetLife = (): VillaPetLife => ({ routine:'active', restSpot:null, restProgress:0, restBlend:0, launchX:0, launchZ:0,
  wakeGrace:0, dailyRoute:null, wantsRest:false, bowlOffer:null, bowlFeedCount:0, bowlTaken:false, foodCheck:0 });
interface Routes {
  route(p: VillaPet, s: VillaPetsState, dt: number, destination: readonly [number,number], key: string): boolean;
  sweep(p: VillaPet, s: VillaPetsState, x:number, y:number, z:number, own?: VillaCollider): boolean;
  clear(ax:number, az:number, bx:number, bz:number, colliders:readonly VillaCollider[], pad:number, ignore?:VillaCollider):boolean;
  onLawn(x:number,z:number):boolean;
  start(id:VillaPetId): readonly [number,number];
}
function turn(p:VillaPet, heading:number, dt:number):boolean {
  const a = Math.atan2(Math.sin(heading-p.yaw),Math.cos(heading-p.yaw));
  p.yaw += Math.max(-2.4*dt,Math.min(2.4*dt,a)); return Math.abs(a)<.04;
}
export function clearDailyRoute(p:VillaPet) {
  p.dailyRoute=null; p.shelterRoute=[]; p.shelterWaypoint=p.shelterReplan=p.shelterWait=0;
}
function standing(p:VillaPet) { return p.y <= .003 && (p.kind !== 'parrot' || p.wingFold <= .015); }
function quiet(p:VillaPet) { p.mode='idle'; p.timer=1; p.flightHeight=0; }
export const inPetDock = (p:VillaPet) => p.routine==='settling' || p.routine==='asleep' || p.routine==='waking';
/** A docked body follows the reversing physical trajectory, NOT the default ground gait's y=0. */
function dock(p:VillaPet, s:VillaPetsState, dt:number, sleeping:boolean, nav:Routes) {
  const id=p.restSpot!, spot=VILLA_PET_REST_SPOTS[id];
  quiet(p); p.mode='resting';
  if (p.routine==='asleep' && sleeping) { p.shelterPhase=s.raining?'resting':'none'; return; }
  if (!sleeping) p.routine='waking';
  else if (p.routine==='waking') p.routine='settling';
  if (p.routine==='waking' && p.restBlend>0) { p.restBlend=Math.max(0,p.restBlend-dt*.95); return; }
  const duration=spot.type==='perch'?4.0:spot.type==='cushion'?2.9:3.05;
  const q=Math.max(0,Math.min(1,p.restProgress+(p.routine==='waking'?-1:1)*dt/duration));
  const at=villaRestContact(spot,q,p.launchX,p.launchZ);
  if (!nav.sweep(p,s,at.x,at.y,at.z,VILLA_PET_REST_BOXES[id])) return;
  const dx=at.x-p.x, dz=at.z-p.z;
  p.speed=Math.hypot(dx,dz)/dt; p.verticalSpeed=(at.y-p.y)/dt;
  p.x=at.x; p.y=at.y; p.z=at.z; p.restProgress=q;
  if (spot.type==='perch') {
    const spread=Math.min(1,q*8,(1-q)*8);
    p.wingFold+=Math.max(-2.5*dt,Math.min(4*dt,spread-p.wingFold)); p.wingPhase+=dt*(p.verticalSpeed>0?17:12); p.bank=0;
  }
  if (q===1) {
    p.restBlend=Math.min(1,p.restBlend+.48*dt);
    if (p.restBlend===1) { p.routine='asleep'; if(s.raining) p.shelterPhase='resting'; }
  } else if (q===0 && p.routine==='waking') {
    p.routine='returning'; p.restSpot=null; p.verticalSpeed=0; p.wingFold=0; quiet(p); clearDailyRoute(p);
  }
}
function sensibleOffer(p:VillaPet, meal:VillaPetMealOffer | null):meal is VillaPetMealOffer {
  if(!meal || ![meal.x,meal.y,meal.z,meal.approachX,meal.approachZ,meal.token].every(Number.isFinite))return false;
  const reach=Math.hypot(meal.x-meal.approachX,meal.z-meal.approachZ);
  return reach>=.10 && reach<.39 && meal.y>=0 && meal.y<=.20 && (p.kind==='dog'?meal.food==='dog-kibble':p.kind==='cat'?meal.food==='cat-kibble':
    p.kind==='parrot'?meal.food==='bird-mix':meal.food==='rabbit-pellets'||meal.food==='hay');
}
function sameServing(a:VillaPetMealOffer|null,b:VillaPetMealOffer|null) {
  return !!a && !!b && a.token===b.token && a.food===b.food && a.x===b.x && a.z===b.z && a.y===b.y && a.approachX===b.approachX && a.approachZ===b.approachZ;
}
function atBowl(p:VillaPet,s:VillaPetsState,f:VillaPetMealOffer,nav:Routes) {
  const dx=f.x-p.x,dz=f.z-p.z,sn=Math.sin(p.yaw),c=Math.cos(p.yaw);
  return standing(p) && Math.hypot(p.x-f.approachX,p.z-f.approachZ)<.026 && dx*sn+dz*c>0 && Math.abs(dx*c-dz*sn)<.018 &&
    nav.sweep(p,s,p.x,p.y,p.z) && nav.clear(p.x,p.z,f.x,f.z,s.colliders,.006);
}
function finishMeal(p:VillaPet) { p.bowlOffer=null; p.bowlTaken=false; p.foodCheck=3; p.routine='returning'; quiet(p); clearDailyRoute(p); }
export type VillaPetLifeStep = 'ordinary' | 'route' | 'contact';
export function stepVillaPetLife(p:VillaPet,s:VillaPetsState,dt:number,clock:VillaLifeMoment|undefined,feeder:VillaPetFeedingPort|undefined,nav:Routes):VillaPetLifeStep {
  const wantsSleep=!!clock && p.wantsRest && p.wakeGrace===0;
  const key=wantsSleep?villaPetRestDestination(p.id,s.raining):null;
  if (inPetDock(p)) {
    dock(p,s,dt,key!==null && key===p.restSpot,nav); return 'contact';
  }
  if (p.mode==='bowl-eating') {
    const f=p.bowlOffer;
    // A taken bite may finish being chewed. Rain/new bedtime can instead cancel an unclaimed meal.
    if (!f || ((!feeder || s.raining || wantsSleep) && !p.bowlTaken) || !atBowl(p,s,f,nav)) { finishMeal(p); return 'route'; }
    if (!p.bowlTaken && p.timer<=1.45) {
      const now=feeder?.offer(p.id,f.food==='hay');
      if (!sameServing(f,now??null) || !feeder!.take(p.id,f)) { finishMeal(p); return 'route'; }
      ++p.bowlFeedCount; p.bowlTaken=true;
    }
    if(p.timer<=0)finishMeal(p);
    return 'route';
  }
  if (key) {
    p.bowlOffer=null; p.routine='to-rest'; p.restSpot=key; p.visit='lawn';
    p.shelterPhase=s.raining?'seeking':'none';
    const spot=VILLA_PET_REST_SPOTS[key];
    if(nav.route(p,s,dt,villaPetRestEntry(spot),key)) {
      quiet(p);
      if (turn(p,spot.yaw,dt) && standing(p) && nav.sweep(p,s,spot.x,spot.y,spot.z,VILLA_PET_REST_BOXES[key])) {
        p.launchX=p.x; p.launchZ=p.z; p.restProgress=p.restBlend=0; p.routine='settling'; clearDailyRoute(p);
      }
    }
    return 'route';
  }
  if (p.routine==='to-rest') { p.restSpot=null; p.routine='returning'; clearDailyRoute(p); }
  if (s.raining) {
    if (p.dailyRoute!==null)clearDailyRoute(p);
    p.bowlOffer=null; p.routine='active';
    if (p.shelterPhase==='none')p.shelterPhase='seeking';
    return 'ordinary'; // old physical storm route; no food held across a weather change
  }
  p.foodCheck=Math.max(0,p.foodCheck-dt);
  if (feeder && p.foodCheck===0 && p.cooldown===0 && p.wakeGrace===0) {
    const f=feeder.offer(p.id,!!clock && villaPetGrazes(p.id,clock));
    if(!sameServing(p.bowlOffer,f)) {
      if(p.routine==='to-bowl') { clearDailyRoute(p); p.routine='returning'; }
      p.bowlOffer=sensibleOffer(p,f)?f:null;
    }
    p.foodCheck=1.35;
  } else if (!feeder) p.bowlOffer=null;
  const f=p.bowlOffer;
  if (f) {
    p.routine='to-bowl'; p.visit='lawn'; p.shelterPhase='none';
    if(nav.route(p,s,dt,[f.approachX,f.approachZ],'bowl')) {
      quiet(p);
      if(turn(p,Math.atan2(f.x-p.x,f.z-p.z),dt) && atBowl(p,s,f,nav)) { p.mode='bowl-eating'; p.timer=2.25; p.bowlTaken=false; clearDailyRoute(p); }
    }
    return 'route';
  }
  if (p.routine==='to-bowl') { clearDailyRoute(p); p.routine='returning'; }
  if (p.routine==='returning') {
    // Allow the visitor who explicitly called the animal to hand-feed it on the ground.
    if (p.wakeGrace>0 && s.visitor && Math.abs(s.visitor.y)<.25 && Math.hypot(p.x-s.visitor.x,p.z-s.visitor.z)<2.2 &&
      nav.clear(p.x,p.z,s.visitor.x,s.visitor.z,s.colliders,.025)) { quiet(p); turn(p,Math.atan2(s.visitor.x-p.x,s.visitor.z-p.z),dt); return 'route'; }
    if (!nav.onLawn(p.x,p.z) && !nav.route(p,s,dt,nav.start(p.id),'home'))return 'route';
    clearDailyRoute(p); p.routine='active'; p.visit='lawn'; p.visitTimer=65; quiet(p);
  }
  return 'ordinary';
}
