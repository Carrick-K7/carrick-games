import { describe, expect, it, vi } from 'vitest';
import { advanceVillaHouseClock, createVillaHouseClock, customVillaTime, type VillaLifeMoment } from '../src/villaHouseClock';
import { VILLA_FEEDER_CAPACITY as CAP, VILLA_FEEDER_SCHEDULE, VILLA_FEEDER_STORAGE_KEY as KEY, VillaPetFeeders } from '../src/villaPetFeeders';
import { VILLA_PET_FEEDER_SITES as sites } from '../src/villaPetFeederLayout';

const t=(minute:number,dayKey=100,discontinuity=0,mode:VillaLifeMoment['mode']='real'):VillaLifeMoment=>({mode,dayKey,minute,discontinuity});
function store(initial: string|null=null) {
  let raw=initial;
  return { getItem:vi.fn((key:string)=>{expect(key).toBe(KEY);return raw;}), setItem:vi.fn((key:string,next:string)=>{expect(key).toBe(KEY);raw=next;}), raw:()=>raw };
}
function cross(f:VillaPetFeeders, minute:number, day=100, token=0) { f.advance(t(minute-1,day,token));f.advance(t(minute,day,token)); }

const dogTime=450, birdTime=420;

it('keeps six legacy bins in place and extends a single owner transaction to both dogs',()=>{
  const live=store();
  const f=new VillaPetFeeders(live);
  cross(f,dogTime);
  const first=f.offer('dog')!,second=f.offer('dog-teddy')!;
  expect(first.food).toBe('dog-kibble');
  expect(second.food).toBe(first.food);
  expect(first.x).not.toBe(second.x);
  expect(f.take('dog',second)).toBe(false);
  const v2=JSON.parse(live.raw()!);
  expect(v2.stock).toEqual([CAP-1,CAP,CAP,CAP,CAP,CAP]);
  expect(v2.teddy).toEqual({stock:CAP-1,tray:second.token,paired:true});
  const reload=new VillaPetFeeders(live);
  expect(reload.snapshot().last?.portions).toBe(2);
  expect(reload.take('dog-teddy',second)).toBe(true);
  expect(reload.offer('dog')).toEqual(first);
  expect(new VillaPetFeeders(live).offer('dog-teddy')).toBeNull();

  // Actual prior-version layout. Expanding the household never replays
  // old meal ticks or clears the inherited serving and replenishment mark.
  delete v2.teddy;
  const old=store(JSON.stringify(v2)), upgraded=new VillaPetFeeders(old);
  expect(upgraded.offer('dog')).toEqual(first);
  expect(upgraded.snapshot().stocks['dog-teddy']).toBe(CAP);
  cross(upgraded,dogTime);
  expect(upgraded.offer('dog-teddy')).toBeNull();
  cross(upgraded,1080);
  expect(upgraded.offer('dog-teddy')).not.toBeNull();
  expect(upgraded.offer('dog')).toEqual(first);
  expect(upgraded.snapshot().last?.portions).toBe(1);
});
describe('local civil feeder ledger and physical inventory',()=>{
  it('publishes each local hour and independent type, next across midnight, and no fictional delivery',()=>{
    const f=new VillaPetFeeders(null);
    expect(VILLA_FEEDER_SCHEDULE.map(s=>[s.kind,s.minute])).toEqual([['parrot',420],['dog',450],['cat',465],['parrot',960],['dog',1080],['cat',1095],['rabbit',1110]]);
    expect(f.snapshot().last).toBeNull();expect(f.snapshot().next).toBeNull();
    f.advance(t(419));expect(f.snapshot().next).toEqual({kind:'parrot',minute:420,dayKey:100});
    f.advance(t(421));expect(f.snapshot().last).toEqual({kind:'parrot',minute:421,scheduledMinute:420,dayKey:100,portions:2});
    expect(f.snapshot().next).toEqual({kind:'dog',minute:450,dayKey:100});
    f.advance(t(1439));expect(f.snapshot().next).toEqual({kind:'parrot',minute:420,dayKey:101});
    f.advance(t(0,101));expect(f.snapshot().last?.minute).toBe(421);
    expect(f.offer('dog')).toBeNull();expect(f.offer('parrot')?.food).toBe('bird-mix');
    const copy=f.snapshot();copy.stocks.dog=0;copy.bowls.cat=true;copy.last!.minute=0;
    expect(f.snapshot().stocks.dog).toBe(CAP);expect(f.snapshot().bowls.cat).toBe(false);expect(f.snapshot().last!.minute).toBe(421);
  });
  it.each(['first','discontinuity','mode','long jump','years away','resume','invalid then re-enter'] as const)('never dispatches on %s, including an exact landing',reason=>{
    const f=new VillaPetFeeders(null), after=t(dogTime,reason==='years away'?50_000:100,reason==='discontinuity'?1:0,reason==='mode'?'custom':'real');
    if(reason!=='first') f.advance(t(reason==='long jump'?dogTime-3:dogTime-1));
    if(reason==='resume')f.resync();
    if(reason==='invalid then re-enter')f.advance(t(NaN));
    f.advance(after);f.advance(after);
    expect(f.offer('dog')).toBeNull();expect(f.snapshot().last).toBeNull();expect(f.snapshot().stocks.dog).toBe(CAP);
    // That skipped, exact landing cannot be replayed by winding back and passing it a second time.
    f.advance({...after,minute:dogTime-1});f.advance(after);expect(f.offer('dog')).toBeNull();
  });
  it('does not treat forward absence as a backlog, nor duplicate on DST/system rollback, custom/real swap or restart',()=>{
    const s=store(),f=new VillaPetFeeders(s);
    cross(f,dogTime);let bowl=f.offer('dog')!;
    expect(f.take('dog',bowl)).toBe(true);expect(f.take('dog',bowl)).toBe(false);
    // First passage of 07:30 has ended. Same-day values repeated by DST or a manually rewound RTC do not mint food.
    for(let k=0;k<60;k++){
      f.advance(t(dogTime-59));f.advance(t(dogTime-1));f.advance(t(dogTime));
      f.advance(t(dogTime-1,100,k+1,'custom'));f.advance(t(dogTime,100,k+1,'custom'));
    }
    expect(f.snapshot().stocks.dog).toBe(CAP-1);expect(f.snapshot(t(dogTime-1)).next?.minute).toBe(465);
    const restored=new VillaPetFeeders(s);restored.advance(t(dogTime));
    cross(restored,dogTime);expect(restored.offer('dog')).toBeNull();
    restored.advance(t(1096,140));expect(restored.snapshot().stocks.dog).toBe(CAP-1);expect(restored.snapshot().stocks.cat).toBe(CAP);
    cross(restored,dogTime,141);bowl=restored.offer('dog')!;expect(bowl).not.toBeNull();expect(restored.take('dog',bowl)).toBe(true);
    cross(restored,dogTime,88);expect(restored.offer('dog')).toBeNull();expect(restored.snapshot().stocks.dog).toBe(CAP-2);
  });
  it('the integrated custom clock cannot farm day ordinals by choosing 23:59 and rewinding',()=>{
    const wall=new Date(2026,9,18,18,25).getTime(),c=createVillaHouseClock(wall),f=new VillaPetFeeders(null);let ms=wall;
    const naturallyAdvance=()=>{for(let i=0;i<240;i++){ms+=250;advanceVillaHouseClock(c,.25,ms);f.advance(c);}};
    const day=c.dayKey;
    for(let i=0;i<5;i++) {
      customVillaTime(c,1439);f.advance(c);naturallyAdvance();expect(c.dayKey).toBe(day+1);
      customVillaTime(c,dogTime-1);f.advance(c);expect(c.dayKey).toBe(day);naturallyAdvance();
      const meal=f.offer('dog');if(meal) expect(f.take('dog',meal)).toBe(true);
    }
    expect(f.snapshot().stocks.dog).toBe(CAP-1);
  });
  it('retains untouched bowls, only refills an independently empty sibling, and never offers a sibling’s meal twice',()=>{
    const f=new VillaPetFeeders(null);cross(f,birdTime);
    const green=f.offer('parrot')!,blue=f.offer('parrot-blue')!;
    expect(green).toBe(f.offer('parrot'));expect(blue).not.toBe(green);
    expect(f.take('parrot-blue',green)).toBe(false);expect(f.take('parrot',blue)).toBe(false);
    expect(f.take('parrot',green)).toBe(true);expect(f.offer('parrot-blue')).toBe(blue);
    cross(f,960);const second=f.offer('parrot');expect(second?.token).not.toBe(green.token);
    expect(f.snapshot().last).toMatchObject({kind:'parrot',portions:1});expect(f.take('parrot',green)).toBe(false);
    for(let day=101;day<145;day++) {cross(f,420,day);cross(f,960,day);}
    const s=f.snapshot();expect(s.stocks.parrot).toBe(CAP-2);expect(s.stocks['parrot-blue']).toBe(CAP-1);
    expect(s.last?.dayKey).toBe(100);expect(f.offer('parrot')?.token).toBe(second?.token);
  });
  it('does not count a missed empty-bin or occupied slot as recent output, or deliver when refilled/toggled',()=>{
    const f=new VillaPetFeeders(null);
    for(let d=100;d<100+CAP;d++){cross(f,dogTime,d);expect(f.take('dog',f.offer('dog')!)).toBe(true);}
    expect(f.snapshot().stocks.dog).toBe(0);const last=f.snapshot().last;
    cross(f,dogTime,120);expect(f.offer('dog')).toBeNull();expect(f.snapshot().last).toEqual(last);
    expect(f.refill()).toBe(true);expect(f.refill()).toBe(false);cross(f,dogTime,120);expect(f.offer('dog')).toBeNull();
    f.setEnabled(false);cross(f,dogTime,121);expect(f.snapshot().next).toBeNull();f.setEnabled(true);
    f.advance(t(dogTime,121));cross(f,dogTime,121);expect(f.offer('dog')).toBeNull();
    cross(f,1080,121);expect(f.offer('dog')).not.toBeNull();f.setEnabled(false);
    expect(f.take('dog',f.offer('dog')!)).toBe(true);expect(f.snapshot().last).toMatchObject({kind:'dog',minute:1080});
  });
  it('keeps hay in two separate all-day mouths when paused or outside meal time, without infinite grazing callbacks',()=>{
    const s=store(),f=new VillaPetFeeders(s);f.advance(t(589));f.setEnabled(false);f.advance(t(590));
    const a=f.offer('rabbit',true)!, b=f.offer('rabbit-female',true)!;expect(a.food).toBe('hay');expect(b.food).toBe('hay');
    expect(f.offer('cat',true)).toBeNull();expect(f.offer('rabbit')).toBeNull();expect(f.offer('rabbit',true)).toBe(a);
    expect(f.take('rabbit',b)).toBe(false);expect(f.take('rabbit',a)).toBe(true);expect(f.take('rabbit',a)).toBe(false);
    expect(f.station('rabbit').hayLevel).toBeCloseTo(.72);expect(f.station('rabbit-female').hayLevel).toBe(1);
    const re=new VillaPetFeeders(s);re.advance(t(600));expect(re.offer('rabbit',true)).toBeNull();expect(re.offer('rabbit-female',true)).not.toBeNull();
    re.advance(t(620));expect(re.offer('rabbit',true)?.token).not.toBe(a.token);expect(re.take('rabbit',a)).toBe(false);
    expect(re.station('rabbit').hayLevel).toBe(1);expect(re.snapshot().last).toBeNull();
    re.setEnabled(true);cross(re,1110);expect(re.offer('rabbit',true)?.food).toBe('rabbit-pellets');
    expect(re.take('rabbit',re.offer('rabbit')!)).toBe(true);expect(re.offer('rabbit',true)?.food).toBe('hay');
  });
  it('retains a bounded atomic record and avoids storage traffic on frames and pet substeps',()=>{
    const s=store(),f=new VillaPetFeeders(s);f.advance(t(419));const reads=s.getItem.mock.calls.length;
    for(let i=0;i<600;i++){f.advance(t(419));f.offer('dog');f.station('rabbit');}
    expect(s.getItem).toHaveBeenCalledTimes(reads);expect(s.setItem).not.toHaveBeenCalled();
    for(let d=100;d<210;d++)for(const m of VILLA_FEEDER_SCHEDULE)cross(f,m.minute,d);
    expect(s.raw()!.length).toBeLessThan(480);const persisted=JSON.parse(s.raw()!);expect(persisted.through).toHaveLength(VILLA_FEEDER_SCHEDULE.length);
    expect(persisted.tray).toHaveLength(6);expect(persisted.stock).toEqual(Array(6).fill(CAP-1));
    const r=new VillaPetFeeders(s);r.advance(t(144,211));expect(r.snapshot().stocks).toEqual(f.snapshot().stocks);expect(r.snapshot().bowls).toEqual(f.snapshot().bowls);
    for(const p of sites)expect(r.station(p.id).sequence).toBe(0); // Restore food, not old motor animation.
    r.resync();r.advance(t(145,211));expect(r.snapshot().bowls).toEqual(f.snapshot().bowls);
  });
  it('fences sequential stale same-origin tabs before a debit, refill, toggle, or offer claim',()=>{
    const s=store(),a=new VillaPetFeeders(s),b=new VillaPetFeeders(s);
    a.advance(t(419));b.advance(t(419));a.advance(t(420));b.advance(t(420));
    expect(b.snapshot().stocks.parrot).toBe(CAP-1);expect(b.station('parrot').sequence).toBe(0);
    const mine=a.offer('parrot')!,theirs=b.offer('parrot')!;expect(a.take('parrot',mine)).toBe(true);expect(b.take('parrot',theirs)).toBe(false);
    a.setEnabled(false);cross(b,dogTime);expect(b.snapshot().enabled).toBe(false);expect(b.offer('dog')).toBeNull();
    b.refill();a.setEnabled(true);const r=new VillaPetFeeders(s).snapshot();expect(r.stocks.parrot).toBe(CAP);expect(r.bowls['parrot-blue']).toBe(true);expect(r.bowls.parrot).toBe(false);
  });
  it('edits stable individual slots without reordering the public table, crossing a sibling meal or relabelling consumed food',()=>{
    const s=store(),f=new VillaPetFeeders(s);f.advance(t(400));
    expect(f.snapshot().schedule).toEqual(VILLA_FEEDER_SCHEDULE);
    for(const [slot,m] of [[-1,1],[7,1],[1,NaN],[1,450.5],[1,1440],[1,1080],[4,399],[1,1081]])expect(f.setMealTime(slot,m)).toBe(false);
    expect(f.setMealTime(1,401)).toBe(true);expect(f.snapshot().next).toEqual({dayKey:100,kind:'dog',minute:401});
    expect(f.setMealTime(1,401)).toBe(false);f.advance(t(401));const old=f.offer('dog')!;
    expect(old).not.toBeNull();expect(f.snapshot().last?.scheduledMinute).toBe(401);
    expect(f.setMealTime(1,423)).toBe(true);expect(f.offer('dog')).toBe(old); // Same stable serving untouched in the bowl.
    expect(f.take('dog',old)).toBe(true);cross(f,423);expect(f.offer('dog')).toBeNull();expect(f.snapshot().stocks.dog).toBe(CAP-1);
    const r=new VillaPetFeeders(s);cross(r,423);expect(r.offer('dog')).toBeNull();expect(r.snapshot().last?.scheduledMinute).toBe(401);
    expect(r.snapshot().schedule[1]).toEqual({kind:'dog',minute:423});cross(r,423,101);expect(r.take('dog',old)).toBe(false);expect(r.offer('dog')).not.toBeNull();
  });
  it('retiming to now/the past skips today, survives rewind/restart, and a tomorrow midnight meal is not missed',()=>{
    for(const minute of [120,121]){
      const s=store(),f=new VillaPetFeeders(s);f.advance(t(121));expect(f.setMealTime(1,minute)).toBe(true);expect(f.offer('dog')).toBeNull();
      expect(f.setMealTime(1,132)).toBe(true);cross(f,132);expect(f.offer('dog')).toBeNull();
      const r=new VillaPetFeeders(s);cross(r,132);expect(r.offer('dog')).toBeNull();
      expect(r.setMealTime(1,0)).toBe(true);r.advance(t(1439));r.advance(t(0,101));expect(r.offer('dog')).not.toBeNull();
      expect(r.snapshot().last).toMatchObject({kind:'dog',dayKey:101,minute:0,scheduledMinute:0});
    }
  });
  it('runs all different species coincident at an edited time, and same-minute stale tokens cannot steal a different stable slot',()=>{
    const f=new VillaPetFeeders(null);f.advance(t(0));expect(f.setMealTime(0,60)).toBe(true);expect(f.setMealTime(1,60)).toBe(true);
    cross(f,60);const old=f.offer('dog')!;expect(f.offer('parrot')).not.toBeNull();expect(f.offer('parrot-blue')).not.toBeNull();expect(f.take('dog',old)).toBe(true);
    f.advance(t(10));expect(f.setMealTime(1,40)).toBe(true);expect(f.setMealTime(4,60)).toBe(true);cross(f,60);
    expect(f.offer('dog')?.token).not.toBe(old.token);expect(f.take('dog',old)).toBe(false);expect(f.snapshot().stocks.dog).toBe(CAP-2);
  });
  it('handles spring-forward gaps and repeated fall-back local minutes for a configurable 01:30 slot',()=>{
    const f=new VillaPetFeeders(null);f.advance(t(5));expect(f.setMealTime(0,90)).toBe(true);
    f.advance(t(89));f.advance(t(90));expect(f.take('parrot',f.offer('parrot')!)).toBe(true);
    f.advance(t(119));f.advance(t(60,100,1));f.advance(t(89,100,1));f.advance(t(90,100,1));expect(f.offer('parrot')).toBeNull();
    expect(f.setMealTime(0,150)).toBe(true);f.advance(t(119,101,2));f.advance(t(180,101,3));expect(f.offer('parrot')).toBeNull();
    f.advance(t(149,102,4));f.advance(t(150,102,4));expect(f.offer('parrot')).not.toBeNull();expect(f.snapshot().stocks.parrot).toBe(CAP-2);
  });
  it('a stale tab or fresh first frame at the newly configured minute cannot retire the active tab’s legitimate crossing',()=>{
    const s=store(),active=new VillaPetFeeders(s),stale=new VillaPetFeeders(s);
    stale.advance(t(600));active.advance(t(600));expect(active.setMealTime(1,601)).toBe(true);
    stale.advance(t(601));const cold=new VillaPetFeeders(s);cold.advance(t(601));expect(cold.offer('dog')).toBeNull();
    expect(stale.snapshot().schedule[1].minute).toBe(601);active.advance(t(601));expect(active.offer('dog')).not.toBeNull();
    stale.advance(t(602));expect(stale.offer('dog')).not.toBeNull();expect(stale.snapshot().stocks.dog).toBe(CAP-1);
  });
  it('migrates old no-time saves including occupied trays, historical service, off state and monotonic watermarks',()=>{
    const through=VILLA_FEEDER_SCHEDULE.map((_,i)=>i===0?100:null),stock=sites.slice(0,6).map(s=>s.kind==='parrot'?7:8),tray=sites.slice(0,6).map(s=>s.kind==='parrot'?100*1440+420:null);
    const s=store(JSON.stringify({version:1,enabled:false,through,stock,tray,hay:[null,null],last:{kind:'parrot',dayKey:100,minute:421,scheduledMinute:420,portions:2}}));
    const f=new VillaPetFeeders(s);f.advance(t(419));expect(f.snapshot().schedule).toEqual(VILLA_FEEDER_SCHEDULE);expect(f.enabled).toBe(false);expect(f.snapshot().last?.minute).toBe(421);
    expect(f.take('parrot',f.offer('parrot')!)).toBe(true);expect(f.offer('parrot-blue')).not.toBeNull();f.setEnabled(true);cross(f,420);expect(f.offer('parrot')).toBeNull();
    expect(f.setMealTime(0,440)).toBe(true);const r=new VillaPetFeeders(s);cross(r,440);expect(r.offer('parrot')).toBeNull();expect(r.offer('parrot-blue')).not.toBeNull();
    expect(r.snapshot().schedule[0].minute).toBe(440);expect(r.snapshot().stocks.parrot).toBe(7);expect(JSON.parse(s.raw()!).version).toBe(2);
  });
  it('handles blocked storage getter/reads/writes, invalid input, oversize JSON and inconsistent old saves without crashing',()=>{
    vi.stubGlobal('window',{get localStorage(){throw new Error('denied');}});
    try {const f=new VillaPetFeeders();cross(f,dogTime);f.resync();cross(f,dogTime);expect(f.snapshot().stocks.dog).toBe(CAP-1);expect(f.snapshot().persistent).toBe(false);}
    finally{vi.unstubAllGlobals();}
    for(const raw of ['{bad',JSON.stringify({version:99}),'['+'0,'.repeat(3500)+'0]']) {
      const f=new VillaPetFeeders(store(raw));cross(f,dogTime);expect(f.offer('dog')).not.toBeNull();
    }
    const badRead=new VillaPetFeeders({getItem(){throw Error();},setItem(){throw Error();}});cross(badRead,dogTime);expect(badRead.snapshot().stocks.dog).toBe(CAP-1);
    const failedWrite=store();failedWrite.setItem.mockImplementation(()=>{throw Error('quota');});const memory=new VillaPetFeeders(failedWrite);cross(memory,birdTime);
    expect(memory.snapshot().persistent).toBe(false);expect(memory.take('parrot',memory.offer('parrot')!)).toBe(true);cross(memory,birdTime);
    expect(memory.offer('parrot')).toBeNull();expect(memory.snapshot().stocks.parrot).toBe(CAP-1);expect(failedWrite.setItem).toHaveBeenCalledTimes(1);
    expect(memory.snapshot(t(1440)).next).toBeNull();
  });
});
