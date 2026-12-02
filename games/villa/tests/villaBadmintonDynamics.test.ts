import { describe, expect, it } from 'vitest';
import { VILLA_WALK_SPEED } from '../src/villaActivities.js';
import { moveVillaPlayer, type VillaPosition } from '../src/villaWorld.js';
import { VILLA_BADMINTON as B, VILLA_BADMINTON_COLLIDERS as solids, advanceVillaBadminton as advance, createVillaBadminton as fresh,
  interactVillaBadminton as use, leaveVillaBadminton as leave, villaBadmintonGuidance as guidance, villaBadmintonPrompt as prompt,
  villaBadmintonReachable as reachable, type VillaBadmintonState } from '../src/villaBadminton.js';
const west=Math.PI/2, dt=1/60;
function walk(p:VillaPosition,to:{x:number;z:number},seconds:number) {
  const dx=to.x-p.x,dz=to.z-p.z,k=Math.min(1,VILLA_WALK_SPEED*seconds/(Math.hypot(dx,dz)||1));
  return moveVillaPlayer(p,dx*k,dz*k,solids);
}
function setup(reverse=false) {
  const s=fresh();let p:VillaPosition={...B.approach};expect(use(s,p,west)).toBe(true);
  const to={...B.serve,z:reverse?2*B.centre.z-B.serve.z:B.serve.z};
  for(let j=0;j<200;j++){p=walk(p,to,dt);advance(s,dt,p,west);}
  expect(p.x).toBeCloseTo(to.x,9);expect(p.z).toBeCloseTo(to.z,9);return {s,p};
}
function nextFeed(s:VillaBadmintonState,p:VillaPosition) {
  for(let i=0;i<300&&s.phase==='outbound';i++)advance(s,dt,p,west);
  expect(s.phase).toBe('inbound');
}
const meet=(s:VillaBadmintonState)=>({...s.receive,x:s.receive.x+.47,y:0});

