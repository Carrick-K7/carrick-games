import { afterEach, describe, expect, it } from 'vitest';
import { createVillaHouseClock, advanceVillaHouseClock, customVillaTime, changeVillaClockMode, encodeVillaClockPreference,
  villaClockDarkness, villaClockScene, villaDayPart, villaMinuteFromInput, villaTimeInput } from '../src/villaHouseClock.js';
const zone = process.env.TZ;
afterEach(()=>{ if(zone===undefined)delete process.env.TZ;else process.env.TZ=zone; });
const at=(h:number,m:number,s=0)=>new Date(2026,5,18,h,m,s).getTime();

describe('one civil clock for the estate, its pets and their feeders',()=>{
  it.each([['America/Los_Angeles',17*60+5,17],['Asia/Shanghai',8*60+5,18],['Asia/Kathmandu',5*60+50,18]] as const)('defaults to the local wall clock in %s, not the server or UTC', (tz,minute,day)=>{
    // Exercise IANA rules for the same UTC instant by using a scoped host Date in an isolated worker.
    process.env.TZ=tz;
    const clock=createVillaHouseClock(Date.UTC(2026,5,18,0,5));
    expect(clock).toMatchObject({mode:'real',minute,dayKey:Date.UTC(2026,5,day)/86400000,discontinuity:0});
  });
  it('uses the real minute boundary and local midnight exactly once, independent of FPS',()=>{
    const start=at(23,59,59),c=createVillaHouseClock(start),d=c.dayKey;
    expect(advanceVillaHouseClock(c,.05,start+900)).toBe(false);expect(c.minute).toBe(1439);
    expect(advanceVillaHouseClock(c,.01,start+1000)).toBe(true);expect(c).toMatchObject({dayKey:d+1,minute:0,discontinuity:0});
    expect(advanceVillaHouseClock(c,.05,start+1001)).toBe(false);
  });
  it('starts custom on the device’s current local date even when midnight passed between updates',()=>{
    const before=at(23,59,59),after=before+2000,c=createVillaHouseClock(before),yesterday=c.dayKey;
    expect(changeVillaClockMode(c,'custom',after)).toBe(true);expect(c.dayKey).toBe(yesterday+1);
    expect(c.minute).toBe(1080);expect(changeVillaClockMode(c,'real',after)).toBe(true);expect(c.minute).toBe(0);
    expect(customVillaTime(c,420,after)).toBe(true);expect(c.dayKey).toBe(yesterday+1);
  });
  it('treats skipped and repeated clock hours as a rebase, not elapsed meals',()=>{
    process.env.TZ='America/New_York';
    for(const [at,before,after] of [[Date.UTC(2026,2,8,6,59,59),119,180],[Date.UTC(2026,10,1,5,59,59),119,60]]){
      const c=createVillaHouseClock(at);expect(c.minute).toBe(before);const d=c.dayKey;
      expect(advanceVillaHouseClock(c,.05,at+1000)).toBe(true);expect(c).toMatchObject({minute:after,discontinuity:1,dayKey:d});
    }
  });
  it('rebases after a hidden interval, rollback or system jump, even across just one missed minute',()=>{
    const t=at(7,29,58),c=createVillaHouseClock(t);c.resync=true;advanceVillaHouseClock(c,.05,t+3500);
    expect(c).toMatchObject({minute:450,discontinuity:1});advanceVillaHouseClock(c,.05,t-120_000);expect(c.discontinuity).toBe(2);
    advanceVillaHouseClock(c,.05,t+4*3600000);expect(c).toMatchObject({minute:689,discontinuity:3});
    const saved={...c};for(const dt of [0,-1,NaN,Infinity])expect(advanceVillaHouseClock(c,dt,t)).toBe(false);expect(c).toEqual(saved);
  });
  it('supports the familiar presets or an exact custom minute; natural time moves only with the foreground clock',()=>{
    const t=at(14,7),c=createVillaHouseClock(t);expect(changeVillaClockMode(c,'custom',t)).toBe(true);expect(c.minute).toBe(1080);
    customVillaTime(c,1439);const day=c.dayKey;for(let i=0;i<240;i++)advanceVillaHouseClock(c,.25,t+250*(i+1));
    expect(c).toMatchObject({dayKey:day+1,minute:0,mode:'custom'});const saved=encodeVillaClockPreference(c);
    expect(createVillaHouseClock(t+8*3600000,saved)).toMatchObject({mode:'custom',minute:0});
    // Setting 23:59 again must NOT construct ever-later fictional dates to farm rations.
    customVillaTime(c,1439);expect(c.dayKey).toBe(day);expect(changeVillaClockMode(c,'real',t)).toBe(true);expect(c.minute).toBe(14*60+7);
    expect(createVillaHouseClock(t+120000,encodeVillaClockPreference(c))).toMatchObject({mode:'real',minute:14*60+9});
  });
  it('keeps the optical endpoints, eases dawn/dusk in local time, and retains the three custom shortcuts',()=>{
    expect([720,1080,1320].map(villaClockDarkness)).toEqual([0,.43,1]);expect([720,1080,1320].map(villaClockScene)).toEqual(['day','evening','night']);
    expect(villaDayPart(360)).toBe('dawn');expect(villaClockDarkness(400)).toBeLessThan(villaClockDarkness(360));
    expect(villaClockDarkness(1110)).toBeGreaterThan(villaClockDarkness(1060));
    for(let i=0;i<1440;i++){const d=villaClockDarkness(i);expect(d).toBeGreaterThanOrEqual(0);expect(d).toBeLessThanOrEqual(1);expect(Math.abs(d-villaClockDarkness((i+1)%1440))).toBeLessThan(.015);}
  });
  it('does not interpret corrupt preferences or unconstrained user input as a time',()=>{
    for(const invalid of ['','{}','{','{"v":1,"mode":"bad","minute":3}','{"v":1,"mode":"custom","minute":1440}'])expect(createVillaHouseClock(at(9,2),invalid).mode).toBe('real');
    for(const s of ['24:00','7:30','07:60','','12:30:59'])expect(villaMinuteFromInput(s)).toBeNull();
    for(let minute=0;minute<1440;minute++)expect(villaMinuteFromInput(villaTimeInput(minute))).toBe(minute);
  });
});
