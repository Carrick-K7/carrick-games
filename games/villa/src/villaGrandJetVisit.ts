import { G700Suite } from './villaG700Suite.js';
import { GRAND_JET_CABIN_LAYOUT as cabin, grandJetCabinActionAt, stepGrandJetCabinWalk } from './villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet, VILLA_GRAND_JET_STEPS } from './villaGrandJetModelDatums.js';
import type { VillaPosition } from './villaWorld.js';

export type VillaGrandJetVisitPhase='outside'|'opening'|'boarding'|'cabin'|'sitting'|'pilot'|'rising'|'leaving';
const lift=(feet:VillaPosition):VillaPosition=>({...feet,y:feet.y+cabin.standingEyeHeight});
const to=(p:VillaPosition,q:VillaPosition)=>Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
const limit=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
/** The horizontal run of the deployed stair: the standing place outboard of the
 * first nosing, to the door sill. The G700's eight treads are 0.255 m deep,
 * so the run is the airframe's own 2.67 m, not a typed-in number. */
const STAIR_RUN=Math.abs(jet.door.sill.x-jet.door.foot.x);
const stairEyes=()=>[jet.door.foot,...VILLA_GRAND_JET_STEPS,jet.door.sill,cabin.entry].map(lift);

/** One visitor on the parked Grand Jet. Poses here are local, measured from
 * the actual undercarriage. The class moves the visitor, NEVER the aeroplane. */
export class VillaGrandJetVisit {
  phase:VillaGrandJetVisitPhase='outside';
  door=0;
  readonly suite=new G700Suite();
  selection=0;
  eye:VillaPosition=lift(jet.door.foot);
  private path:readonly VillaPosition[]=[];
  private next=0;
  private startPath(phase:VillaGrandJetVisitPhase,points:readonly VillaPosition[]){this.phase=phase;this.path=points;this.next=0;}
  board(localFeet:VillaPosition,eyeHeight:number){
    if(this.phase!=='outside')return false;
    this.suite.groundDoor=true;this.selection=0;
    this.eye={...localFeet,y:localFeet.y+eyeHeight};this.startPath('opening',stairEyes());return true;
  }
  get action(){return this.phase==='cabin'&&!this.suite.resting?grandJetCabinActionAt(this.eye):null;}
  get readyToFly(){return this.phase==='pilot'&&this.door===0;}
  private pilotPath(){
    const path=Array.from(cabin.pilotPath);
    return this.suite.systems.rightSeat?path.map(p=>({...p,x:-p.x})):path;
  }
  enterPilotSeat(){if(this.action!=='pilot')return false;this.startPath('sitting',this.pilotPath());return true;}
  stand(){
    if(this.phase!=='pilot')return false;
    const path=this.pilotPath().reverse();
    this.eye={...path[0]};
    this.startPath('rising',path);
    return true;
  }
  leave(){
    if(this.action!=='door'||this.suite.crew)return false;
    this.suite.groundDoor=true;
    // Already in the left vestibule: go directly onto the sill, never back
    // through a seat or forward toward the pilot before getting off.
    this.startPath('leaving',stairEyes().slice(0,-1).reverse());return true;
  }
  walk(forward:number,side:number,yaw:number,dt:number){
    if(this.phase!=='cabin'||this.suite.resting)return 0;
    const span=Math.max(1,Math.hypot(forward,side)),step=1.18*dt/span;
    const p=stepGrandJetCabinWalk(this.eye,(-Math.sin(yaw)*forward+Math.cos(yaw)*side)*step,(-Math.cos(yaw)*forward-Math.sin(yaw)*side)*step,this.suite.divider);
    if(this.suite.lavLock&&p.z<4.87)p.z=Math.max(4.87,this.eye.z);
    const moved=Math.hypot(p.x-this.eye.x,p.z-this.eye.z);if(moved>.001)this.selection=0;this.eye={x:p.x,z:p.z,y:cabin.entry.y+cabin.standingEyeHeight};return moved;
  }
  /** No implicit timers. Menus, lost focus or a stopped instance supply no dt.
   * Latch the stair before the first boarding step; retract only when everyone
   * is clear and parked/the driver is seated. No launch through an open door. */
  advance(dt:number):'boarded'|'seated'|'stood'|'out'|null {
    if(!Number.isFinite(dt)||dt<=0)return null;
    dt=Math.min(.25,dt);
    const open=this.suite.groundDoor&&!this.suite.crew&&this.phase!=='outside'&&this.phase!=='pilot'&&this.phase!=='sitting';
    this.door=limit(this.door+(open?1:-1)*dt/.95,0,1);
    if(this.phase==='opening'){if(this.door<1)return null;this.phase='boarding';}
    if(this.phase==='outside'||this.phase==='cabin'||this.phase==='pilot')return null;
    if(this.phase==='leaving'&&this.door!==1)return null;
    const seating=this.phase==='sitting'||this.phase==='rising';
    let travel=dt*(seating?.78:1.18);
    while(this.next<this.path.length){
      const p=this.eye,q=this.path[this.next]!,d=to(p,q);if(d>travel){const k=travel/d;
        this.eye={x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k,z:p.z+(q.z-p.z)*k};return null;}
      this.eye={x:q.x,y:q.y,z:q.z};this.next++;travel-=d;
    }
    this.path=[];
    switch(this.phase){
      case 'boarding':this.phase='cabin';return 'boarded';
      case 'sitting':this.phase='pilot';return 'seated';
      case 'rising':this.phase='cabin';return 'stood';
      case 'leaving':this.phase='outside';return 'out';
      default:return null;
    }
  }
  /** Where a visitor turns naturally in the entry and the two-seat flight deck.
   * Free look in the saloon and all piloting are left entirely to the player. */
  get guideYaw():number|null {
    switch(this.phase){
      case 'opening':return -Math.PI/2;
      case 'boarding':return -Math.PI*(.5+.5*limit((this.eye.x-jet.door.foot.x)/STAIR_RUN,0,1));
      case 'sitting':return 0;
      case 'rising':return Math.PI;
      case 'leaving':return Math.PI/2;
      default:return null;
    }
  }
}
