import { describe,it,expect,vi,afterEach } from 'vitest';
import { Win32Shim } from '../src/upstream/games/win32Shim.js';
import { ra2Win32ArgBytes } from '../src/upstream/games/ra2/abi.js';
import type { Win32Call } from '../src/upstream/vm86/win32.js';
const call=(dll:string,name:string,args:number[]):Win32Call=>({imported:{id:1,dll,name,key:`${dll}!${name}`,slot:0,stub:0,argBytes:args.length*4},stack:0x80000,args});
afterEach(()=>vi.unstubAllGlobals());
describe('explicit external execution policy, not fake native launch success',()=>{
  it('denies ShellExecute with the documented failure range and no external side effect',()=>{
    const memory=new Uint8Array(32*1024*1024),open=vi.fn(),fetch=vi.fn();vi.stubGlobal('open',open);vi.stubGlobal('fetch',fetch);
    const shim=new Win32Shim({read_memory:(p,n)=>memory.subarray(p,p+n),write_memory:(b,p)=>{memory.set(b,p);}});
    expect(ra2Win32ArgBytes('SHELL32.DLL','ShellExecuteA')).toBe(24);
    expect(shim.dispatch(call('SHELL32.DLL','ShellExecuteA',[0,0,0,0,0,1]))?.eax).toBe(5);
    expect(shim.dispatch(call('KERNEL32.DLL','GetLastError',[]))?.eax).toBe(5);
    expect(open).not.toHaveBeenCalled();expect(fetch).not.toHaveBeenCalled();shim.dispose();
  });
});
