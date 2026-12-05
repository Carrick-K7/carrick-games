import { afterEach,beforeEach,describe,it,expect,vi } from 'vitest';
import type { GameVmCallbacks,VmStatus } from '../src/upstream/app/session/runtimeEvents.js';
interface UnitCore { callbacks:GameVmCallbacks; paused:boolean[]; destroyed:number; flushed:number; stopped:number; started:number }
const unit=vi.hoisted(()=>({cores:[] as UnitCore[],prepareWait:null as Promise<void>|null,failFlush:false,audioDestroyed:0,audioPauses:0,audioHoldAt:0,audioWait:null as Promise<void>|null,audioEntered:null as (()=>void)|null}));
vi.mock('../src/upstream/adapter/vmCore.js',()=>({VmCore:class {
  callbacks:GameVmCallbacks;paused:boolean[]=[];destroyed=0;flushed=0;stopped=0;started=0;
  constructor(callbacks:GameVmCallbacks){this.callbacks=callbacks;unit.cores.push(this);}
  async start(){this.started++;this.callbacks.onStatus?.({phase:'running',detail:'unit orchestration mock only'});}
  async stop(){this.stopped++;this.callbacks.onStatus?.({phase:'stopped',detail:'unit terminal stop'});}
  async setPresentationPaused(value:boolean){this.paused.push(value);}
  async destroy(){this.destroyed++;this.callbacks.onStatus?.({phase:'stopped',detail:'unit cleanup'});}
  async flushFiles(){this.flushed++;if(unit.failFlush)throw new Error('unit write failed');}
  setKeyState(){} postMessage(){} setCursorPosition(){} getPointerState(){return null;}
}}));
vi.mock('../src/upstream/adapter/audio.js',()=>({WebAudioPcmSink:class {
  setMasterVolume(){} async unlock(){return true;} async setPresentationPaused(){unit.audioPauses++;if(unit.audioPauses===unit.audioHoldAt){unit.audioEntered?.();await unit.audioWait;}} async destroy(){unit.audioDestroyed++;}
}}));
vi.mock('../src/upstream/games/ra2/composition.js',()=>({
  prepareRa2Source:async(files:unknown)=>{if(unit.prepareWait)await unit.prepareWait;return {files,game:{id:'ra2'},executableBytes:new Uint8Array([1,2,3])};},
  createRa2VmPlatform:(host:unknown)=>host,
}));
vi.mock('../src/artifacts.js',async()=>{
  const real=await vi.importActual<typeof import('../src/artifacts.js')>('../src/artifacts.js');
  return {...real,loadNativeArtifacts:async()=>({cpuUrl:'http://localhost/native/cpu.wasm',firmwareUrl:'http://localhost/native/boot.bin',workletUrl:'http://localhost/native/pcmStreamWorklet.js',cpu:new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0])),firmware:new Uint8Array()})};
});
import { NativeSession,type NativeSessionOptions } from '../src/session.js';
import { fingerprintInstallation } from '../src/installation.js';
import { sha256 } from '../src/artifacts.js';
const files=()=>[{path:'game.exe',file:new Blob([new Uint8Array([1,2,3])])}];
const runtime={id:'unit-runtime',version:'unit-only',sha256:'a'.repeat(64)};
const options=():NativeSessionOptions=>({label:'Unit test, not original RA2',files:files(),assetUrl:path=>'/'+path,runtimeIdentity:runtime,mode:'temporary'});
beforeEach(()=>{unit.cores.length=0;unit.prepareWait=null;unit.failFlush=false;unit.audioDestroyed=0;unit.audioPauses=0;unit.audioHoldAt=0;unit.audioWait=null;unit.audioEntered=null;vi.stubGlobal('location',{href:'http://localhost/',origin:'http://localhost'});vi.stubGlobal('cancelAnimationFrame',()=>{});});
afterEach(()=>vi.unstubAllGlobals());
describe('host orchestration with explicit unit mocks — NOT a game execution test',()=>{
  it('requires a real persistent-writer activation contract',()=>{expect(()=>new NativeSession({...options(),mode:'persistent'})).toThrow('writer-required');});
  it('preflights before activation and retains committed opaque writes, not a city model',async()=>{
    const order:string[]=[];const s=new NativeSession({...options(),mode:'persistent',activateWrites:async identity=>{
      order.push('activate');expect(identity.executable.sha256).toBe(await sha256(new Uint8Array([1,2,3])));
      expect(unit.cores).toHaveLength(0);return {durability:'persistent',async commit(path){order.push(path);}};
    }});
    await s.start();expect(s.status.phase).toBe('running');expect(s.identity?.game).toBe('ra2');
    await s.files.write('unit.sav',new Uint8Array([9]));await s.flushNativeWrites();expect(order).toEqual(['activate','unit.sav']);
    await s.setPresentationPaused(true);await s.setPresentationPaused(false);expect(unit.cores[0]!.paused).toEqual([true,false]);
    const closing=s.destroy();expect(s.destroy()).toBe(closing);await closing;expect(unit.cores[0]!.destroyed).toBe(1);
  });
  it('never activates a writer for mismatched source/runtime identity',async()=>{
    const activate=vi.fn();const s=new NativeSession({...options(),mode:'persistent',activateWrites:activate,restore:{identity:{game:'ra2',executable:{name:'game.exe',sha256:await sha256(new Uint8Array([1,2,3]))},runtime:{...runtime,sha256:'b'.repeat(64)},mod:{id:'selected-installation-chunk-chain-v1',sha256:await fingerprintInstallation(files())}},files:new Map()}});
    await expect(s.start()).rejects.toThrow('mismatch');expect(activate).not.toHaveBeenCalled();expect(unit.cores).toHaveLength(0);expect(s.status.phase).toBe('error');await s.destroy();
  });
  it('cancels a never-finished preparation without waiting or starting a late core',async()=>{
    let release!:()=>void;unit.prepareWait=new Promise(resolve=>{release=resolve;});const activate=vi.fn();const s=new NativeSession({...options(),activateWrites:activate});
    const starting=s.start();const result=starting.catch(error=>error);await Promise.resolve();await s.destroy();expect(await result).toMatchObject({name:'AbortError'});
    release();await Promise.resolve();await Promise.resolve();expect(activate).not.toHaveBeenCalled();expect(unit.cores).toHaveLength(0);
  });
  it('does not construct or start a core after destruction during late audio preparation',async()=>{
    let release!:()=>void;unit.audioHoldAt=2;unit.audioWait=new Promise(resolve=>{release=resolve;});
    let entered!:()=>void;const waiting=new Promise<void>(resolve=>{entered=resolve;});unit.audioEntered=entered;
    const s=new NativeSession(options());await s.setPresentationPaused(true);
    const start=s.start().catch(error=>error);await waiting;await s.destroy();release();
    expect(await start).toMatchObject({name:'AbortError'});expect(unit.cores).toHaveLength(0);
  });
  it('terminally holds the original program on fatal status instead of hiding live simulation',async()=>{
    const s=new NativeSession(options());await s.start();const core=unit.cores[0]!;
    core.callbacks.onStatus?.({phase:'error',detail:'native write failed'});
    expect(core.stopped).toBe(1);expect(s.status.phase).toBe('error');await s.setPresentationPaused(false);
    expect(core.paused).toEqual([]);expect(core.started).toBe(1);await s.destroy();
  });
  it('reports only observed native shell pages and ignores callbacks after destruction',async()=>{
    const s=new NativeSession(options());expect(s.shellPage).toBeNull();await s.start();const core=unit.cores[0]!;
    core.callbacks.onShellPage?.('GUI:MainMenu');expect(s.shellPage).toBe('GUI:MainMenu');await s.destroy();
    core.callbacks.onShellPage?.('GUI:Late');expect(s.shellPage).toBe('GUI:MainMenu');
  });
  it('does not turn a failed write into successful shutdown or allow late callbacks to revive it',async()=>{
    const statuses:VmStatus[]=[];const s=new NativeSession({...options(),onStatus:status=>statuses.push(status)});await s.start();unit.failFlush=true;
    const core=unit.cores[0]!;await expect(s.destroy()).rejects.toThrow('write failed');expect(core.destroyed).toBe(1);
    const count=statuses.length;core.callbacks.onStatus?.({phase:'running',detail:'late'});expect(statuses).toHaveLength(count);expect(s.status.phase).toBe('stopped');
  });
});
