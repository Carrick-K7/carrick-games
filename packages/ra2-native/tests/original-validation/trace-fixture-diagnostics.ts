// SPDX-License-Identifier: GPL-3.0-or-later
// Observation only: no register, guest code, scheduler, API return or memory writes.
import * as abi from '../../src/upstream/vm86/pe';
export function createReadonlyDiagnostics(emulator:any,shim:any) {
  const cpu=emulator.v86.cpu;
  const u32=(address:number)=>new DataView(emulator.read_memory(address>>>0,4).slice().buffer).getUint32(0,true);
  const words=(address:number,count:number)=>{if(address<4||address+count*4>640*1024*1024)return[];const bytes=emulator.read_memory(address,count*4).slice();const view=new DataView(bytes.buffer);return Array.from({length:count},(_,i)=>view.getUint32(i*4,true));};
  const code=(address:number)=>address>=0x400000&&address<0x28000000?Array.from(emulator.read_memory(address,32)):[];
  const slices={count:0,totalMs:0,maxMs:0,lastMs:0,lastReturn:null as number|null};
  const original=cpu.main_loop;
  cpu.main_loop=function(...args:any[]){const start=performance.now();try{const value=original.apply(this,args);slices.lastReturn=value;return value;}finally{const ms=performance.now()-start;slices.count++;slices.totalMs+=ms;slices.maxMs=Math.max(slices.maxMs,ms);slices.lastMs=ms;}};
  const regs=(values:number[])=>Object.fromEntries(['eax','ecx','edx','ebx','esp','ebp','esi','edi'].map((key,i)=>[key,values[i]>>>0]));
  const descriptorBase=(offset:number)=>{const b=emulator.read_memory((cpu.gdtr_offset[0]>>>0)+offset,8);return(b[2]|b[3]<<8|b[4]<<16|b[7]<<24)>>>0;};
  function cpuSnapshot(detail=false){
    const values=Array.from(cpu.reg32,(n:any)=>n>>>0) as number[];
    const appTss=descriptorBase(0x20);
    const snapshot:any={eip:cpu.instruction_pointer[0]>>>0,previousEip:cpu.previous_ip[0]>>>0,registers:regs(values),segments:Array.from(cpu.sreg),flags:cpu.flags[0]>>>0,flagsChanged:cpu.flags_changed[0]>>>0,inHalt:cpu.in_hlt[0],instructionCounter:cpu.instruction_counter[0]>>>0,tsc:Array.from(cpu.current_tsc),slices:{...slices},schedulerTick:emulator.v86.tick_counter,jitCacheSize:cpu.wm.exports.jit_get_cache_size(),wasmMemoryBytes:cpu.wasm_memory.buffer.byteLength,currentThread:u32(abi.HYPERCALL_THREAD_CURRENT),nextThread:u32(abi.HYPERCALL_THREAD_NEXT),guestSchedulerTicks:u32(abi.GUEST_SCHEDULER_TICKS),hypercallRequest:u32(abi.HYPERCALL_REQUEST),hypercallStack:u32(abi.HYPERCALL_STACK),importActive:u32(abi.HYPERCALL_IMPORT_ACTIVE),callbackDepth:u32(abi.HYPERCALL_CALLBACK_DEPTH),loaderOwner:u32(abi.GUEST_DLL_LOADER_OWNER),appTss:{base:appTss,eip:u32(appTss+0x20),eflags:u32(appTss+0x24),registers:regs([u32(appTss+0x28),u32(appTss+0x2c),u32(appTss+0x30),u32(appTss+0x34),u32(appTss+0x38),u32(appTss+0x3c),u32(appTss+0x40),u32(appTss+0x44)])}};
    if(detail){snapshot.stack=words(values[4],32);snapshot.code=code(snapshot.eip);snapshot.threads=shim.inspectGuestThreads().map((t:any)=>{const ptr=u32(abi.GUEST_THREAD_CONTEXT_ESPS+t.id*4);const saved=words(ptr,10);const esp=saved.length?(saved[3]+8)>>>0:0;return{...t,staticTls:u32(abi.GUEST_THREAD_STATIC_TLS+t.id*4),dllState:u32(abi.GUEST_THREAD_DLL_STATE+t.id*4),contextPointer:ptr,savedRegisters:saved.length?regs([saved[7],saved[6],saved[5],saved[4],esp,saved[2],saved[1],saved[0]]):null,savedEip:saved[9],savedFlags:saved[8],savedStack:words(esp,32),savedCode:saved.length?code(saved[9]):[]};});}
    return snapshot;
  }
  return{cpuSnapshot,u32,words,code};
}
