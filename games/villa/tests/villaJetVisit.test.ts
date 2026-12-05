import {describe,expect,it} from 'vitest';
import {VillaJetVisit} from '../src/villaJetVisit.js';
import {VILLA_EXECUTIVE_JET as jet,VILLA_EXECUTIVE_JET_STEPS} from '../src/villaExecutiveJetModelDatums.js';
import {EXECUTIVE_CABIN_LAYOUT as cabin} from '../src/villaExecutiveCabinLayout.js';

const dt=1/60;
describe('a real human path between the south apron and pilot seat',()=>{
  it('walks the deployed tread heights in both directions and sits past the seat back, without a camera cut',()=>{
    const v=new VillaJetVisit(),land={...jet.door.foot,x:jet.door.foot.x-.08};expect(v.board(land,1.60)).toBe(true);
    expect(v.board(land,1.60)).toBe(false);expect(v.enterPilotSeat()).toBe(false);const waiting={...v.eye};
    for(let j=0;j<38;j++)v.advance(dt);expect(v.eye).toEqual(waiting);expect(v.door).toBeLessThan(1);expect(v.readyToFly).toBe(false);
    const climb=new Set<number>(),descend=new Set<number>();let last={...v.eye};
    const trace=(seen:Set<number>)=>{const p=v.eye;expect(Math.hypot(last.x-p.x,last.y-p.y,last.z-p.z)).toBeLessThan(dt*1.19);last={...p};
      VILLA_EXECUTIVE_JET_STEPS.forEach((s,j)=>{if(Math.abs(p.x-s.x)<.021 && Math.abs(p.y-cabin.standingEyeHeight-s.y)<.022)seen.add(j);});};
    for(let i=0;i<400&&v.phase!=='cabin';i++){v.advance(dt);trace(climb);}
    expect(climb.size).toBe(7);expect(v.phase).toBe('cabin');expect(v.door).toBe(1);expect(v.leave()).toBe(false);
    expect(v.eye).toMatchObject({x:cabin.entry.x,y:cabin.entry.y+cabin.standingEyeHeight,z:cabin.entry.z});
    for(let i=0;i<110;i++)v.walk(1,0,0,dt);expect(v.action).toBe('pilot');expect(v.enterPilotSeat()).toBe(true);
    last={...v.eye};for(let i=0;i<240&&v.phase!=='pilot';i++){v.advance(dt);trace(new Set());}
    expect(v.eye).toEqual({x:cabin.driverEye.x,y:cabin.driverEye.y,z:cabin.driverEye.z});expect(v.door).toBe(0);expect(v.readyToFly).toBe(true);
    expect(v.leave()).toBe(false);expect(v.stand()).toBe(true);
    for(let i=0;i<150&&v.phase!=='cabin';i++)v.advance(dt);
    for(let i=0;i<100&&v.eye.z<cabin.entry.z-.012;i++)v.walk(-1,0,0,dt);
    for(let i=0;i<42;i++)v.walk(0,-1,0,dt);expect(v.action).toBe('door');expect(v.leave()).toBe(true);
    last={...v.eye};for(let i=0;i<340&&v.phase!=='outside';i++){v.advance(dt);trace(descend);}
    expect(descend.size).toBe(7);expect(v.phase).toBe('outside');expect(v.eye).toMatchObject({x:jet.door.foot.x,z:jet.door.foot.z,y:cabin.standingEyeHeight});
    for(let i=0;i<80;i++)v.advance(dt);expect(v.door).toBe(0);expect(v.readyToFly).toBe(false);
  });
  it('never ages a queued step, moves a foot or operates a door on a paused/invalid clock',()=>{
    const v=new VillaJetVisit();v.board(jet.door.foot,1.58);const snapshot=JSON.stringify(v);
    for(const t of [0,-.05,NaN,Infinity])expect(v.advance(t)).toBe(null);expect(JSON.stringify(v)).toBe(snapshot);
  });
});
