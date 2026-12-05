import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadNativeRuntimeAssets, NATIVE_RUNTIME_ARTIFACTS } from '../src/nativeRuntimeAssets.js';
const encoder=new TextEncoder();
function wire(value:any):Uint8Array {const canonical=(v:any):string=>Array.isArray(v)?`[${v.map(canonical).join(',')}]`:v&&typeof v==='object'?`{${Object.keys(v).sort().map(k=>`${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`:JSON.stringify(v);return encoder.encode(canonical(value)+'\n');}
const realDigest=crypto.subtle.digest.bind(crypto.subtle);
async function hash(bytes:Uint8Array){return Array.from(new Uint8Array(await realDigest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');}
let memory:Map<string,Uint8Array>, fetcher:ReturnType<typeof vi.fn>, identity:any, prepared:any;
const base='http://localhost/games/red-homestead/fixture/';
beforeEach(async()=>{
  vi.stubGlobal('location',{href:'http://localhost/',origin:'http://localhost'});
  // In-memory schema fixtures, NOT a prepared release/source package. Artifact digest results below
  // are deliberately substituted; no FOSS CPU is compiled/instantiated and no game/VM is run.
  const inputs={schemaVersion:2,algorithm:'red-homestead-native-prepared-v2',owner:'games/red-homestead',purpose:'source-preparation-candidate',runtimeVersion:'prepared-1',
    sources:[{path:'SYNTHETIC-CONTRACT-FIXTURE-NOT-RELEASE-SOURCE'}],workspaces:[],artifacts:NATIVE_RUNTIME_ARTIFACTS};
  identity={schemaVersion:2,runtime:{id:'red-homestead-native',version:'prepared-1',sha256:await hash(wire(inputs))},inputs};
  const artifact={schemaVersion:2,policy:inputs.algorithm,runtimeSha256:identity.runtime.sha256,artifacts:NATIVE_RUNTIME_ARTIFACTS};
  memory=new Map([['native/identity.json',wire(identity)],['native/artifact-manifest.json',wire(artifact)]]);
  const files=[];for(const [path,bytes]of memory)files.push({path:path.slice(7),bytes:bytes.length,sha256:await hash(bytes)});
  for(const spec of Object.values(NATIVE_RUNTIME_ARTIFACTS)){memory.set(spec.path,new Uint8Array(spec.bytes));files.push({path:spec.path.slice(7),bytes:spec.bytes,sha256:spec.sha256});}
  const sourceArchive={path:`corresponding-source-${identity.runtime.sha256}.tar`,bytes:1,sha256:'c'.repeat(64)};
  files.push(sourceArchive,{path:'licenses/NOTICE.txt',bytes:1,sha256:'d'.repeat(64)});
  prepared={schemaVersion:2,policy:inputs.algorithm,status:'candidate-not-release-verified',runtime:identity.runtime,artifacts:NATIVE_RUNTIME_ARTIFACTS,sourceArchive,files};
  memory.set('native/prepared-manifest.json',wire(prepared));
  fetcher=vi.fn(async(url:string)=>{
    const bytes=memory.get(url.slice(base.length)), response=new Response(bytes?new Uint8Array(bytes):null,{status:bytes?200:404});
    Object.defineProperty(response,'url',{value:url});return response;
  });vi.stubGlobal('fetch',fetcher);
  vi.spyOn(crypto.subtle,'digest').mockImplementation(async(algorithm,data)=>{
    const bytes=new Uint8Array(data instanceof ArrayBuffer?data:data.buffer,data instanceof ArrayBuffer?0:data.byteOffset,data instanceof ArrayBuffer?data.byteLength:data.byteLength);
    const spec=Object.values(NATIVE_RUNTIME_ARTIFACTS).find(value=>value.bytes===bytes.length);
    if(spec&&bytes.every(value=>value===0))return Uint8Array.from(spec.sha256.match(/../g)!,value=>parseInt(value,16)).buffer;
    return realDigest(algorithm,data);
  });
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('schema2 runtime asset data gate — synthetic memory/digest fixtures only',()=>{
  it('checks canonical R and every fixed artifact without downloading source code/archive',async()=>{
    const ready=await loadNativeRuntimeAssets(path=>base+path);expect(ready.runtime).toEqual(identity.runtime);
    expect(ready.sourceArchiveUrl).toBe(base+'native/'+prepared.sourceArchive.path);expect(fetcher).toHaveBeenCalledTimes(6);
    for(const [,options]of fetcher.mock.calls)expect(options).toMatchObject({credentials:'omit',redirect:'error'});
  });
  it.each(['schema','synthetic','R'])('rejects incompatible %s identity before artifact fetch',async kind=>{
    if(kind==='schema')identity.schemaVersion=1;if(kind==='synthetic')identity.runtime.id='red-homestead-native-synthetic';if(kind==='R')identity.runtime.sha256='0'.repeat(64);
    memory.set('native/identity.json',wire(identity));await expect(loadNativeRuntimeAssets(path=>base+path)).rejects.toThrow('native-runtime-');expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it('fails honestly on missing assets',async()=>{
    memory.delete('native/cpu.wasm');await expect(loadNativeRuntimeAssets(path=>base+path)).rejects.toThrow('runtime-http');
  });
  it('rejects corrupt artifact bytes and oversized responses',async()=>{
    memory.get('native/boot.bin')![0]=1;await expect(loadNativeRuntimeAssets(path=>base+path)).rejects.toThrow('artifact-integrity');
    memory.set('native/boot.bin',new Uint8Array(65537));await expect(loadNativeRuntimeAssets(path=>base+path)).rejects.toThrow('runtime-size');
  });
  it('rejects duplicate/noncanonical metadata instead of silently normalizing it',async()=>{
    memory.set('native/identity.json',encoder.encode(JSON.stringify(identity)));await expect(loadNativeRuntimeAssets(path=>base+path)).rejects.toThrow('noncanonical');
  });
  it('rejects a BOM even when the inventory matches its raw bytes',async()=>{
    const original=memory.get('native/identity.json')!, bom=new Uint8Array(original.length+3);bom.set([0xef,0xbb,0xbf]);bom.set(original,3);
    memory.set('native/identity.json',bom);
    const entry=prepared.files.find((row:any)=>row.path==='identity.json');entry.bytes=bom.length;entry.sha256=await hash(bom);
    memory.set('native/prepared-manifest.json',wire(prepared));
    await expect(loadNativeRuntimeAssets(path=>base+path)).rejects.toThrow('runtime-json');
  });
  it('rejects a changing or foreign resolver before fetching',async()=>{
    await expect(loadNativeRuntimeAssets(path=>'https://remote.invalid/'+path)).rejects.toThrow('unowned-path');expect(fetcher).not.toHaveBeenCalled();
  });
  it('honors cancellation before network work',async()=>{
    const controller=new AbortController();controller.abort();await expect(loadNativeRuntimeAssets(path=>base+path,controller.signal)).rejects.toMatchObject({name:'AbortError'});expect(fetcher).not.toHaveBeenCalled();
  });
});
