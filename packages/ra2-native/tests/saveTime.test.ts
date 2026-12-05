import { describe,it,expect } from 'vitest';
import { encodeCompoundStorage } from '../src/compoundStorage.js';
import { readSaveFileLastWriteTime } from '../src/upstream/adapter/saveTransfer.js';
import { readGuestFileSearch } from '../src/upstream/adapter/fileSearch.js';
import { NativeFileProvider } from '../src/files.js';
const time=133700000000000000n;
function bytes(value:bigint){const data=new Uint8Array(8),v=new DataView(data.buffer);v.setUint32(0,Number(value&0xffffffffn),true);v.setUint32(4,Number(value>>32n),true);return data;}
describe('actual native save header time, not invented mount time',()=>{
  it('reads a standard compound root stream and ignores unrelated directory dates',()=>{
    const source=encodeCompoundStorage({kind:'storage',name:'Root Entry',modified:time+999n,children:[{kind:'stream',name:'last save time',data:bytes(time)}]});
    expect(readSaveFileLastWriteTime(source)).toBe(time);
    const unknown=encodeCompoundStorage({kind:'storage',name:'Root Entry',modified:time,children:[]});expect(readSaveFileLastWriteTime(unknown)).toBeNull();
  });
  it('reads past a small prefix only within the save budget and preserves the exact guest FILETIME',async()=>{
    const data=encodeCompoundStorage({kind:'storage',name:'Root Entry',children:[{kind:'stream',name:'large',data:new Uint8Array(16000)},{kind:'stream',name:'last save time',data:bytes(time)}]});
    expect(data.length).toBeGreaterThan(4096);
    const provider=new NativeFileProvider('synthetic CFB, not RA2',[{path:'city.sav',file:new Blob([data.slice().buffer])}]);
    const found=await readGuestFileSearch(provider,'*.sav');expect(found).toHaveLength(1);expect(found[0]!.lastWriteTime).toBe(time);
  });
  it('corrupt/truncated or non-container data supplies no guessed time',()=>{
    expect(readSaveFileLastWriteTime(new Uint8Array([1,2,3]))).toBeNull();
    const source=encodeCompoundStorage({kind:'storage',name:'Root Entry',children:[]});expect(readSaveFileLastWriteTime(source.slice(0,512))).toBeNull();
  });
});
