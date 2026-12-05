import {describe,it,expect} from 'vitest';
import {Win32Shim} from '../src/upstream/games/win32Shim.js';
import type {Win32Call} from '../src/upstream/vm86/win32.js';
const OLD=134379883044490000n,NEW=134379886448130000n;
function fixture(mirror=false){
 const ram=new Uint8Array(32*1024*1024),v=new DataView(ram.buffer),name=0x100000,out=0x101000,time=0x102000;
 const shim=new Win32Shim({read_memory:(p,n)=>ram.subarray(p,p+n),write_memory:(b,p)=>{ram.set(b,p);}},{guestMemoryBytes:ram.length,enableFastFileMirror:mirror,fastFileMirrorBase:0x1800000,fastFileMirrorTop:0x1c00000,fastFileMirrorLimit:0x400000});
 const str=(s:string)=>{ram.fill(0,name,name+256);ram.set(new TextEncoder().encode(s),name);return name;};
 const api=(n:string,args:number[])=>shim.dispatch({imported:{id:1,dll:'KERNEL32.DLL',name:n,key:`KERNEL32.DLL!${n}`,slot:0,stub:0,argBytes:args.length*4},stack:0x80000,args}as Win32Call)?.eax;
 const listed=(t:bigint|undefined,size=99)=>shim.setFileSearchResults('*.sav',[{path:'slot.sav',size,...(t===undefined?{}:{lastWriteTime:t})}]);
 const search=()=>{const h=api('FindFirstFileA',[str('*.sav'),out]);expect(h).not.toBe(0xffffffff);const r={time:v.getBigUint64(out+20,true),size:v.getUint32(out+32,true)};api('FindClose',[h!]);return r;};
 const open=()=>api('CreateFileA',[str('slot.sav'),0x80000000,3,0,3,0,0])!;
 return{shim,ram,v,api,listed,search,open,time,str};
}
describe('fresh embedded save time survives mounted enumeration',()=>{
 for(const mirror of [false,true])it(`retains exact time with actual mount/mirror=${mirror} and current byte size`,()=>{
  const f=fixture(mirror);f.listed(OLD);expect(f.search()).toEqual({time:OLD,size:99});f.shim.mountFile('SLOT.SAV',new Uint8Array(4));const handle=f.open();f.api('CloseHandle',[handle]);
  expect(f.search()).toEqual({time:OLD,size:4});f.listed(NEW);expect(f.search()).toEqual({time:NEW,size:4});f.shim.dispose();
 });
 it('keeps explicit guest written time, including zero, above embedded metadata',()=>{
  const f=fixture();f.shim.mountFile('slot.sav',new Uint8Array(4));f.listed(OLD);const h=f.open();
  for(const t of [NEW,0n]){f.v.setBigUint64(f.time,t,true);expect(f.api('SetFileTime',[h,0,0,f.time])).toBe(1);expect(f.search().time).toBe(t);}
  f.api('CloseHandle',[h]);f.shim.dispose();
 });
 it('does not treat creation/access timestamps as a written-time override',()=>{
  const f=fixture();f.shim.mountFile('slot.sav',new Uint8Array(4));f.listed(OLD);const h=f.open();f.v.setBigUint64(f.time,NEW,true);expect(f.api('SetFileTime',[h,f.time,f.time,0])).toBe(1);expect(f.search().time).toBe(OLD);f.api('CloseHandle',[h]);f.shim.dispose();
 });
 it('retains unknown zero rather than inventing now and discards old override on invalidation',()=>{
  const f=fixture();f.shim.mountFile('slot.sav',new Uint8Array(4));f.listed(OLD);const h=f.open();f.v.setBigUint64(f.time,NEW,true);f.api('SetFileTime',[h,0,0,f.time]);f.api('CloseHandle',[h]);
  f.shim.invalidateMountedFile('slot.sav');f.shim.mountFile('slot.sav',new Uint8Array(7));f.listed(undefined);expect(f.search()).toEqual({time:0n,size:7});f.listed(OLD);expect(f.search()).toEqual({time:OLD,size:7});f.shim.dispose();
 });
 it('preserves real guest write timestamps over an older embedded timestamp',()=>{
  const f=fixture();f.shim.mountFile('slot.sav',new Uint8Array(4));f.listed(OLD);
  const h=f.api('CreateFileA',[f.str('slot.sav'),0x40000000,3,0,3,0,0])!;f.ram[f.time+64]=9;
  expect(f.api('WriteFile',[h,f.time+64,1,f.time+80,0])).toBe(1);f.api('CloseHandle',[h]);
  const written=f.search().time;expect(written).not.toBe(OLD);expect(written).not.toBe(0n);
  const readHandle=f.open();expect(f.api('GetFileTime',[readHandle,0,0,f.time])).toBe(1);expect(f.v.getBigUint64(f.time,true)).toBe(written);f.api('CloseHandle',[readHandle]);f.shim.dispose();
 });
});
