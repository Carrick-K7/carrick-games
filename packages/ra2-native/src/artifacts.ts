// SPDX-License-Identifier: GPL-3.0-or-later
export const NATIVE_ARTIFACTS = Object.freeze({
  cpu: { path:'native/cpu.wasm', sha256:'b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3', bytes:1887751 },
  firmware: { path:'native/boot.bin', sha256:'03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3', bytes:65536 },
  worklet: { path:'native/pcmStreamWorklet.js', sha256:'a23e189d97747efe1cb30f26df616c8363e108a2cc3455d4252b34d334ac3c99', bytes:6000 },
});
export const sha256 = async(bytes:Uint8Array):Promise<string> => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes))),value=>value.toString(16).padStart(2,'0')).join('');
export function checkAborted(signal?:AbortSignal):void {if(signal?.aborted)throw new DOMException('Native session preparation canceled','AbortError');}
export interface LoadedNativeArtifacts { cpuUrl:string; firmwareUrl:string; workletUrl:string; cpu:WebAssembly.Module; firmware:Uint8Array }
/** resolveAsset must be the owning GameHost's per-instance assetUrl closure, not user input. */
export async function loadNativeArtifacts(resolveAsset:(relative:string)=>string,signal?:AbortSignal):Promise<LoadedNativeArtifacts> {
  const urls=Object.fromEntries(Object.entries(NATIVE_ARTIFACTS).map(([key,asset])=>[key,new URL(resolveAsset(asset.path),location.href)])) as Record<keyof typeof NATIVE_ARTIFACTS,URL>;
  const base=urls.cpu.pathname.slice(0,urls.cpu.pathname.lastIndexOf('/')+1);
  for(const url of Object.values(urls))if(url.origin!==location.origin||!url.pathname.startsWith(base)||url.username||url.password||url.search||url.hash)throw new Error('native-artifact-outside-owned-base');
  async function load(key:keyof typeof NATIVE_ARTIFACTS):Promise<Uint8Array> {
    const spec=NATIVE_ARTIFACTS[key];checkAborted(signal);
    const response=await fetch(urls[key].href,{signal,credentials:'omit'});
    if(!response.ok||response.url!==urls[key].href)throw new Error(`native-artifact-http:${key}:${response.status}`);
    const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>spec.bytes))throw new Error(`native-artifact-size:${key}`);
    if(!response.body)throw new Error(`native-artifact-no-body:${key}`);
    const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
    try{for(;;){const {value,done}=await reader.read();checkAborted(signal);if(done)break;total+=value.byteLength;if(total>spec.bytes)throw new Error(`native-artifact-size:${key}`);chunks.push(value);}}
    catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
    if(total!==spec.bytes)throw new Error(`native-artifact-size:${key}`);
    const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    if(await sha256(bytes)!==spec.sha256)throw new Error(`native-artifact-integrity:${key}`);checkAborted(signal);return bytes;
  }
  const [cpuBytes,firmware]=await Promise.all([load('cpu'),load('firmware'),load('worklet')]);
  const cpu=await WebAssembly.compile(cpuBytes.slice().buffer);checkAborted(signal);
  if(!WebAssembly.Module.exports(cpu).some(value=>value.kind==='function'&&value.name==='ra2vm_cpu_single_step'))throw new Error('native-cpu-capability-missing');
  return {cpuUrl:urls.cpu.href,firmwareUrl:urls.firmware.href,workletUrl:urls.worklet.href,cpu,firmware};
}
