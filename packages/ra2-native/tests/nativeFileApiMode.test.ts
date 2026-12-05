import {describe,it,expect} from 'vitest';
import {Win32Shim} from '../src/upstream/games/win32Shim.js';
import {HYPERCALL_THREAD_CURRENT} from '../src/upstream/vm86/pe.js';
import type {Win32Call} from '../src/upstream/vm86/win32.js';
import {decodeWindowsBytes,encodeWindowsText} from '../src/windowsEncoding.js';
function fixture(){const memory=new Uint8Array(32*1024*1024),view=new DataView(memory.buffer);const shim=new Win32Shim({read_memory:(p,n)=>memory.subarray(p,p+n),write_memory:(b,p)=>{memory.set(b,p);}});const api=(name:string,args:number[]=[])=>shim.dispatch({imported:{id:1,dll:'KERNEL32.DLL',name,key:`KERNEL32.DLL!${name}`,slot:0,stub:0,argBytes:args.length*4},stack:0x80000,args}as Win32Call)?.eax;return{shim,api,view};}
describe('real process file-API character-set mode',()=>{
 it('starts ANSI, changes mode across threads, and isolates another process',()=>{
  const a=fixture(),b=fixture();expect(a.api('AreFileApisANSI')).toBe(1);a.api('SetLastError',[321]);a.api('SetFileApisToOEM');expect(a.api('AreFileApisANSI')).toBe(0);expect(a.api('GetLastError')).toBe(321);
  a.view.setUint32(HYPERCALL_THREAD_CURRENT,1,true);expect(a.api('AreFileApisANSI')).toBe(0);a.api('SetFileApisToANSI');a.view.setUint32(HYPERCALL_THREAD_CURRENT,0,true);expect(a.api('AreFileApisANSI')).toBe(1);expect(b.api('AreFileApisANSI')).toBe(1);a.shim.dispose();b.shim.dispose();
 });
 it('uses the same actual CP950 file bytes in this equal-ACP/OEM profile',()=>{
  const a=fixture();expect(a.api('GetACP')).toBe(950);expect(a.api('GetOEMCP')).toBe(950);const text='地圖.sav',ansi=encodeWindowsText(text,0),oem=encodeWindowsText(text,1);expect(ansi.bytes).toEqual(oem.bytes);expect(decodeWindowsBytes(ansi.bytes,0)).toBe(text);expect(decodeWindowsBytes(oem.bytes,1)).toBe(text);a.shim.dispose();
 });
});
