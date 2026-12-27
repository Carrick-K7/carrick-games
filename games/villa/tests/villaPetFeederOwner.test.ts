import { describe, expect, it, vi } from 'vitest';
import { VillaPetFeeders, VILLA_FEEDER_STORAGE_KEY } from '../src/villaPetFeeders';
import type { VillaFeederOwnerHost } from '../src/villaPetFeederOwner';
import type { VillaLifeMoment } from '../src/villaHouseClock';

const t=(minute:number,mode:VillaLifeMoment['mode']='real'):VillaLifeMoment=>({mode,dayKey:400,minute,discontinuity:0});
const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};
/** FIFO exclusive Web Locks semantics, deterministic without a browser/global process lock or timers. */
function origin() {
  interface Entry { signal:AbortSignal; grant:()=>Promise<void>|void; finish:()=>void; reject:(e:unknown)=>void }
  const queue:Entry[]=[], watches=new Set<()=>void>();let held:Entry|undefined, raw:string|null=null;
  const pump=()=>{if(held)return;const e=queue.shift();if(!e)return;held=e;
    Promise.resolve(e.grant()).then(()=>{held=undefined;e.finish();pump();});};
  const store={getItem:vi.fn(()=>raw),setItem:vi.fn((_k:string,v:string)=>{raw=v;for(const f of watches)queueMicrotask(f);})};
  const host:VillaFeederOwnerHost={hold:vi.fn((signal,grant)=>new Promise<void>((finish,reject)=>{
    const e={signal,grant,finish,reject};queue.push(e);queueMicrotask(pump);
    signal.addEventListener('abort',()=>{const i=queue.indexOf(e);if(i>=0){queue.splice(i,1);reject(new Error('aborted while waiting'));}},{once:true});
  })),observe:vi.fn(refresh=>{watches.add(refresh);return()=>{watches.delete(refresh);};})};
  return {store,host,watches};
}

