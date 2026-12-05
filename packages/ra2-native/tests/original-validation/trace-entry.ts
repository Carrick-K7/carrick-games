// SPDX-License-Identifier: GPL-3.0-or-later
// Private original-program observation. No guest code/results/checks altered.
import { NativeFileProvider } from '../../src/files';
import { decodeGuestFrame } from '../../src/frame';
import { VmCore } from '../../src/upstream/adapter/vmCore';
import { createRa2VmPlatform, prepareRa2Source } from '../../src/upstream/games/ra2/composition';
import { WebAudioPcmSink } from '../../src/upstream/adapter/audio';
import { HYPERCALL_LAST_ERROR,HYPERCALL_THREAD_CURRENT } from '../../src/upstream/vm86/pe';
import { createReadonlyDiagnostics } from './trace-fixture-diagnostics';

export async function traceOriginal() {
  const selected=Array.from((document.querySelector('#installation') as HTMLInputElement).files??[]);
  const entries=selected.map(file=>({path:file.webkitRelativePath.split('/').slice(1).join('/'),file}));
  const files=new NativeFileProvider('Private original XWIS distribution, readonly originals + volatile guest working cache',entries,{durability:'volatile',async commit(){}},new Map(),true);
  const started=performance.now(),elapsed=()=>performance.now()-started;
  const report:any={scope:'Original program startup/menu observation only; not gameplay or entitlement verification',selectedFiles:entries.length,selectedBytes:entries.reduce((n,x)=>n+x.file.size,0),workingCacheEnabled:true,fastFileRead:true,statuses:[],firstCalls:[],tailCalls:[],counts:{},calls:0,frames:0,frameEvents:[],samples:[],cpuSamples:[],blocked:[],fileOperations:[],fileOperationCounts:{},pendingFileOperations:[],callSites:{},cleanup:{coreDestroyed:false,audioDestroyed:false}};
  const pending=new Map<number,any>();let fileSequence=0;
  for(const operation of ['read','readPrefix','readRange','write','list'] as const){const original=(files[operation] as any).bind(files);(files as any)[operation]=async(...args:any[])=>{const item:any={id:++fileSequence,operation,path:args[0],atMs:elapsed(),...(operation==='readRange'?{offset:args[1],length:args[2]}:operation==='readPrefix'?{length:args[1]}:operation==='write'?{bytes:args[1]?.length}:{})};pending.set(item.id,item);report.fileOperationCounts[operation]=(report.fileOperationCounts[operation]??0)+1;try{const result=await original(...args);item.resultBytes=result===null?null:result instanceof Uint8Array?result.length:result?.totalSize;item.durationMs=elapsed()-item.atMs;if(report.fileOperations.length<2000)report.fileOperations.push(item);return result;}catch(error){item.error=String(error);report.fileOperations.push(item);throw error;}finally{pending.delete(item.id);}};}
  let finish!:()=>void;const finished=new Promise<void>(resolve=>{finish=resolve;});
  const audio=new WebAudioPcmSink({onError:error=>{report.audioError=String(error);}});
  let core:VmCore|undefined,memory:any,shim:any,observe:ReturnType<typeof createReadonlyDiagnostics>|undefined;
  const cstring=(address:number)=>{if(!address)return null;const b=memory.read_memory(address,256);const end=b.indexOf(0);return new TextDecoder('windows-1252').decode(b.subarray(0,end<0?256:end));};
  const safeArgs=(call:any)=>{const keys:Record<string,number[]>={GetModuleHandleA:[0],LoadLibraryA:[0],GetProcAddress:[1],CreateFileA:[0],GetFileAttributesA:[0],FindFirstFileA:[0],GetDriveTypeA:[0]};const result:Record<string,string|null>={};for(const index of keys[call.imported.name]??[]){if(call.imported.name==='GetProcAddress'&&call.args[index]<65536)continue;result[index]=cstring(call.args[index]);}return result;};
  const platform=createRa2VmPlatform({wasmUrl:'/__cpu.wasm',firmwareUrl:'/__firmware.bin',audio,fastFileRead:true,fetchBytes:async url=>new Uint8Array(await(await fetch(url)).arrayBuffer()),scheduleFrame:emit=>emit()});
  const factory=platform.createShim;
  platform.createShim=(emulator,options,hooks)=>{
    memory=emulator;shim=factory(emulator,options,hooks);observe=createReadonlyDiagnostics(memory,shim);
    const dispatch=shim.dispatch.bind(shim);
    shim.dispatch=(call:any)=>{
      const key=call.imported.key,number=++report.calls,thread=observe!.u32(HYPERCALL_THREAD_CURRENT),returnAddress=observe!.u32(call.stack);
      const item:any={number,time:elapsed(),thread,key,args:[...call.args],stack:call.stack,returnAddress,lastErrorBefore:observe!.u32(HYPERCALL_LAST_ERROR)};
      if(number<=200){item.stackWords=observe!.words(call.stack,24);item.strings=safeArgs(call);}
      report.counts[key]=(report.counts[key]??0)+1;
      const site=`${thread}:${key}@${returnAddress.toString(16)}`;report.callSites[site]=(report.callSites[site]??0)+1;
      const result=dispatch(call);
      item.result=result===null?null:{eax:result.eax,edx:result.edx,exit:result.exit,delayMs:result.delayMs};item.lastErrorAfter=observe!.u32(HYPERCALL_LAST_ERROR);
      if(report.firstCalls.length<200)report.firstCalls.push(item);
      report.tailCalls.push(item);if(report.tailCalls.length>64)report.tailCalls.shift();
      if(result?.exit)report.exit=item;
      return result;
    };return shim;
  };
  let deadline:ReturnType<typeof setTimeout>|undefined,cpuTimer:ReturnType<typeof setInterval>|undefined,detailTimer:ReturnType<typeof setInterval>|undefined,sampling=false;
  const canvas=document.querySelector('#nativeCanvas') as HTMLCanvasElement;
  const sample=async(label:string)=>{
    if(!observe||!core||sampling)return;sampling=true;
    try{const value:any={label,atMs:elapsed(),calls:report.calls,frames:report.frames,cpu:observe.cpuSnapshot(true),counts:{...report.counts},tailCalls:report.tailCalls.slice(-16),pendingFiles:[...pending.values()],shellPage:shim.inspectShellPageTitle(),windows:shim.inspectWindowState(),controls:shim.inspectVisibleControlContent(),controlItems:shim.inspectControlItems(),callback:shim.inspectCallbackState(),resources:shim.inspectResourceCounts(),heap:shim.inspectHeapState(),failedOpens:[...shim.failedOpens]};value.diagnostics=await core.getDiagnostics('sample');report.samples.push(value);await (globalThis as any).__traceSample?.(value);}catch(error){report.sampleErrors??=[];report.sampleErrors.push(String(error));}finally{sampling=false;}
  };
  try{
    const source=await prepareRa2Source(files);report.nativeLauncher=!!source.nativeLauncher;report.memoryBytes=source.game.guestMemoryBytes;
    core=new VmCore({onStatus:status=>{report.statuses.push({...status,time:elapsed()});if(['blocked','error','exited','stopped'].includes(status.phase))finish();},onFrame:frame=>{report.frames++;report.frameEvents.push({time:elapsed(),width:frame.width,height:frame.height});const decoded=decodeGuestFrame(frame);canvas.width=decoded.width;canvas.height=decoded.height;canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(decoded.rgba),decoded.width,decoded.height),0,0);},onShellPage:title=>{report.shellPages??=[];report.shellPages.push({time:elapsed(),title});},onBlocked:call=>report.blocked.push(call.imported.key)},source,platform);
    deadline=setTimeout(()=>{report.observationDeadline=true;finish();},60000);
    await core.start();await sample('started');
    cpuTimer=setInterval(()=>{if(observe&&report.cpuSamples.length<500)report.cpuSamples.push({atMs:elapsed(),calls:report.calls,frames:report.frames,...observe.cpuSnapshot(false)});},500);
    detailTimer=setInterval(()=>void sample('periodic'),5000);
    await finished;clearInterval(cpuTimer);clearInterval(detailTimer);await sample('terminal-or-deadline');
    report.diagnostics=await core.getDiagnostics('sample');report.pendingFileOperations=[...pending.values()];
    report.codeAtEnd=[0x4918f0,0x68e708,0x785b7a,0x784faf,0x4068f0].map(address=>({address,bytes:Array.from(memory.read_memory(address,32))}));
  }catch(error){report.error=error instanceof Error?error.stack:String(error);}
  finally{clearTimeout(deadline);clearInterval(cpuTimer);clearInterval(detailTimer);try{await core?.destroy();report.cleanup.coreDestroyed=true;}finally{await audio.destroy();report.cleanup.audioDestroyed=true;}}
  report.elapsedMs=elapsed();return report;
}
