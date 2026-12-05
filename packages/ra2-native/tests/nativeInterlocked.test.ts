import {describe,it,expect} from 'vitest';
import {Win32Shim} from '../src/upstream/games/win32Shim.js';
import type {Win32Call} from '../src/upstream/vm86/win32.js';
function fixture(){
 const bytes=new Uint8Array(32*1024*1024),view=new DataView(bytes.buffer);
 const shim=new Win32Shim({read_memory:(p,n)=>bytes.subarray(p,p+n),write_memory:(b,p)=>{bytes.set(b,p);}},{guestMemoryBytes:bytes.length});
 const api=(name:string,args:number[])=>shim.dispatch({imported:{id:1,dll:'KERNEL32.DLL',name,key:`KERNEL32.DLL!${name}`,slot:0,stub:0,argBytes:args.length*4},stack:0x80000,args} as Win32Call)?.eax;
 return {bytes,view,shim,api};
}
describe('real serialized interlocked RMW over synthetic guest memory',()=>{
 it('Exchange writes and returns the initial word, preserving neighbours and LastError',()=>{
  const f=fixture();f.view.setUint32(0x100000,0x12345678,true);f.bytes[0x100004]=77;f.api('SetLastError',[919]);
  expect(f.api('InterlockedExchange',[0x100000,0xdeadbeef])).toBe(0x12345678);expect(f.view.getUint32(0x100000,true)).toBe(0xdeadbeef);expect(f.bytes[0x100004]).toBe(77);expect(f.api('GetLastError',[])).toBe(919);f.shim.dispose();
 });
 it('ExchangeAdd wraps 32 bits but returns the pre-add word',()=>{
  const f=fixture();f.view.setUint32(0x100000,0xffffffff,true);expect(f.api('InterlockedExchangeAdd',[0x100000,2])).toBe(0xffffffff);expect(f.view.getUint32(0x100000,true)).toBe(1);
  expect(f.api('InterlockedExchangeAdd',[0x100000,0xffffffff])).toBe(1);expect(f.view.getUint32(0x100000,true)).toBe(0);f.shim.dispose();
 });
 it('CompareExchange changes only equality and always returns the original word',()=>{
  const f=fixture();f.view.setUint32(0x100000,8,true);expect(f.api('InterlockedCompareExchange',[0x100000,9,7])).toBe(8);expect(f.view.getUint32(0x100000,true)).toBe(8);
  expect(f.api('InterlockedCompareExchange',[0x100000,9,8])).toBe(8);expect(f.view.getUint32(0x100000,true)).toBe(9);f.shim.dispose();
 });
 it('retains increment/decrement new-value returns and refuses invalid memory rather than dummy success',()=>{
  const f=fixture();f.view.setUint32(0x100000,0xffffffff,true);expect(f.api('InterlockedIncrement',[0x100000])).toBe(0);expect(f.api('InterlockedDecrement',[0x100000])).toBe(0xffffffff);
  for(const p of [0,0x100001,f.bytes.length,0xfffffffc])expect(()=>f.api('InterlockedExchange',[p,3])).toThrow('Interlocked');expect(f.view.getUint32(0x100000,true)).toBe(0xffffffff);f.shim.dispose();
 });
});
