import { describe, expect, it } from 'vitest';
import { createHoliday, advanceHoliday, enterHoliday, exitHoliday, holidayAction, holidayHud,
  holidayKinds, holidaySpots, holidayTarget, holidayView, type VillaHoliday } from '../src/villaHoliday';
import { VILLA_HOLIDAY_KEY } from '../src/villaHolidayBook';
import { villaSupportAt } from '../src/villaWorld';
import { VILLA_GOLF } from '../src/villaSouth';
import type { HolidayKind } from '../src/villaHolidayTypes';

function fixture(){
  const db=new Map<string,string>();
  const store={getItem:(k:string)=>db.get(k)??null,setItem:(k:string,v:string)=>db.set(k,v)};
  const h=createHoliday(store),lids=[false,true,false];
  const at=(kind:HolidayKind,id?:number,resume=false)=>{
    const p=holidaySpots(kind).find(pt=>id==null||pt.id===id)!;
    expect(enterHoliday(h,p,lids,resume)).toBe(true);
    expect(holidayView(h)).toBeTruthy();
    expect(holidayHud(h,false).title).not.toBe(holidayHud(h,true).title);
  };
  const advance=(steps:number,side=0,forward=0)=>{
    for(let i=0;i<steps;i++)advanceHoliday(h,.05,{side,forward,rain:false},lids);
  };
  const act=(id:Parameters<typeof holidayAction>[1]='primary')=>holidayAction(h,id,lids);
  const exit=()=>exitHoliday(h,lids);
  return {db,store,h,lids,at,advance,act,exit};
}
describe('One day, one basket',()=>{
  it('keeps dry approaches on real ground and finds the same activity from a walk',()=>{
    let n=0;
    for(const k of holidayKinds)for(const p of holidaySpots(k)){
      expect(villaSupportAt(p.x,p.z,p.y),k+'/'+p.id).not.toBeNull();
      expect(holidayTarget(p),k+'/'+p.id).toMatchObject({kind:k,id:p.id});n++;
    }
    expect(n).toBe(44);
    expect(holidayTarget({x:0,y:3.6,z:0})).toBeNull();
  });
  it('harvests, waters, lands a fish, takes it to a grill, then eats on the south meadow',()=>{
    const {h,store,lids,at,act,exit,advance}=fixture();
    at('orchard',2);act();act();exit();
    at('beds',0);act();act();act();exit();
    at('stream');act();advance(57);expect(h.leisure.phase).toBe('bite');
    act();act();act();act();advance(28);expect(h.leisure.phase).toBe('caught');exit();
    expect(h.book.basket).toEqual({fruit:1,vegetables:1,fish:1,meals:0});
    at('grill',0);expect(lids[0]).toBe(true);
    act();advance(50);act();advance(50);act();exit();
    expect(lids).toEqual([false,true,false]);
    const reloaded=createHoliday(store);
    expect(reloaded.book.basket).toEqual({fruit:1,vegetables:1,fish:0,meals:1});
    expect(reloaded.leisure.prepared).toEqual(['fish']);
    expect(reloaded.leisure.prepared).toBe(reloaded.book.prepared);
    at('meadow');act();advance(30);exit();expect(h.book.basket.meals).toBe(0);
    at('pool');act();advance(110,.2,.85);act('secondary');
    expect(h.leisure.raft.anchored).toBe(true);exit();
    expect(holidayView(h)).toBeNull();expect(h.leisure.phase).toBe('idle');
    const visit=createHoliday(store);expect(visit.focus).toBeNull();expect(visit.book.basket).toEqual(h.book.basket);
  });
  it('restarts from an unfinished hole with the completed holes intact, including the back-to-front crossover',()=>{
    const {h,at,exit,store,db,lids}=fixture();
    const play=(v:VillaHoliday,n:number)=>{
      let swings=0;
      for(let step=0;step<20000&&v.golf.scores.filter(Boolean).length<n;step++){
        if(v.golf.phase==='aim'){
          holidayAction(v,'secondary',lids);holidayAction(v,'primary',lids);swings++;
        }
        if(v.golf.phase==='holed'||v.golf.phase==='rest')holidayAction(v,'primary',lids);
        advanceHoliday(v,.05,{side:0,forward:0,rain:false},lids);
      }
      expect(swings).toBeGreaterThan(0);expect(v.golf.scores.filter(Boolean)).toHaveLength(n);
    };
    at('golf',10);play(h,9);expect(h.book.next).toBe(1);exit();
    const visit=createHoliday(store);expect(visit.book.current).toEqual(h.golf.scores);
    expect(enterHoliday(visit,holidaySpots('golf')[0],lids,true)).toBe(true);
    play(visit,18);expect(visit.golf.phase).toBe('complete');
    expect(visit.book.best).toEqual(visit.book.last);expect(visit.book.rounds).toBe(1);
    expect(visit.book.last.every((n,i)=>n>0&&n<VILLA_GOLF[i].par+5)).toBe(true);
    for(let i=0;i<20;i++)advanceHoliday(visit,.05,{side:0,forward:0,rain:false},lids);
    expect(JSON.parse(db.get(VILLA_HOLIDAY_KEY)!).rounds).toBe(1);
  });
  it('can drive to the resting ball without changing the shot or score',()=>{
    const {h,at,act,advance}=fixture();at('golf');
    act();advance(460);expect(h.golf.phase).toBe('rest');
    const ball={...h.golf.ball};expect(act('cart')).toBe(true);advance(2200);
    expect(h.buggy.left).toBe(0);expect(h.buggy.blocked).toBe(false);
    expect(Math.hypot(h.buggy.x-ball.x,h.buggy.z-ball.z)).toBeGreaterThan(3.8);
    act();
    expect(h.buggy.active).toBe(false);expect(h.golf.phase).toBe('aim');
    expect(h.golf.ball.x).toBeCloseTo(ball.x,6);expect(h.golf.strokes).toBe(1);
  });
});
