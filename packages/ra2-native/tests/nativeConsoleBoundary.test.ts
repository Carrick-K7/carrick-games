import {describe,it,expect} from 'vitest';
import {Win32Shim} from '../src/upstream/games/win32Shim.js';
import type {Win32Call} from '../src/upstream/vm86/win32.js';
describe('GUI host without an attached Windows console',()=>{
 it('rejects console-mode queries without creating a console or inventing output flags',()=>{
  const memory=new Uint8Array(32*1024*1024),view=new DataView(memory.buffer);
  const shim=new Win32Shim({read_memory:(p,n)=>memory.subarray(p,p+n),write_memory:(b,p)=>{memory.set(b,p);}});
  const api=(name:string,args:number[])=>shim.dispatch({imported:{id:1,dll:'KERNEL32.DLL',name,key:`KERNEL32.DLL!${name}`,slot:0,stub:0,argBytes:args.length*4},stack:0x80000,args} as Win32Call)?.eax;
  const stdout=api('GetStdHandle',[0xfffffff5])!;view.setUint32(0x100000,0xcafe1234,true);
  for(const handle of [stdout,0,0xffffffff,0x12345]){
   expect(api('GetConsoleMode',[handle,0x100000])).toBe(0);expect(api('GetLastError',[])).toBe(6);expect(view.getUint32(0x100000,true)).toBe(0xcafe1234);
  }
  expect(api('GetConsoleMode',[stdout,0])).toBe(0);shim.dispose();
 });
});