describe('Villa foot-played shuttle practice',()=>{
  it('takes a racquet only from inside, carries the real shuttle and serves only from the east service box facing the net',()=>{
    const s=fresh();expect(prompt(s,B.approach,false)).toContain('racquet');
    expect(use(s,{...B.approach,x:B.bounds.maxX+.10},west)).toBe(false);expect(use(s,B.serve,west)).toBe(false);
    const {s:held,p}=setup();expect(held.phase).toBe('ready');expect(Math.hypot(held.shuttle.x-p.x,held.shuttle.z-p.z)).toBeLessThan(.55);
    const off={...p,x:B.centre.x+1};expect(use(held,off,west)).toBe(false);expect(guidance(held,off,true)).toContain('发球区');
    expect(use(held,p,0)).toBe(false);expect(guidance(held,p,false)).toContain('Face west');
    const before={...held.shuttle},stance={...p};expect(use(held,p,west)).toBe(true);
    expect(held.shuttle).toEqual(before);expect(p).toEqual(stance);expect(held.shuttle.y).toBeLessThan(1.15);expect(held.velocity.x).toBeLessThan(0);
  });
  it.each([false,true])('plays eight human-paced returns from either service side (north=%s), without moving the visitor for them',reverse=>{
    const initial=setup(reverse),s=initial.s;let p=initial.p;expect(use(s,p,west)).toBe(true);
    let feedAge=0,reachAge=0,furthestSide=p.z,nearestSide=p.z,maxY=0,highestStep=0;
    for(let j=0;j<60*50 && s.rally<8;j++){
      if(s.phase==='inbound'){
        feedAge+=dt;
        // Human pacing: do not move until the trainer strikes + 300 ms, don't
        // sprint, then take another 150 ms to swing when the cork first enters reach.
        if(feedAge>.30)p=walk(p,meet(s),dt);
        if(reachable(s,p,west))reachAge+=dt;else reachAge=0;
        if(reachAge>.15){const before={...s.shuttle};expect(use(s,p,west)).toBe(true);expect(s.shuttle).toEqual(before);}
      }else{feedAge=reachAge=0;}
      const previous={...s.shuttle},stance={...p};advance(s,dt,p,west);
      expect(p).toEqual(stance);highestStep=Math.max(highestStep,Math.hypot(s.shuttle.x-previous.x,s.shuttle.y-previous.y,s.shuttle.z-previous.z));
      furthestSide=Math.max(furthestSide,p.z);nearestSide=Math.min(nearestSide,p.z);maxY=Math.max(maxY,s.shuttle.y);
      if(s.phase==='down')break;
    }
    expect(s.rally).toBe(8);expect(s.best).toBe(8);expect(s.misses).toBe(0);expect(furthestSide-nearestSide).toBeGreaterThan(2.35);
    expect(highestStep).toBeLessThan(.48);expect(maxY).toBeGreaterThan(3.5);expect(maxY).toBeLessThan(B.clearHeight-.3);
  });
  it('requires footwork, preserves a useful timed contact window, and separates a high drive from a low lift',()=>{
    const {s,p}=setup();use(s,p,west);nextFeed(s,p);const target=meet(s),far={...target,z:target.z-3.6};
    let first:VillaBadmintonState|undefined,last:VillaBadmintonState|undefined,window=0;
    for(let j=0;j<3*120 && s.phase==='inbound';j++){
      advance(s,1/120,target,west);expect(reachable(s,far,west)).toBe(false);expect(reachable(s,target,-west)).toBe(false);
      if(reachable(s,target,west)){first??=structuredClone(s);last=structuredClone(s);window+=1/120;}
    }
    expect(window).toBeGreaterThan(.35);expect(window).toBeLessThan(.75);
    expect(use(first!,target,west)).toBe(true);expect(use(last!,target,west)).toBe(true);
    expect(first!.shot).toBe('drive');expect(last!.shot).toBe('lift');expect(last!.velocity.y).toBeGreaterThan(first!.velocity.y+3);
  });
  it('shows player-relative footwork and accepts a slightly early swing without automating a distant return',()=>{
    const {s,p}=setup();use(s,p,west);nextFeed(s,p);const target=meet(s),history:VillaBadmintonState[]=[];
    expect(guidance(s,{...target,z:target.z+1.8},false)).toContain('right');expect(guidance(s,{...target,z:target.z-1.8},false)).toContain('left');
    const far=structuredClone(s);expect(use(far,target,west)).toBe(true);for(let i=0;i<3*120;i++)advance(far,1/120,target,west);expect(far.rally).toBe(0);expect(far.phase).toBe('down');
    for(let i=0;i<360 && s.phase==='inbound' && !reachable(s,target);i++){history.push(structuredClone(s));advance(s,1/120,target,west);}
    const early=history[history.length-10]!;expect(prompt(early,target,false)).toBe('');expect(use(early,target,west)).toBe(true);expect(early.event).toBe('swing');
    for(let i=0;i<17;i++)advance(early,1/120,target,west);expect(early.phase).toBe('outbound');expect(early.event).toBe('return');
  });
  it('does not invent an opponent touch: only a shot on the sliding face is returned; an over-angled shot lands wide',()=>{
    const {s,p}=setup();use(s,p,west+.70);const old=s.trainerZ;let previous=old,sawPlane=false;
    for(let j=0;j<450 && s.phase==='outbound';j++){
      advance(s,dt,p,west);expect(Math.abs(s.trainerZ-previous)).toBeLessThanOrEqual(3*dt+.00001);previous=s.trainerZ;
      if(s.shuttle.x<=B.trainer.x+.015)sawPlane=true;
    }
    expect(sawPlane).toBe(true);expect(s.feeds).toBe(0);expect(s.phase).toBe('down');expect(s.fault).toBe('wide');expect(s.misses).toBe(1);
    expect(Math.abs(s.trainerZ-old)).toBeGreaterThan(2);expect(s.shuttle.y).toBeCloseTo(B.shuttleRestY,8);expect(s.rally).toBe(0);
  });
  it('blocks low shots on the physical net, then drops them continuously to the floor rather than warping to a serve point',()=>{
    const {s,p}=setup();use(s,p,west);Object.assign(s.shuttle,{x:B.centre.x+.09,y:1.23,z:B.centre.z});Object.assign(s.velocity,{x:-7,y:-.25,z:0});
    advance(s,.025,p,west);expect(s.fault).toBe('net');expect(s.shuttle.y).toBeGreaterThan(1.20);expect(s.velocity.x).toBeGreaterThan(0);
    for(let i=0;i<120;i++)advance(s,dt,p,west);expect(s.phase).toBe('down');expect(s.feeds).toBe(0);expect(s.misses).toBe(1);expect(Math.abs(s.shuttle.x-B.centre.x)).toBeLessThan(.4);
  });
  it('settles a missed feed once, requires a nearby pickup and resumes/re-racks with the visitor still standing in place',()=>{
    const initial=setup(),s=initial.s;let p=initial.p;use(s,p,west);
    for(let j=0;j<6*60;j++)advance(s,dt,p,west);
    expect(s.phase).toBe('down');expect(s.misses).toBe(1);expect(s.event).toBe('miss');expect(guidance(s,p,false)).toContain('Grounded');
    const grounded={...s.shuttle};advance(s,2,p,west);expect(s.shuttle).toEqual(grounded);expect(s.misses).toBe(1);
    const away={...p,z:B.centre.z-2.4};expect(use(s,away,west)).toBe(false);
    for(let j=0;j<180;j++)p=walk(p,grounded,dt);
    expect(prompt(s,p,true)).toContain('拾起');const old={...p};expect(use(s,p,west)).toBe(true);expect(s.phase).toBe('ready');expect(p).toEqual(old);
    for(let j=0;j<150;j++){p=walk(p,B.serve,dt);advance(s,dt,p,west);}expect(use(s,p,west)).toBe(true);expect(s.phase).toBe('outbound');
    leave(s);expect(s.phase).toBe('idle');expect(s.shuttle).toEqual(B.rack);expect(s.misses).toBe(1);
    expect(use(s,B.approach,west)).toBe(true);expect(use(s,B.approach,west)).toBe(true);expect(s.phase).toBe('idle');
  });
  it('pauses every part of a live flight at zero dt and bounds a suspended-tab step to 150 ms',()=>{
    const {s,p}=setup();use(s,p,west);advance(s,.12,p,west);
    const before=structuredClone(s);for(const dt of [0,-1,NaN,Infinity])advance(s,dt,{...p,x:0},-.9);expect(s).toEqual(before);
    const capped=structuredClone(s),partitioned=structuredClone(s);advance(s,99,p,west);advance(capped,.15,p,west);
    for(let i=0;i<18;i++)advance(partitioned,1/120,p,west);
    expect(s).toEqual(capped);expect(s.shuttle.x).toBeCloseTo(partitioned.shuttle.x,11);expect(s.shuttle.y).toBeCloseTo(partitioned.shuttle.y,11);
    advance(s,dt,{...B.entrance,z:B.entrance.z+.07},west);expect(s.phase).toBe('idle');
  });
});
