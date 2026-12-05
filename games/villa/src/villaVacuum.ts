import type * as THREE from 'three';
import { VILLA_PET_RADIUS, type VillaPetsState } from './villaPets.js';
import { PLAYER_RADIUS, type VillaCollider, type VillaPosition } from './villaWorld.js';
import { VACUUM_BODY as B, VACUUM_CLEARANCE as R, VACUUM_DOCK as D, VillaVacuumFloor, vacuumRampY, vacuumTouchesBox, vacuumTouchesDisc, type VacuumPoint } from './villaVacuumFloor.js';
import { VACUUM_LUG, vacuumDockPose } from './villaVacuumDock.js';
import { VillaVacuumRoute, vacuumRoom, type VacuumLane, type VacuumPass } from './villaVacuumRoute.js';

export interface VillaVacuumWorld {fixed:readonly THREE.Object3D[]; live:readonly VillaCollider[]}
type Mode='charging'|'undocking'|'cleaning'|'returning'|'docking';
export const VACUUM_SPEED=.42; // m/s, slower on the wash platform
const omega=2.6, stage={x:D.x,z:D.stageZ}, berth={x:D.x,z:D.z};
const deltaAngle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export class VillaVacuumMachine {
  private route:VillaVacuumRoute|null=null;
  private live:readonly VillaCollider[]=[];
  private visitor?:VillaPosition;
  private pets?:VillaPetsState;
  private mode:Mode='charging';
  private wait=0;
  private held=false;
  private rest=2.2;
  private lastTime=0;
  private lanes:VacuumLane[]=[];
  private lane=0;
  private crossing=false;
  private path:VacuumPoint[]=[];
  private next=0;
  private target:VacuumPoint|null=null;
  private cleaned=0;
  private skipped=0;
  completedTours=0;
  distance=0;
  readonly position:VillaPosition={x:D.x,y:vacuumRampY(D.z),z:D.z};
  yaw=0;
  pitch=vacuumDockPose(D.z).pitch;
  brushLift=0;
  lugLift=0;
  brushAngle=0;
  brushRunning=false;
  /** Shared only with pets/vehicles so THEY also stop. No change to any walking opening. */
  readonly obstacle:VillaCollider={minX:D.x-R,maxX:D.x+R,minZ:D.z-R,maxZ:D.z+R,minY:this.position.y,maxY:this.position.y+B.height};
  constructor(readonly floor:VillaVacuumFloor){}
  /** Actual new game only. Normal Home, clock rebasing and any number of camera
   * updates keep their old physical pose. The graph and borrowed obstacle identity survive. */
  reset(){
    this.mode='charging';this.rest=2.2;this.lastTime=0;this.select(null);
    this.cleaned=this.skipped=this.lane=this.completedTours=0;this.lanes=[];this.crossing=false;
    this.brushRunning=false;this.brushAngle=this.yaw=0;this.visitor=undefined;this.pets=undefined;
    this.dockMove(D.z);this.distance=0;if(this.route)this.route.searches=0;
  }
  bind(world:VillaVacuumWorld){
    this.live=world.live;
    if(this.route)return;
    for(const root of world.fixed)this.floor.fixedRoot(root);
    this.route=new VillaVacuumRoute(this.floor);
  }
  private fixedPass:VacuumPass=(ax,az,bx,bz)=>{
    // Chairs carried above the machine, the raised fridge leaves, an upstairs
    // person, and a bird already on its perch are not ground-floor obstacles.
    const maxY=B.height+Math.max(this.floor.height(ax,az),this.floor.height(bx,bz))+.002;
    for(const c of this.live)if(c.minY<=maxY && c.maxY>.001 && vacuumTouchesBox(ax,az,bx,bz,c,R))return false;
    return true;
  };
  private pass:VacuumPass=(ax,az,bx,bz)=>{
    if(!this.fixedPass(ax,az,bx,bz))return false;
    const maxY=B.height+Math.max(this.floor.height(ax,az),this.floor.height(bx,bz))+.005;
    const p=this.visitor;
    if(p && p.y<maxY && p.y>-.34 && vacuumTouchesDisc(ax,az,bx,bz,p.x,p.z,R+PLAYER_RADIUS+.04))return false;
    for(const pet of this.pets?.pets??[]){
      if(pet.y<=maxY && vacuumTouchesDisc(ax,az,bx,bz,pet.x,pet.z,R+VILLA_PET_RADIUS+.012))return false;
      // A hand-fed animal owns a separate physical dish at its muzzle. Station
      // meals are all beyond the house; no lawn feeder can attract the cleaner.
      if(pet.mode==='eating'){
        const f=pet.kind==='parrot'?.17:.275;
        if(vacuumTouchesDisc(ax,az,bx,bz,pet.x+Math.sin(pet.yaw)*f,pet.z+Math.cos(pet.yaw)*f,R+.16))return false;
      }
    }return true;
  };
  private select(target:VacuumPoint|null){this.target=target;this.path=[];this.next=0;this.wait=0;this.held=false;}
  private laneTarget(){
    if(this.lane===this.lanes.length){this.mode='returning';this.select(stage);return;}
    const stroke=this.lanes[this.lane];this.select(this.crossing?stroke.to:stroke.from);
  }
  private finishLeg(){
    if(this.mode==='returning'){this.mode='docking';this.select(berth);return;}
    if(!this.crossing){this.crossing=true;}else{this.crossing=false;this.lane++;this.cleaned++;}
    this.laneTarget();
  }
  private waitOrReplan(dt:number){
    this.held=true;this.wait+=dt;
    if(this.wait<1.1)return;
    this.wait=0;
    // Even the remaining portion of a stroke may be blocked by a newly placed
    // chair. Take a real connector to its far end, not a chord through the chair.
    const goal=this.target!,p=this.position,dx=goal.x-p.x,dz=goal.z-p.z,length=Math.hypot(dx,dz);
    // Rejoin the SAME swath immediately beyond the blockage. Only the patch
    // occupied by the chair/pet is missed; do not silently finish the whole
    // stripe by driving a long parallel corridor to its endpoint.
    if(this.mode==='cleaning'&&this.crossing && length>.65){
      for(let u=.32;u<Math.min(4.8,length);u+=.32){
        const x=p.x+dx*u/length,z=p.z+dz*u/length;
        if(!this.pass(x,z,x,z)||this.pass(p.x,p.z,x,z)||!this.floor.clear(x,z,goal.x,goal.z))continue;
        const detour=this.route!.path(p,{x,z},this.pass);if(!detour)continue;
        this.path=[...detour,goal];this.next=0;this.held=false;return;
      }
    }
    const path=this.route!.path(p,goal,this.pass);
    if(path){this.path=path;this.next=0;this.held=false;return;}
    if(this.mode==='cleaning' && !this.pass(this.target!.x,this.target!.z,this.target!.x,this.target!.z)){
      // The endpoint itself is occupied. Do not count this as a completed lane;
      // the same band comes round again. Other inaccessible paths wait and retry.
      this.skipped++;this.lane++;this.crossing=false;this.laneTarget();
    }
  }
  private turn(yaw:number,dt:number){
    const d=deltaAngle(this.yaw,yaw),s=Math.max(-omega*dt,Math.min(omega*dt,d));this.yaw+=s;
    return Math.abs(d)<=omega*dt;
  }
  private move(x:number,z:number,y:number){
    const p=this.position;this.distance+=Math.hypot(x-p.x,z-p.z);p.x=x;p.y=y;p.z=z;
    const c=this.obstacle;c.minX=x-R;c.maxX=x+R;c.minZ=z-R;c.maxZ=z+R;c.minY=y;c.maxY=y+B.height;
  }
  private dockMove(z:number){
    const q=vacuumDockPose(z);this.pitch=q.pitch;this.lugLift=q.lugLift;this.brushLift=q.brushLift;
    this.move(D.x,z,q.y);
  }
  private tick(dt:number){
    this.brushRunning=false;
    if(this.mode==='charging'){
      this.rest-=dt;if(this.rest>1e-7)return;
      this.route??=new VillaVacuumRoute(this.floor); // Isolated furnishings fixtures have no external models.
      this.lanes=this.route.lanes(this.completedTours,this.fixedPass);this.cleaned=this.skipped=this.lane=0;this.crossing=false;
      this.mode='undocking';this.select(stage);return;
    }
    if(this.mode==='undocking'||this.mode==='docking'){
      const out=this.mode==='undocking',p=this.position,target=out?stage:berth;
      // Depart backwards, facing the contacts. On return align on bare floor,
      // then inch straight into the cheeks at yaw 0, with the rear brush stopped.
      const z=p.z+Math.sign(target.z-p.z)*Math.min(Math.abs(target.z-p.z),(out?.23:.15)*dt);
      if(!this.pass(p.x,p.z,D.x,z)){this.held=true;return;}
      this.held=false;
      if(!this.turn(0,dt))return;
      this.dockMove(z);
      if(z===target.z){
        if(out){this.mode='cleaning';this.laneTarget();}
        else{this.mode='charging';this.completedTours++;this.rest=48;this.select(null);}
      }return;
    }
    const goal=this.target;if(!goal)return;
    if(this.held){
      const next=this.path[this.next];
      // Somebody stepping clear resumes on THIS frame; do not replay the
      // time spent yielding or rebuild the world to deal with a single pet.
      if(next){const p=this.position,dx=next.x-p.x,dz=next.z-p.z,n=Math.hypot(dx,dz),f=Math.min(1,.045/(n||1));
        if(this.pass(p.x,p.z,p.x+dx*f,p.z+dz*f)){this.held=false;this.wait=0;}}
      if(this.held){this.waitOrReplan(dt);return;}
    }
    if(!this.path.length){
      const route=this.route!.path(this.position,goal,this.pass);
      if(!route){this.waitOrReplan(dt);return;}
      this.path=route;this.next=0;
    }
    const p=this.position,to=this.path[this.next],dx=to.x-p.x,dz=to.z-p.z,length=Math.hypot(dx,dz);
    if(length<1e-7){if(++this.next===this.path.length)this.finishLeg();return;}
    const step=Math.min(dt*VACUUM_SPEED,length),f=step/length,x=step===length?to.x:p.x+dx*f,z=step===length?to.z:p.z+dz*f;
    if(!this.floor.clear(p.x,p.z,x,z)||!this.pass(p.x,p.z,x,z)){this.waitOrReplan(dt);return;}
    this.brushRunning=this.mode==='cleaning';
    if(!this.turn(Math.atan2(dx,dz),dt))return;
    this.move(x,z,this.floor.height(x,z));
    if(step===length && ++this.next===this.path.length)this.finishLeg();
  }
  update(time:number,visitor?:VillaPosition,pets?:VillaPetsState){
    if(!Number.isFinite(time))return;
    const dt=time-this.lastTime;
    // Current/CCTV/cached frames often share a second; stale pictures cannot
    // reverse motion. A clock discontinuity reanchors, never consumes a journey.
    if(Math.abs(dt)>.51){this.lastTime=time;return;}
    if(dt<=0)return;this.lastTime=time;this.visitor=visitor;this.pets=pets;
    const steps=Math.ceil(dt/.10);
    for(let i=0;i<steps;i++){
      this.tick(dt/steps);if(this.brushRunning)this.brushAngle=(this.brushAngle+10*dt/steps)%(Math.PI*2);
    }
  }
  probe(){
    const p=this.position,c=Math.cos(this.yaw),s=Math.sin(this.yaw);
    let padGap=0;
    const pc=Math.cos(this.pitch),ps=Math.sin(this.pitch),ly=VACUUM_LUG.y+this.lugLift;
    const y=p.y+ly*pc-VACUUM_LUG.z*ps,z=ly*ps+VACUUM_LUG.z*pc;
    for(const k of [-1,1])padGap=Math.max(padGap,Math.hypot(p.x+k*D.lugX*c+z*s-(D.x+k*D.lugX),p.z-k*D.lugX*s+z*c-D.padZ,y-D.padY));
    const lane=this.lanes[this.lane],to=this.path[this.next]??this.target;
    const along=lane && to && (lane.from.z===lane.to.z ? Math.abs(p.z-lane.to.z)<.001 && Math.abs(to.z-lane.to.z)<.001 : Math.abs(p.x-lane.to.x)<.001 && Math.abs(to.x-lane.to.x)<.001);
    const stroke=this.mode==='cleaning'&&this.crossing&&!!along;
    return {phase:this.held?'yielding' as const:this.mode,room:vacuumRoom(p.x,p.z),position:{...p},yaw:this.yaw,pitch:this.pitch,brushAngle:this.brushAngle,brushRunning:this.brushRunning,
      distance:this.distance,completedTours:this.completedTours,cleanProgress:{done:this.cleaned,total:this.lanes.length,skipped:this.skipped,stroke,edge:stroke&&!!lane?.edge},
      dock:{x:D.x,y:vacuumRampY(D.z),z:D.z,contact:padGap<.0005,padGap},target:this.target?{...this.target}:null,searches:this.route?.searches??0};
  }
}
