import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LifecycleGameHost } from '@carrick/lifecycle';
import { createNativeModPlan, encodeNativeSaveBackup, type NativeSaveIdentity, type NativeSaveSnapshot } from '@carrick/ra2-native';
import { createNativeHomeConfiguration } from '../src/nativeHomeConfiguration.js';
const mocks = vi.hoisted(() => ({ openNative: vi.fn(), openConfigurations: vi.fn(), approved: vi.fn() }));
vi.mock('@carrick/ra2-native', async original => ({ ...await original<any>(), openNativeSaveDatabase: mocks.openNative }));
vi.mock('../src/nativeHomeConfigurationStore.js', () => ({ openNativeHomeConfigurationStore: mocks.openConfigurations }));
// This coordinator suite uses real synthetic binding metadata, not copyrighted map bytes. Recipe policy
// is independently tested in nativeResources.test.ts; this test-only seam is not a production option.
vi.mock('../src/nativeResources.js', async original => ({ ...await original<any>(), requireApprovedNativeConfiguration: mocks.approved, requireApprovedNativeManifest: mocks.approved }));
import { NativeHomes } from '../src/nativeHomes.js';
function deferred<T = void>() { let resolve!: (value: T) => void, reject!: (error: unknown) => void; const promise = new Promise<T>((a,b) => { resolve=a; reject=b; }); void promise.catch(()=>{}); return {promise,resolve,reject}; }
async function ticks() { for (let i=0;i<16;i++) await Promise.resolve(); }
const host = { lifecycle: { protocol: 'carrick-game-lifecycle', version: 1, awaitsDestroy: true, report() {} } } as LifecycleGameHost;
const owners: NativeHomes[] = [];
const events: string[] = [];
let fixture: Awaited<ReturnType<typeof data>>, configurations: any, native: any;
async function data() {
  const files = [{path:'game.exe',file:new Blob(['SYNTHETIC-NOT-A-PE'])}];
  const modPlan = await createNativeModPlan(files, {recipe:{id:'synthetic-coordinator',version:'1',implementationSha256:'c'.repeat(64),options:{}},sourceDigests:[],overlays:[]});
  const identity: NativeSaveIdentity = {game:'ra2',executable:{name:'game.exe',sha256:'e'.repeat(64)},runtime:{id:'synthetic',version:'1',sha256:'a'.repeat(64)},mod:modPlan.binding};
  const configuration = await createNativeHomeConfiguration(modPlan, identity);
  const snapshot: NativeSaveSnapshot = {metadata:{format:'opaque-native-v1',identity,sessionId:'12345678-1234-4123-8123-123456789abc',revision:0,createdAt:1,updatedAt:1,label:'synthetic',parent:null},files:new Map()};
  return {identity,configuration,snapshot,resources:{profile:'experimental-isle-single-house' as const,files,modPlan}};
}
function homes() { const value=new NativeHomes(host); owners.push(value); return value; }
async function backup() {
  const bytes=new Uint8Array([1,2,3]), digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  return encodeNativeSaveBackup({metadata:fixture.snapshot.metadata,files:[{path:'world.sav',bytes,sha256:digest}]});
}
beforeEach(async () => {
  fixture=await data(); events.length=0; owners.length=0; mocks.approved.mockReset();
  configurations={put:vi.fn(async()=>{events.push('config-complete');}),get:vi.fn(async()=>fixture.configuration),close:vi.fn()};
  native={createSession:vi.fn(async()=>{events.push('metadata-complete');return structuredClone(fixture.snapshot);}),
    adoptWriter:vi.fn(async(id:string,revision:number,signal:AbortSignal)=>{events.push('adopt');return {sessionId:id,revision,durability:'persistent',commit:vi.fn(),flush:vi.fn(async()=>{})};}),
    readSnapshot:vi.fn(async()=>({...structuredClone(fixture.snapshot),files:new Map([['world.sav',new Uint8Array([1,2])]])})),
    listSessions:vi.fn(async()=>[fixture.snapshot.metadata]),importBackup:vi.fn(),exportBackup:vi.fn(),close:vi.fn()};
  mocks.openNative.mockReset().mockImplementation(async()=>{events.push('native-open');return native;});
  mocks.openConfigurations.mockReset().mockImplementation(async()=>{events.push('config-open');return configurations;});
});
afterEach(async()=>{await Promise.allSettled(owners.map(value=>value.close()));});
describe('native homes coordination — synthetic stores, no VM/native Save claim',()=>{
  it('checks host before opening either database',()=>{
    expect(()=>new NativeHomes({} as LifecycleGameHost)).toThrow('lifecycle-required');
    expect(mocks.openNative).not.toHaveBeenCalled();expect(mocks.openConfigurations).not.toHaveBeenCalled();
  });
  it('constructs launch synchronously with no writes, then orders configuration -> metadata -> captured CAS',async()=>{
    const own=homes(), signal=new AbortController().signal;
    const launch=own.configure(fixture.resources,fixture.identity.runtime,'persistent','test');
    expect(events).toEqual([]);await launch.activateWrites!(fixture.identity,signal);
    expect(events).toEqual(['config-open','config-complete','native-open','metadata-complete','adopt']);
    expect(configurations.put).toHaveBeenCalledWith(fixture.configuration,signal);
    expect(native.adoptWriter).toHaveBeenCalledWith(fixture.snapshot.metadata.sessionId,0,signal);
  });
  it('refuses legacy persistent and permits original temporary without stores',()=>{
    const own=homes(), resources={profile:'original' as const,files:fixture.resources.files};
    expect(()=>own.configure(resources,fixture.identity.runtime,'persistent','test')).toThrow('original-persistent');
    expect(own.configure(resources,fixture.identity.runtime,'temporary','test').activateWrites).toBeUndefined();expect(events).toEqual([]);
  });
  it('does not create metadata/adopt while configuration put is unresolved or rejected',async()=>{
    const held=deferred(), entered=deferred(), own=homes(); configurations.put.mockImplementation(()=>{entered.resolve();return held.promise;});
    const pending=own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,new AbortController().signal);
    const observed=pending.catch(error=>error);await entered.promise;expect(native.createSession).not.toHaveBeenCalled();expect(native.adoptWriter).not.toHaveBeenCalled();
    const reason=new Error('configuration quota');held.reject(reason);expect(await observed).toBe(reason);
  });
  it('checks cancellation after a committed configuration and never compensates or creates metadata',async()=>{
    const held=deferred(), entered=deferred(), control=new AbortController(), own=homes();configurations.put.mockImplementation(()=>{entered.resolve();return held.promise;});
    const pending=own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,control.signal).catch(error=>error);
    await entered.promise;control.abort();held.resolve();expect((await pending).name).toBe('AbortError');expect(native.createSession).not.toHaveBeenCalled();expect(native.adoptWriter).not.toHaveBeenCalled();
  });
  it('waits for noncancelable metadata completion, acknowledges the orphan and never adopts after cancellation',async()=>{
    const held=deferred<NativeSaveSnapshot>(), entered=deferred(), control=new AbortController(), own=homes();native.createSession.mockImplementation(()=>{entered.resolve();return held.promise;});
    const pending=own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,control.signal).catch(error=>error);
    await entered.promise;expect(native.createSession).toHaveBeenCalledTimes(1);control.abort();
    let settled=false;void pending.then(()=>{settled=true;});await ticks();expect(settled).toBe(false);
    held.resolve(fixture.snapshot);expect((await pending).name).toBe('AbortError');expect(native.adoptWriter).not.toHaveBeenCalled();
  });
  it('returns the real committed adoption result even if the signal becomes aborted',async()=>{
    const held=deferred<any>(), entered=deferred(), control=new AbortController(), own=homes();native.adoptWriter.mockImplementation(()=>{entered.resolve();return held.promise;});
    const pending=own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,control.signal);
    await entered.promise;expect(native.adoptWriter).toHaveBeenCalledTimes(1);control.abort();
    const writer={durability:'persistent',sessionId:'committed',revision:1};held.resolve(writer);expect(await pending).toBe(writer);
  });
  it('selects without acquiring a writer and keeps the captured revision',async()=>{
    const own=homes();fixture.snapshot.metadata.revision=12;const selected=await own.select('selected');
    expect(configurations.get).toHaveBeenCalledWith(selected.snapshot.metadata.identity);expect(native.adoptWriter).not.toHaveBeenCalled();
    const launch=own.configure(fixture.resources,fixture.identity.runtime,'persistent','test',selected);
    selected.snapshot.metadata.revision=99;
    await launch.activateWrites!(fixture.identity,new AbortController().signal);
    expect(native.createSession).not.toHaveBeenCalled();expect(native.adoptWriter.mock.calls[0][1]).toBe(12);
  });
  it('stages imported bytes without DB writes, matches full identity and only later imports a new UUID',async()=>{
    const own=homes(), bytes=await backup(), selected=await own.importCandidate(bytes);
    expect(configurations.get).toHaveBeenCalledWith(fixture.identity);expect(native.importBackup).not.toHaveBeenCalled();
    const newId='87654321-1234-4123-8123-123456789abc';native.importBackup.mockImplementation(async(received:Uint8Array)=>{
      events.push('import-complete');expect(received).toEqual(bytes);return {...fixture.snapshot,metadata:{...fixture.snapshot.metadata,sessionId:newId}};
    });events.length=0;
    await own.configure(fixture.resources,fixture.identity.runtime,'persistent','copy',selected).activateWrites!(fixture.identity,new AbortController().signal);
    expect(events).toEqual(['config-complete','native-open','import-complete','adopt']);expect(native.adoptWriter.mock.calls[0][0]).toBe(newId);expect(native.createSession).not.toHaveBeenCalled();
  });
  it('exports only actual committed bytes and matched sidecar after successful stop',async()=>{
    const own=homes(), bytes=await backup();native.exportBackup.mockResolvedValue(bytes);
    await own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,new AbortController().signal);
    const held=deferred(), stopping=own.stop({stop:()=>held.promise} as any);
    await expect(own.exportStopped()).rejects.toThrow('stop-before-export');held.resolve();await stopping;
    const result=await own.exportStopped();expect(result.backup).toEqual(bytes);expect(result.configuration.length).toBeGreaterThan(0);
    expect(result.sessionId).toBe(fixture.snapshot.metadata.sessionId);expect(configurations.get).toHaveBeenLastCalledWith(fixture.identity);
  });
  it('rejects a newer same-identity revision written by another tab after Stop without retry',async()=>{
    const own=homes();await own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,new AbortController().signal);
    await own.stop({stop:async()=>{}} as any);fixture.snapshot.metadata.revision=1;native.exportBackup.mockResolvedValue(await backup());
    await expect(own.exportStopped()).rejects.toThrow('export-revision-changed');expect(native.exportBackup).toHaveBeenCalledTimes(1);
  });
  it('rejects an export whose launch changes while its container is being read',async()=>{
    const own=homes();await own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,new AbortController().signal);
    await own.stop({stop:async()=>{}} as any);const bytes=await backup(),held=deferred<Uint8Array>(),entered=deferred();
    native.exportBackup.mockImplementation(()=>{entered.resolve();return held.promise;});const pending=own.exportStopped();
    await entered.promise;own.configure(fixture.resources,fixture.identity.runtime,'persistent','next');held.resolve(bytes);
    await expect(pending).rejects.toThrow('export-intent-changed');expect(native.exportBackup).toHaveBeenCalledTimes(1);
  });
  it('a superseded configuration intent cannot create metadata after its put settles',async()=>{
    const held=deferred(),entered=deferred(),own=homes();configurations.put.mockImplementation(()=>{entered.resolve();return held.promise;});
    const pending=own.configure(fixture.resources,fixture.identity.runtime,'persistent','first').activateWrites!(fixture.identity,new AbortController().signal).catch(error=>error);
    await entered.promise;own.configure(fixture.resources,fixture.identity.runtime,'persistent','next');held.resolve();
    expect((await pending).name).toBe('AbortError');expect(native.createSession).not.toHaveBeenCalled();expect(native.adoptWriter).not.toHaveBeenCalled();
  });
  it('does not retry a stale CAS or substitute missing sidecar',async()=>{
    const own=homes();configurations.get.mockResolvedValue(null);const selected=await own.select('selected');
    expect(()=>own.configure(fixture.resources,fixture.identity.runtime,'persistent','test',selected)).toThrow('matching-configuration-required');
    const stale=new Error('stale');native.adoptWriter.mockRejectedValue(stale);
    await expect(own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,new AbortController().signal)).rejects.toBe(stale);
    expect(native.adoptWriter).toHaveBeenCalledTimes(1);
  });
  it('rejects an unapproved recipe before store writes',()=>{
    mocks.approved.mockImplementation(()=>{throw new Error('not-approved');});
    expect(()=>homes().configure(fixture.resources,fixture.identity.runtime,'persistent','test')).toThrow('not-approved');expect(events).toEqual([]);
  });
  it('closes a database whose open resolves after the homes controller closes',async()=>{
    const opening=deferred<any>();mocks.openNative.mockReturnValue(opening.promise);const own=homes(), listing=own.list().catch(error=>error), closed=own.close();
    opening.resolve(native);expect((await listing).message).toContain('homes-closed');await closed;expect(native.close).toHaveBeenCalled();expect(native.listSessions).not.toHaveBeenCalled();
  });
  it('does not export before an acknowledged stop or after a rejected stop',async()=>{
    const own=homes();await own.configure(fixture.resources,fixture.identity.runtime,'persistent','test').activateWrites!(fixture.identity,new AbortController().signal);
    await expect(own.exportStopped()).rejects.toThrow('stop-before-export');
    await expect(own.stop({stop:async()=>{throw new Error('close-failed');}} as any)).rejects.toThrow('close-failed');
    await expect(own.exportStopped()).rejects.toThrow('stop-before-export');expect(native.exportBackup).not.toHaveBeenCalled();
  });
});
