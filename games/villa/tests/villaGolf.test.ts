import { describe, expect, it } from 'vitest';
import {
  advanceGolf, createVillaGolf, GOLF_CLUBS, golfAction, golfHud, golfSpot, golfTarget,
  golfView, leaveGolf, startGolf, type VillaGolfState,
} from '../src/villaGolf.js';
import { GOLF_CUP, GOLF_FIELDS, GOLF_RADIUS, golfHeight, golfLieAt, golfSolid } from '../src/villaGolfCourse.js';
import { distance, PUTTER, WEDGE } from '../src/villaGolfPhysics.js';
import { southHeight, VILLA_GOLF } from '../src/villaSouth.js';

const still={aim:0,power:0,rain:false};
function ready(n=1){const s=createVillaGolf();startGolf(s,n);return s;}
function shoot(s:VillaGolfState,dt=.05){
  const events=new Set<string>(),n=s.strokes;
  expect(golfAction(s,'swing')).toBe(true);
  expect(s.event).toBe('strike');expect(s.strokes).toBe(n+1);
  const play={...still,rain:s.rain};
  for(let i=0;i<Math.ceil(20/dt)&&(s.phase==='flight'||s.phase==='roll');i++){
    advanceGolf(s,dt,play);
    events.add(s.event);
    if(!Number.isFinite(s.ball.x+s.ball.y+s.ball.z))throw Error('Non-finite golf ball');
  }
  expect(['rest','holed','complete']).toContain(s.phase);
  return events;
}

describe('Two returning nines, measured stroke by stroke',()=>{
  for(const assisted of [false,true])for(const rain of [false,true]){
    it((assisted?'Wind-adjusted':'Ordinary')+' round in '+(rain?'rain':'sun')+' holes out all 18 without a pickup',()=>{
      const n=assisted?10:1,s=ready(n);
      let shots=0,putts=0;
      for(let i=0;i<18;i++){
        const number=(n-1+i)%18+1,h=VILLA_GOLF[number-1];
        expect(s.hole).toBe(number);
        expect(distance(s.ball,h.tee)).toBeLessThan(.01);
        expect(golfTarget(golfSpot(s))).toBe(number);
        expect(golfTarget({...h.tee,y:155})).toBeNull();
        expect(s.phase).toBe('aim');
        expect(s.strokes).toBe(0);
        for(let j=1;j<=h.par+5;j++){
          advanceGolf(s,.02,{...still,rain});
          if(assisted)expect(golfAction(s,'align')).toBe(true);
          if(s.club===PUTTER)putts++;
          shots++;
          expect(s.scores[number-1]).toBe(0);
          shoot(s);
          expect(s.strokes).toBe(j);
          if(s.phase!=='rest')break;
          expect(distance(s.ball,h.green)).toBeGreaterThan(.01);
          expect(golfAction(s,'continue')).toBe(true);
        }
        expect(s.phase).toBe(i===17?'complete':'holed');
        expect(s.event).toBe(i===17?'complete':'cup');
        expect(s.impact).toBeTruthy();
        expect(distance(s.ball,h.green)+GOLF_RADIUS).toBeLessThan(GOLF_CUP);
        expect(s.ball.y+GOLF_RADIUS).toBeLessThan(golfHeight(h.green));
        expect(s.scores[number-1]).toBe(s.strokes);
        expect(golfAction(s,'continue')).toBe(i<17);
      }
      expect(s.scores.reduce((a,b)=>a+b)).toBe(shots);
      expect(s.scores.slice(0,9).every(x=>x>0)).toBe(true);
      expect(s.scores.slice(9).every(x=>x>0)).toBe(true);
      expect(putts).toBeGreaterThanOrEqual(18);
      expect(golfHud(s,true).title).toContain('18');
      expect(golfHud(s,false).detail).toContain(String(shots));
      expect(golfAction(s,'swing')).toBe(false);
      leaveGolf(s);
      expect(golfView(s)).toBeNull();
    });
  }
  it('resumes from a partially played card at any tee, skips recorded holes and includes both nines only once',()=>{
    const s=ready(17);
    s.scores.splice(0,18,...VILLA_GOLF.map(h=>[1,17].includes(h.number)?0:h.par));
    for(const h of [17,1]){
      expect(s.hole).toBe(h);
      for(let i=0;i<10;i++){
        golfAction(s,'align');shoot(s);
        if(s.phase!=='rest')break;
        golfAction(s,'continue');
      }
      expect(s.scores[h-1]).toBeGreaterThan(0);
      expect(golfAction(s,'continue')).toBe(h===17);
    }
    expect(s.phase).toBe('complete');
    expect(s.scores[17]).toBe(4);
    startGolf(s,NaN);expect(s.scores.every(n=>n===0)).toBe(true);expect(s.hole).toBe(1);
  });
});

