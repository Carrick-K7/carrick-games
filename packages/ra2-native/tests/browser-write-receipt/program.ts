// SPDX-License-Identifier: GPL-3.0-or-later
// Authored tiny PE: actual imports and COM vtables, no original game bytes.
import { buildPe32 } from '../browser-validation/fixture/peBuilder';
export type Boundary = 'IStorage.Commit' | 'IStream.Commit' | 'IPropertyStorage.Commit' | 'FlushFileBuffers' | 'CloseHandle' | '_lclose';
export const DATA = 0x402000;
export const ABI: Record<string, number> = { 'KERNEL32.DLL!CreateFileA': 28, 'KERNEL32.DLL!WriteFile': 20,
  'KERNEL32.DLL!FlushFileBuffers': 4, 'KERNEL32.DLL!CloseHandle': 4, 'KERNEL32.DLL!_lcreat': 8,
  'KERNEL32.DLL!_lwrite': 12, 'KERNEL32.DLL!_lclose': 4, 'KERNEL32.DLL!GetLastError': 0, 'KERNEL32.DLL!Sleep': 4,
  'OLE32.DLL!StgCreateDocfile': 16, 'OLE32.DLL!StgOpenStorage': 24 };
export function program(boundary: Boundary, cleanMode?: number): Uint8Array {
  const text = new Uint8Array(0x1000), data = new Uint8Array(0x1000), dataView = new DataView(data.buffer);
  data.set(new TextEncoder().encode('receipt.sav\0'), 128);
  const wide = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) dataView.setUint16(offset + i * 2, value.charCodeAt(i), true); };
  wide(256, 'receipt.sav'); wide(384, 'Data');
  data.set(Uint8Array.from('3a01000000000000c000000000000046'.match(/../g)!, x => parseInt(x, 16)), 512);
  data.set(Uint8Array.from('e0859ff2f94f6810ab9108002b27b3d9'.match(/../g)!, x => parseInt(x, 16)), 544);
  data.set([7, 8, 9], 600);
  const build = () => buildPe32({ entryRva: 0x1000, sections: [{ name: '.text', data: text, characteristics: 0x60000020 },
    { name: '.data', data, characteristics: 0xc0000040 }], imports: [
      { dll: 'KERNEL32.DLL', names: Object.keys(ABI).filter(x => x.startsWith('KERNEL')).map(x => x.split('!')[1]!) },
      { dll: 'OLE32.DLL', names: ['StgCreateDocfile', 'StgOpenStorage'] },
    ] });
  const layout = build(); let at = 0;
  const emit = (...values: number[]) => { text.set(values, at); at += values.length; };
  const u32 = (value: number) => { new DataView(text.buffer).setUint32(at, value >>> 0, true); at += 4; };
  const push = (value: number) => { emit(0x68); u32(value); };
  const pushVar = (offset: number) => { emit(0xff, 0x35); u32(DATA + offset); };
  const api = (key: string) => { emit(0xff, 0x15); u32(layout.iat.get(key)!); };
  const save = (offset: number) => { emit(0xa3); u32(DATA + offset); };
  const store = (offset: number, value: number) => { emit(0xc7, 0x05); u32(DATA + offset); u32(value); };
  const com = (objectOffset: number, index: number, args: number[]) => {
    for (const value of [...args].reverse()) push(value);
    emit(0xa1); u32(DATA + objectOffset); emit(0x50, 0x8b, 0x08, 0xff, 0x51, index * 4);
  };
  if (boundary.includes('.')) {
    if (cleanMode === undefined) {
      [DATA + 8, 0, 0x1012, DATA + 256].forEach(push); api('OLE32.DLL!StgCreateDocfile');
      com(8, 3, [DATA + 384, 0x1012, 0, 0, DATA + 12]);
      com(12, 4, [DATA + 600, 3, DATA + 44]);
    } else {
      [DATA + 8, 0, 0, cleanMode, 0, DATA + 256].forEach(push); api('OLE32.DLL!StgOpenStorage');
      com(8, 4, [DATA + 384, 0, cleanMode, 0, DATA + 12]);
      com(12, 3, [DATA + 640, 3, DATA + 44]);
    }
    if (boundary === 'IPropertyStorage.Commit') {
      com(8, 0, [DATA + 512, DATA + 16]); com(16, 3, [DATA + 544, 0, 0, 0x12, DATA + 20]);
    }
    store(40, 0x1111);
    com(boundary === 'IStorage.Commit' ? 8 : boundary === 'IStream.Commit' ? 12 : 20,
      boundary === 'IStream.Commit' ? 8 : 9, [0]);
  } else {
    if (boundary === '_lclose') {
      push(0); push(DATA + 128); api('KERNEL32.DLL!_lcreat'); save(24);
      push(3); push(DATA + 600); pushVar(24); api('KERNEL32.DLL!_lwrite'); save(44);
    } else {
      [0, 0, 2, 0, 3, 0xc0000000, DATA + 128].forEach(push); api('KERNEL32.DLL!CreateFileA'); save(24);
      [0, DATA + 44, 3, DATA + 600].forEach(push); pushVar(24); api('KERNEL32.DLL!WriteFile');
    }
    store(40, 0x1111); pushVar(24); api(`KERNEL32.DLL!${boundary}`);
  }
  save(28); api('KERNEL32.DLL!GetLastError'); save(32); store(0, 1);
  const loop = at; push(100); api('KERNEL32.DLL!Sleep'); emit(0xe9); u32(loop - (at + 4));
  return build().exe;
}