describe('one foreground caretaker for the shared Villa feeding ledger',()=>{
  it('elects one writer even across real/custom clocks; no second dispense, claim, grazing or setting write',async()=>{
    const {host,store,watches}=origin(), a=new VillaPetFeeders(store,host), b=new VillaPetFeeders(store,host);
    expect(a.snapshot()).toMatchObject({careRole:'inactive',writable:false,persistent:true});
    a.setForeground(true);b.setForeground(true);expect(a.writable||b.writable).toBe(false);await flush();
    expect(a.snapshot().careRole).toBe('owner');expect(b.snapshot().careRole).toBe('observer');
    a.advance(t(449));b.advance(t(449,'custom'));a.advance(t(450),12);b.advance(t(450,'custom'),12);await flush();
    expect([a.station('dog').sequence,b.station('dog').sequence]).toEqual([1,0]);
    expect([a,b].map(f=>f.snapshot().stocks.dog)).toEqual([7,7]);expect(b.snapshot().bowls.dog).toBe(true);
    const one=a.offer('dog')!;expect(b.offer('dog')).toBeNull();expect(b.offer('rabbit',true)).toBeNull();
    let writes=store.setItem.mock.calls.length;expect(b.take('dog',one)).toBe(false);expect(b.refill()).toBe(false);
    b.setEnabled(false);expect(b.setMealTime(1,455)).toBe(false);expect(store.setItem).toHaveBeenCalledTimes(writes);
    expect(a.take('dog',one)).toBe(true);expect(b.take('dog',one)).toBe(false);await flush();
    // Native storage notification equivalent: the viewer updates WITHOUT another minute or a frame.
    expect(b.snapshot().bowls.dog).toBe(false);expect(b.snapshot().bowls['dog-teddy']).toBe(true);expect(b.snapshot().last).toMatchObject({kind:'dog',portions:2});
    expect(a.setMealTime(1,455)).toBe(true);a.setEnabled(false);await flush();expect(b.enabled).toBe(false);expect(b.snapshot().schedule[1].minute).toBe(455);
    expect(a.refill()).toBe(true);await flush();expect(b.station('dog').stock).toBe(8);
    a.advance(t(451));b.advance(t(451));writes=store.setItem.mock.calls.length;const reads=store.getItem.mock.calls.length;
    for(let i=0;i<1200;i++){a.setForeground(true);b.setForeground(true);a.advance(t(451));b.advance(t(451));a.offer('cat');b.offer('rabbit',true);b.station('dog');}
    expect(host.hold).toHaveBeenCalledTimes(2);expect(host.observe).toHaveBeenCalledTimes(2);expect(store.getItem).toHaveBeenCalledTimes(reads);expect(store.setItem).toHaveBeenCalledTimes(writes);
    a.dispose();b.dispose();await flush();expect(watches.size).toBe(0);
  });
  it('revokes synchronously, keeps a waiting bowl intact, refreshes on grant, and only anchors the handoff frame',async()=>{
    const {host,store,watches}=origin(),a=new VillaPetFeeders(store,host),b=new VillaPetFeeders(store,host);
    a.setForeground(true);b.setForeground(true);await flush();a.advance(t(449));a.advance(t(450),10);b.advance(t(464));await flush();
    const meal=a.offer('dog')!;a.setForeground(false);expect(a.writable||b.writable).toBe(false);expect(a.take('dog',meal)).toBe(false);
    await flush();expect(watches.size).toBe(1);expect(b.writable).toBe(true);expect(b.station('dog').sequence).toBe(0);
    b.advance(t(465));expect(b.offer('cat')).toBeNull();expect(b.snapshot().stocks.cat).toBe(8);
    expect(b.offer('dog')?.token).toBe(meal.token);expect(b.take('dog',meal)).toBe(true);expect(b.take('dog',meal)).toBe(false);
    b.advance(t(959));b.advance(t(960));expect(b.station('parrot').sequence).toBe(1);expect(b.offer('parrot')).not.toBeNull();
    a.setForeground(true);await flush();expect(a.snapshot().bowls.dog).toBe(false);b.dispose();await flush();expect(a.writable).toBe(true);
    expect(a.station('parrot').sequence).toBe(0);expect(a.offer('parrot')).not.toBeNull();a.dispose();
  });
  it('cancels a queued page on hide/close and fences stale grants and rejections from a prior foreground lifetime',async()=>{
    type Call={signal:AbortSignal;grant:()=>Promise<void>|void;fail:(e:unknown)=>void};
    const {store}=origin(),pending:Call[]=[],unwatch=vi.fn();const late:VillaFeederOwnerHost={hold:(signal,grant)=>new Promise<void>((_,fail)=>pending.push({signal,grant,fail})),observe:()=>unwatch};
    const f=new VillaPetFeeders(store,late);f.setForeground(true);f.setForeground(false);f.setForeground(true);
    expect(pending[0].signal.aborted).toBe(true);expect(pending[0].grant()).toBeUndefined();pending[0].fail(Error('late abort'));await flush();
    expect(f.snapshot()).toMatchObject({careRole:'observer',persistent:true,writable:false});expect(unwatch).toHaveBeenCalledTimes(1);
    f.dispose();expect(pending[1].grant()).toBeUndefined();pending[1].fail(Error('disposed'));await flush();f.setForeground(true);
    expect(f.snapshot().careRole).toBe('inactive');expect(f.writable).toBe(false);expect(pending).toHaveLength(2);expect(unwatch).toHaveBeenCalledTimes(2);
  });
  it.each(['rejected','throwing','unsupported'] as const)('%s lock safely isolates a playable memory caretaker, not a second shared writer',async failure=>{
    const {store}=origin(),seed=new VillaPetFeeders(store);seed.advance(t(449));seed.advance(t(450));const saved=store.getItem();
    const unwatch=vi.fn(),host:VillaFeederOwnerHost|null=failure==='unsupported'?null:{observe:()=>unwatch,hold:()=>{if(failure==='throwing')throw Error('policy');return Promise.reject(Error('not fully active'));}};
    const f=new VillaPetFeeders(store,host);f.setForeground(true);await flush();expect(f.snapshot()).toMatchObject({persistent:false,careRole:'local',writable:true});
    expect(f.take('dog',f.offer('dog')!)).toBe(true);expect(f.refill()).toBe(true);expect(f.snapshot().bowls.dog).toBe(false);expect(store.getItem()).toBe(saved);
    f.setForeground(false);expect(f.writable).toBe(false);f.setForeground(true);expect(f.writable).toBe(true);f.dispose();expect(f.writable).toBe(false);
    if(host)expect(unwatch).toHaveBeenCalledTimes(1);
  });
  it('keeps the inventory private after native storage denial, releases the held lease and lets a queued healthy page continue',async()=>{
    const {store,host}=origin();let denied=false;
    const broken={getItem:store.getItem,setItem(k:string,v:string){if(denied)throw Error('quota');store.setItem(k,v);}};
    const a=new VillaPetFeeders(broken,host),b=new VillaPetFeeders(store,host);a.setForeground(true);b.setForeground(true);await flush();
    a.advance(t(449));a.advance(t(450));await flush();const original=store.getItem();denied=true;a.setEnabled(false);await flush();
    expect(a.snapshot()).toMatchObject({enabled:false,persistent:false,careRole:'local'});expect(b.snapshot()).toMatchObject({enabled:true,persistent:true,careRole:'owner'});
    expect(a.take('dog',a.offer('dog')!)).toBe(true);expect(store.getItem()).toBe(original);
    expect(b.take('dog',b.offer('dog')!)).toBe(true);expect(JSON.parse(store.getItem()!).tray[0]).toBeNull();a.dispose();b.dispose();
  });
  it('never acquires a browser lock for a denied localStorage getter or a null store',()=>{
    const {host}=origin();vi.stubGlobal('window',{isSecureContext:true,get localStorage(){throw Error('denied');}});
    try {for(const f of [new VillaPetFeeders(),new VillaPetFeeders(null,host)]){f.setForeground(true);f.advance(t(449));f.advance(t(450));expect(f.offer('dog')).not.toBeNull();expect(f.snapshot().persistent).toBe(false);f.dispose();}}
    finally{vi.unstubAllGlobals();}expect(host.hold).not.toHaveBeenCalled();
  });
  it('does not write a shared browser store if Web Locks are missing (even if the store itself accepts writes)',()=>{
    const {store}=origin();vi.stubGlobal('window',{isSecureContext:true,localStorage:store,navigator:{}});
    try{const f=new VillaPetFeeders();f.setForeground(true);f.advance(t(449));f.advance(t(450));expect(f.offer('dog')).not.toBeNull();expect(f.snapshot()).toMatchObject({writable:true,persistent:false,careRole:'local'});expect(store.setItem).not.toHaveBeenCalled();}
    finally{vi.unstubAllGlobals();}
    expect(VILLA_FEEDER_STORAGE_KEY).toBe('carrick:villa:pet-feeders:1');
  });
});