describe('Shot physics and control',()=>{
  it('carries, bounces and rolls to the same place at different presentation rates',()=>{
    const results=[20,60,144].map(rate=>{
      const s=ready();
      const events=shoot(s,1/rate);
      expect(events.has('bounce')&&events.has('roll')).toBe(true);
      expect(s.carry).toBeGreaterThan(190);
      expect(distance(s.origin,s.ball)).toBeGreaterThan(s.carry);
      expect(s.bounces).toBeGreaterThan(0);
      expect(Math.abs(s.ball.x-s.origin.x)).toBeGreaterThan(.2);
      expect(s.ball.y).toBeCloseTo(golfHeight(s.ball)+GOLF_RADIUS,8);
      return s.ball;
    });
    expect(results[0]).toEqual(results[1]);expect(results[0]).toEqual(results[2]);
  });
  it('responds to club, strength, direction and wind correction without steering a ball already in flight',()=>{
    const s=ready(1),first=s.forecast,initial=s.heading;
    expect(golfAction(s,'next')).toBe(true);
    expect(s.forecast).toBeLessThan(first);
    const clubDistance=s.forecast;
    advanceGolf(s,.15,{...still,aim:1,power:-1});
    expect(s.forecast).toBeLessThan(clubDistance);
    expect(s.heading).toBeLessThan(initial);
    expect(s.assisted).toBe(false);
    expect(golfHud(s,true).detail).toContain(GOLF_CLUBS[s.club].zh);
    expect(golfAction(s,'align')).toBe(true);
    expect(s.assisted).toBe(true);
    expect(Math.abs(s.heading-initial)).toBeGreaterThan(.001);
    const p={...s.ball};golfAction(s,'swing');
    const entry=JSON.stringify(s);
    for(const invalid of [0,-1,NaN,Infinity])advanceGolf(s,invalid,still);
    expect(JSON.stringify(s)).toBe(entry);
    for(const action of ['swing','next','prev','align','continue','pickup'] as const)
      expect(golfAction(s,action)).toBe(false);
    advanceGolf(s,.1,still);expect(s.ball).toEqual(p);
    const h=s.heading,w={...s.wind};
    for(let i=0;i<10;i++)advanceGolf(s,.05,{rain:true,aim:1,power:-1});
    expect(s.ball.y).toBeGreaterThan(p.y+2);
    expect(s.heading).toBe(h);expect(s.wind).toEqual(w);
    leaveGolf(s);expect(s.shot).toBeNull();expect(golfAction(s,'swing')).toBe(false);
  });
  it('takes power off in a bunker, offers a sand wedge and allows a real escape',()=>{
    const s=ready(3);
    for(let i=0;i<3;i++)advanceGolf(s,.05,{...still,aim:1,power:-1});
    shoot(s);
    expect(s.event).toBe('sand');expect(s.lie).toBe('sand');expect(s.penalties).toBe(0);
    golfAction(s,'continue');expect(s.club).toBe(WEDGE);
    golfAction(s,'align');shoot(s);
    expect(s.lie).not.toBe('sand');
    expect(s.strokes).toBe(2);
  });
  for(const n of [8,14,17])it('penalises a real splash on '+n+' once, returns to the bank and clears the water on the next approach',()=>{
    const s=ready(n);
    for(let i=0;i<4;i++)advanceGolf(s,.05,{...still,aim:1});
    shoot(s);
    expect(s.event).toBe('water');
    expect(golfLieAt(s.impact!)).toBe('water');
    expect(golfSolid(s.ball,0,.25,.25)).toBe(false);
    expect(distance(s.ball,s.origin)).toBeLessThan(distance(s.impact!,s.origin));
    expect(distance(s.ball,s.impact!)).toBeGreaterThan(1);
    expect(golfHud(s,false).detail).toContain('+1');
    advanceGolf(s,.1,still);advanceGolf(s,.1,still);
    expect(s.penalties).toBe(1);expect(s.strokes).toBe(2);
    const spot=golfSpot(s);
    expect(spot.y).toBe(southHeight(spot.x,spot.z));
    expect(golfSolid(spot,0,.25,.25)).toBe(false);
    golfAction(s,'continue');golfAction(s,'align');
    shoot(s);expect(s.penalties).toBe(1);expect(s.strokes).toBe(3);
    expect(s.event).not.toBe('water');
    expect(distance(s.ball,GOLF_FIELDS[n-1].green)).toBeLessThan(65);
  });
  it('distinguishes crown contact from a shot outside the playable hole',()=>{
    const t=ready();
    for(let i=0;i<6;i++)advanceGolf(t,.05,{...still,aim:-1});
    expect(shoot(t).has('tree')).toBe(true);expect(t.penalties).toBe(0);
    const s=ready();
    for(let i=0;i<15;i++)advanceGolf(s,.05,{...still,aim:-1});
    shoot(s);
    expect(s.event).toBe('out');expect(s.penalties).toBe(1);
    expect(distance(s.ball,s.origin)).toBeLessThan(.001);
  });
  it('allows a light tap, a missed line and a putt too fast to drop',()=>{
    for(const kind of ['tap','wide','fast']){
      const s=ready(3);golfAction(s,'align');shoot(s);golfAction(s,'continue');
      expect(s.club).toBe(PUTTER);const d=distance(s.ball,VILLA_GOLF[2].green);
      for(let i=0;i<45;i++)advanceGolf(s,.05,{...still,aim:kind==='wide'?1:0,power:kind==='tap'?-1:kind==='fast'?1:0});
      shoot(s);
      expect(s.phase).toBe('rest');expect(s.scores[2]).toBe(0);
      if(kind==='fast')expect(distance(s.origin,s.ball)).toBeGreaterThan(d+4);
      if(kind==='tap'){
        expect(distance(s.origin,s.ball)).toBeGreaterThan(0);
        expect(distance(s.origin,s.ball)).toBeLessThan(.04);
      }
    }
  });
  it('records the same upper limit on pickup or reaching par plus five and never charges again on repeat',()=>{
    const pickup=ready(2);
    expect(golfAction(pickup,'pickup')).toBe(true);
    expect(pickup.scores[1]).toBe(10);expect(golfAction(pickup,'pickup')).toBe(false);
    const g=ready(3);
    for(let i=0;i<8;i++){
      for(let k=0;k<30;k++)advanceGolf(g,.1,{...still,power:-1});
      shoot(g);
      if(i<7)golfAction(g,'continue');
    }
    expect(g.event).toBe('limit');expect(g.scores[2]).toBe(8);
    expect(golfAction(g,'swing')).toBe(false);
  });
});
