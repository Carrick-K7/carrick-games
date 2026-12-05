import { beforeEach, describe, expect, it, vi } from 'vitest';
const calls=vi.hoisted(()=>({source:vi.fn(),open:vi.fn(),read:vi.fn(),derive:vi.fn(),plan:vi.fn(),dispose:vi.fn()}));
vi.mock('@carrick/ra2-native',async original=>({ ...await original<any>(),prepareRa2Source:calls.source,
  MixSession:class {open=calls.open;dispose=calls.dispose;},deriveExperimentalSingleHouseScenario:calls.derive,createNativeModPlan:calls.plan }));
import {prepareNativeResources,requireApprovedNativeManifest,NATIVE_EXPERIMENT,NATIVE_CONSTRUCTION,NATIVE_SOVIET} from '../src/nativeResources.js';
const files=()=>[{path:'game.exe',file:new Blob(['synthetic-not-PE'])},{path:'multi.mix',file:new Blob(['synthetic-not-MIX'])}];
function manifest(){return {version:'cg-native-map-manifest-v1',overlayPolicy:'root-map-overlay-first-v1',parserPolicy:'opaque-map-bytes-v1',
  recipe:{id:'experimental-ra2-mp02t2-single-house',version:'1',implementationSha256:NATIVE_EXPERIMENT.implementationSha256,
    options:{profile:NATIVE_EXPERIMENT.profile,variant:'mcv',digest:'omit-authored',experimental:true}},
  sourceDigests:[{kind:'map',id:NATIVE_EXPERIMENT.map,size:NATIVE_EXPERIMENT.sourceBytes,sha256:NATIVE_EXPERIMENT.sourceSha256}],
  overlays:[{path:'all01t.map',size:NATIVE_EXPERIMENT.outputBytes,sha256:NATIVE_EXPERIMENT.outputSha256}]};}
