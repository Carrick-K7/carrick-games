import {describe,it,expect} from 'vitest';
import {GrandJournal,VILLA_GRAND_JOURNAL} from '../src/villaGrandJournal.js';
import {createVillaGrandJetFlight} from '../src/villaGrandJetFlight.js';
import {GRAND_TOURS,getGrandTour} from '../src/villaGrandTour.js';

function memory(initial=''){
  let raw=initial,writes=0;
  return {
    get writes(){return writes;},
    getItem(key:string){expect(key).toBe(VILLA_GRAND_JOURNAL);return raw;},
    setItem(key:string,item:string){expect(key).toBe(VILLA_GRAND_JOURNAL);raw=item;writes++;}
  };
}

describe('The G700 flight log',()=>{
  it('restores a selected route and logs only real takeoffs followed by a landing and parking',()=>{
    const f=createVillaGrandJetFlight(),local=memory(),j=new GrandJournal(f,local);
    expect(j.choose(f,'imaginary')).toBe(false);expect(local.writes).toBe(0);
    const choice=GRAND_TOURS[1];
    expect(j.choose(f,choice.id)).toBe(true);
    expect(local.writes).toBe(1);
    f.phase='taxi';f.distance=800;
    j.update(f,2,1320,true,false);
    f.phase='parked';expect(j.update(f,1,1340,true,false)).toBe(false);
    expect(local.writes).toBe(1);
    f.airborne=true;f.phase='takeoff';f.distance=900;
    expect(j.update(f,1.25,1430.5,false,false)).toBe(false);
    f.distance=1200;f.phase='scenic';j.update(f,1.25,10,true,true);
    f.distance=4100;j.update(f,10,11,true,true);
    f.airborne=false;f.phase='landing';f.landings++;
    expect(j.update(f,3,12,false,false)).toBe(false);
    expect(j.entries).toHaveLength(0);
    f.phase='parked';f.distance+=1050;
    expect(j.update(f,.5,13,false,false)).toBe(true);
    expect(j.update(f,.5,13,false,false)).toBe(false);
    expect(local.writes).toBe(2);
    const fresh=createVillaGrandJetFlight(),again=new GrandJournal(fresh,local);
    expect(getGrandTour(fresh).id).toBe(choice.id);
    expect(again.entries).toEqual([{route:choice.id,metres:3200,seconds:13,minute:1430,night:true,crew:true}]);
  });
  it('ignores resets and caps history at the eight latest arrivals',()=>{
    const f=createVillaGrandJetFlight(),local=memory(),j=new GrandJournal(f,local);
    f.airborne=true;j.update(f,2,55,false,false);
    const b=createVillaGrandJetFlight();
    j.update(b,2,55,false,false);
    expect(j.underway).toBeNull();expect(local.writes).toBe(0);
    for(let i=0;i<10;i++){
      b.airborne=true;b.phase='scenic';j.update(b,1,i,false,true);b.distance+=500;
      j.update(b,2,1,false,true);
      b.airborne=false;b.phase='parked';b.landings++;
      expect(j.update(b,1,75,false,false)).toBe(true);
    }
    expect(j.entries.map(e=>e.minute)).toEqual([9,8,7,6,5,4,3,2]);
  });
  it('rejects unknown routes and malformed, incompatible, oversize or unavailable local data',()=>{
    for(const value of ['oops','1'.repeat(17500),'null','{"schema":2,"log":[]}',
      '{"schema":1,"preferred":"elsewhere","log":[{},null,0,{"route":"elsewhere"}]}']){
      const f=createVillaGrandJetFlight(),j=new GrandJournal(f,memory(value));
      expect(j.entries).toEqual([]);expect(getGrandTour(f).id).toBe(GRAND_TOURS[0].id);
    }
    const f=createVillaGrandJetFlight(),j=new GrandJournal(f,{
      getItem(){throw Error('blocked');},setItem(){throw Error('full');}
    });
    expect(j.choose(f,GRAND_TOURS[1].id)).toBe(true);
    expect(j.saved).toBe(false);expect(getGrandTour(f).id).toBe(GRAND_TOURS[1].id);
  });
});