beforeEach(()=>{
  Object.values(calls).forEach(mock=>mock.mockReset());calls.source.mockResolvedValue({});calls.open.mockResolvedValue({readEntry:calls.read});calls.read.mockResolvedValue(new Uint8Array([1]));
  calls.derive.mockResolvedValue({bytes:new Uint8Array([2]),manifest:{recipe:{id:'experimental-ra2-mp02t2-single-house',version:1},
    source:{bytes:NATIVE_EXPERIMENT.sourceBytes,sha256:NATIVE_EXPERIMENT.sourceSha256},output:{bytes:NATIVE_EXPERIMENT.outputBytes,sha256:NATIVE_EXPERIMENT.outputSha256}}});
  calls.plan.mockResolvedValue({manifest:manifest(),binding:{id:'synthetic',sha256:'f'.repeat(64)}});
});
describe('native resource orchestration — mocked public decoders, no original map evidence',()=>{
  it('keeps original diagnostic temporary preparation free of MIX and derived overlays',async()=>{
    const input=files(), prepared=await prepareNativeResources(input,'original');
    expect(calls.source).toHaveBeenCalledTimes(1);expect(calls.open).not.toHaveBeenCalled();expect(prepared.modPlan).toBeUndefined();expect(prepared.files).not.toBe(input);
  });
  it('uses public local reader/recipe/plan and keeps originals separate',async()=>{
    const input=files(), result=await prepareNativeResources(input,NATIVE_EXPERIMENT.profile);
    expect(calls.derive.mock.calls[0][1]).toMatchObject({variant:'mcv',digestPolicy:'omit-authored',expectedSource:{bytes:NATIVE_EXPERIMENT.sourceBytes,sha256:NATIVE_EXPERIMENT.sourceSha256}});
    expect(calls.plan.mock.calls[0][0].map((file:any)=>file.path)).toEqual(['game.exe','multi.mix']);
    expect(calls.plan.mock.calls[0][1].overlays[0].path).toBe('all01t.map');expect(result.files.map(file=>file.path)).toEqual(['game.exe','multi.mix']);expect(calls.dispose).toHaveBeenCalledTimes(1);
  });
  it('rejects missing resources and never substitutes a practice world',async()=>{
    calls.source.mockRejectedValue(new Error('required-game-file-missing'));await expect(prepareNativeResources(files(),'original')).rejects.toThrow('required-game-file-missing');expect(calls.open).not.toHaveBeenCalled();
  });
  it('rejects loose campaign overrides and unknown profiles',async()=>{
    await expect(prepareNativeResources([...files(),{path:'all01t.map',file:new Blob(['override'])}],NATIVE_EXPERIMENT.profile)).rejects.toThrow('contain-derived-map');
    await expect(prepareNativeResources(files(),'unapproved' as any)).rejects.toThrow('not-approved');expect(calls.open).not.toHaveBeenCalled();
  });
  it('rejects loose override aliases and nonmatching original rules before creating a construction plan', async () => {
    const selected = [...files(), { path: 'ra2.mix', file: new Blob(['synthetic local source']) }];
    for (const [path, reason] of [['C:\\Game\\.\\RuLeS.InI', 'loose-rules'], ['./ALL01T.MAP', 'contain-derived-map']] as const) {
      await expect(prepareNativeResources([...selected, { path, file: new Blob(['no override']) }], NATIVE_CONSTRUCTION.profile)).rejects.toThrow(reason);
    }
    expect(calls.open).not.toHaveBeenCalled();
    const readRules = vi.fn().mockResolvedValue(new Uint8Array(NATIVE_CONSTRUCTION.rules.size));
    const openNested = vi.fn().mockResolvedValue({ readEntry: readRules });
    calls.open.mockResolvedValueOnce({ readEntry: calls.read }).mockResolvedValueOnce({ openNested });
    await expect(prepareNativeResources(selected, NATIVE_CONSTRUCTION.profile)).rejects.toThrow('construction-rules-mismatch');
    expect(openNested).toHaveBeenCalledWith(0xa8548fd9); expect(readRules).toHaveBeenCalledWith(0xf025a96c);
    expect(calls.plan).not.toHaveBeenCalled(); expect(calls.dispose).toHaveBeenCalledOnce();
  });
  it('rejects loose Soviet/Allied map aliases, loose campaign/rules and a non-stock file count before any archive opens', async () => {
    const add = (path: string) => [...files(), {path,file:new Blob(['untrusted'])}];
    for (const [path, reason] of [['C:\\Game\\.\\SOV01t.MAP','contain-derived-map'], ['./ALL01T.MAP','contain-derived-map'],
      ['C:\\Game\\.\\BATTLE.ini','loose-campaign'], ['./RuLes.INI','loose-rules'], ['extra.txt','soviet-installation-count']] as const) {
      await expect(prepareNativeResources(add(path),NATIVE_SOVIET.profile)).rejects.toThrow(reason);
    }
    expect(calls.open).not.toHaveBeenCalled(); expect(calls.plan).not.toHaveBeenCalled();
  });
  it('disposes the reader and rejects cancellation before creating a plan',async()=>{
    const control=new AbortController();calls.read.mockImplementation(async()=>{control.abort();return new Uint8Array([1]);});
    await expect(prepareNativeResources(files(),NATIVE_EXPERIMENT.profile,control.signal)).rejects.toMatchObject({name:'AbortError'});
    expect(calls.dispose).toHaveBeenCalledTimes(1);expect(calls.plan).not.toHaveBeenCalled();
  });
  it.each(['recipe','option','source','overlay'])('rejects unapproved %s metadata even with internally consistent hashes',field=>{
    const changed:any=manifest();if(field==='recipe')changed.recipe.version='2';if(field==='option')changed.recipe.options.variant='zero-player-objects';
    if(field==='source')changed.sourceDigests[0].id='another.map';if(field==='overlay')changed.overlays[0].sha256='0'.repeat(64);
    expect(()=>requireApprovedNativeManifest(changed)).toThrow('recipe-not-approved');
  });
});
