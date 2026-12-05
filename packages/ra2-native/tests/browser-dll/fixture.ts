// SPDX-License-Identifier: GPL-3.0-or-later
// Authored synthetic PE/DLLs only. No original executable bytes or behavior patches.
import { buildPe32, type BuiltPe } from '../browser-validation/fixture/peBuilder';
import { GUEST_THREAD_TLS_ABI } from '../../src/upstream/vm86/pe';
export const LOG = 0x402000;
export const THREAD_STARTED = LOG + 4;
const BASE = 0x1000000, DATA = BASE + 0x2000;
export type DllCase = 'graph' | 'shared' | 'missing' | 'ordinal' | 'false' | 'cycle' | 'tls-invalid' | 'reloc-missing' | 'thread' | 'preload' | 'zero-entry' | 'export-hole' | 'main-tls' | 'tls-dynamic';
class Code {
  bytes: number[] = [];
  relocations: number[] = [];
  emit(...values: number[]) { this.bytes.push(...values); return this; }
  u32(value: number, relocate = false) {
    if (relocate) this.relocations.push(0x1000 + this.bytes.length);
    return this.emit(value & 255, value >>> 8 & 255, value >>> 16 & 255, value >>> 24);
  }
  log(value: number) { return this.emit(0xa1).u32(LOG).emit(0x6b, 0xc0, 10, 0x83, 0xc0, value, 0xa3).u32(LOG); }
  assertEax(value: number) { return this.emit(0x3d).u32(value).emit(0x74, 2, 0x0f, 0x0b); }
  ret(value: number, pop = 0) { this.emit(0xb8).u32(value); return pop ? this.emit(0xc2, pop, 0) : this.emit(0xc3); }
  pad(size: number) { if (this.bytes.length > size) throw new Error('Synthetic code overlap'); while (this.bytes.length < size) this.bytes.push(0x90); }
}
function rawOffset(pe: BuiltPe, rva: number) {
  const v = new DataView(pe.exe.buffer), off = v.getUint32(0x3c, true), table = off + 24 + v.getUint16(off + 20, true);
  for (let i = 0; i < v.getUint16(off + 6, true); i++) {
    const section = table + i * 40, start = v.getUint32(section + 12, true), size = v.getUint32(section + 16, true);
    if (rva >= start && rva < start + size) return v.getUint32(section + 20, true) + rva - start;
  }
  throw new Error('Fixture RVA absent');
}
function ordinalImports(pe: BuiltPe) {
  const v = new DataView(pe.exe.buffer), opt = v.getUint32(0x3c, true) + 24;
  let descriptor = rawOffset(pe, v.getUint32(opt + 104, true));
  for (; v.getUint32(descriptor + 12, true); descriptor += 20) {
    const ilt = v.getUint32(descriptor, true), iat = v.getUint32(descriptor + 16, true);
    for (let i = 0;; i++) {
      const thunk = v.getUint32(rawOffset(pe, ilt + i * 4), true); if (!thunk) break;
      const start = rawOffset(pe, thunk) + 2;
      let name = ''; for (let j = start; pe.exe[j]; j++) name += String.fromCharCode(pe.exe[j]!);
      if (/^ord\d+$/.test(name)) for (const rva of [ilt, iat]) v.setUint32(rawOffset(pe, rva + i * 4), 0x80000000 + Number(name.slice(3)), true);
    }
  }
}
function dll(name: 'A' | 'B', mode: DllCase): BuiltPe {
  const text = new Uint8Array(512), data = new Uint8Array(512), reloc = new Uint8Array(512);
  const v = new DataView(data.buffer);
  // One exported function, by both ordinal 1 and name probe.
  v.setUint32(16, 1, true); v.setUint32(20, mode === 'export-hole' ? 2 : 1, true); v.setUint32(24, 1, true);
  v.setUint32(28, 0x2040, true); v.setUint32(32, 0x2050, true); v.setUint32(36, 0x2060, true);
  v.setUint32(0x40, 0x1100, true); v.setUint32(0x50, 0x2070, true);
  data.set(new TextEncoder().encode('probe\0'), 0x70);
  const imports = name === 'A' ? [{ dll: 'B.DLL', names: ['ord1'] }] : mode === 'cycle' ? [{ dll: 'A.DLL', names: ['probe'] }] : [];
  const pe = buildPe32({ imageBase: BASE, entryRva: mode === 'zero-entry' && name === 'B' ? 0 : 0x1000,
    sections: [{ name: '.text', data: text, characteristics: 0x60000020 }, { name: '.data', data, characteristics: 0xc0000040 },
      { name: '.reloc', data: reloc, characteristics: 0x42000040 }], imports });
  const code = new Code();
  if (name === 'B') {
    // DllMain sees the TLS callback's write; both the TLS index and vector are guest reads.
    code.emit(0x64, 0xa1).u32(0x2c).emit(0x8b, 0x0d).u32(DATA + 0x164, true).emit(0x8b, 0x04, 0x88, 0x8b, 0x00).assertEax(23);
    code.log(2).emit(0xc7, 0x05).u32(DATA + 0x180, true).u32(42).ret(mode === 'false' ? 0 : 1, 12);
  } else {
    code.emit(0xff, 0x15).u32(pe.iat.get('B.DLL!ord1')!, true).assertEax(42).log(3).ret(1, 12);
  }
  code.pad(0x100);
  if (name === 'B' && mode !== 'zero-entry') code.emit(0xa1).u32(DATA + 0x180, true).emit(0xc3);
  else code.ret(42);
  code.pad(0x140);
  if (name === 'B') {
    code.emit(0x64, 0xa1).u32(0x2c).emit(0x8b, 0x0d).u32(DATA + 0x164, true).emit(0x8b, 0x04, 0x88, 0x8b, 0x10);
    // Initial template byte plus zero fill are read as a full dword.
    code.emit(0x83, 0xfa, 17, 0x74, 2, 0x0f, 0x0b, 0x8b, 0x50, 4, 0x85, 0xd2, 0x74, 2, 0x0f, 0x0b,
      0xa9).u32(15).emit(0x74, 2, 0x0f, 0x0b, 0xc7, 0x00).u32(23).log(1).emit(0xc2, 12, 0);
  }
  pe.exe.set(code.bytes, rawOffset(pe, 0x1000));
  const view = new DataView(pe.exe.buffer), opt = 0x98;
  view.setUint16(0x96, view.getUint16(0x96, true) | 0x2000, true);
  view.setUint32(opt + 96, 0x2000, true); view.setUint32(opt + 100, 0x80, true);
  const relocations = [...code.relocations];
  if (name === 'B') {
    view.setUint32(opt + 168, 0x2100, true); view.setUint32(opt + 172, 24, true);
    for (const [offset, value] of [[0x100, DATA + 0x160], [0x104, DATA + 0x161], [0x108, DATA + 0x164], [0x10c, DATA + 0x170],
      [0x110, 7], [0x114, 0x00500000], [0x170, mode === 'tls-invalid' ? DATA : BASE + 0x1140]]) {
      view.setUint32(rawOffset(pe, 0x2000 + offset!), value!, true);
    }
    pe.exe[rawOffset(pe, 0x2160)] = 17;
    relocations.push(0x2100, 0x2104, 0x2108, 0x210c, 0x2170);
  }
  let cursor = rawOffset(pe, 0x3000), total = 0;
  for (const page of [0x1000, 0x2000]) {
    const entries = relocations.filter((rva) => (rva & ~4095) === page).map((rva) => 0x3000 | (rva & 4095));
    if (!entries.length) continue;
    if (entries.length % 2) entries.push(0);
    const size = 8 + entries.length * 2;
    view.setUint32(cursor, page, true); view.setUint32(cursor + 4, size, true);
    entries.forEach((entry, i) => view.setUint16(cursor + 8 + i * 2, entry, true)); cursor += size; total += size;
  }
  if (mode !== 'reloc-missing') { view.setUint32(opt + 136, 0x3000, true); view.setUint32(opt + 140, total, true); }
  ordinalImports(pe);
  return pe;
}
export function buildDllFixture(mode: DllCase) {
  const imports = [{ dll: 'KERNEL32.DLL', names: mode === 'thread' ? ['ExitProcess', 'CreateThread'] : mode === 'tls-dynamic'
    ? ['ExitProcess', 'TlsAlloc', 'TlsSetValue', 'TlsGetValue'] : ['ExitProcess'] },
    { dll: 'A.DLL', names: mode === 'ordinal' ? ['ord99'] : mode === 'export-hole' ? ['ord2'] : ['probe'] }];
  if (mode === 'shared') imports.push({ dll: 'B.DLL', names: ['ord1'] });
  const main = buildPe32({ entryRva: 0x1000, sections: [
    { name: '.text', data: new Uint8Array(512), characteristics: 0x60000020 },
    { name: '.data', data: new Uint8Array(512), characteristics: 0xc0000040 }], imports });
  const code = new Code();
  code.emit(0xa1).u32(LOG).assertEax(mode === 'zero-entry' ? 13 : 123);
  code.emit(0xff, 0x15).u32(main.iat.get(`A.DLL!${imports[1]!.names[0]}`)!).assertEax(42);
  if (mode === 'thread') {
    // Negative firmware compatibility case only: real guest instructions verify the
    // pinned firmware ABI, then remove its marker. Production code must reject this
    // mismatch before allocating a thread or delivering any DLL/TLS thread callouts.
    code.emit(0xa1).u32(GUEST_THREAD_TLS_ABI).assertEax(1);
    code.emit(0xc7, 0x05).u32(GUEST_THREAD_TLS_ABI).u32(0);
    for (const value of [0, 0, 0, 0x401180, 0, 0]) code.emit(0x68).u32(value);
    code.emit(0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!CreateThread')!);
  }
  if (mode === 'tls-dynamic') {
    code.emit(0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!TlsAlloc')!).assertEax(0);
    code.emit(0x68).u32(0x99).emit(0x6a, 0, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!TlsSetValue')!).assertEax(1);
    code.emit(0x6a, 0, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!TlsGetValue')!).assertEax(0x99);
    code.emit(0x64, 0xa1).u32(0x2c).emit(0x8b, 0x00, 0x8b, 0x00).assertEax(23);
  }
  code.log(4).emit(0x6a, 0, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!ExitProcess')!).emit(0x0f, 0x0b);
  if (mode === 'thread') {
    // Valid stdcall thread routine, not the old empty address: it must never run
    // when the capability marker is absent, and leaves an independent witness if it does.
    code.pad(0x180);
    code.emit(0xc7, 0x05).u32(THREAD_STARTED).u32(1).ret(0, 4);
  }
  main.exe.set(code.bytes, rawOffset(main, 0x1000)); ordinalImports(main);
  if (mode === 'main-tls') {
    const v = new DataView(main.exe.buffer); v.setUint32(0x98 + 168, 0x2000, true); v.setUint32(0x98 + 172, 24, true);
  }
  const a = dll('A', mode), b = dll('B', mode);
  return { main, a, b, files: new Map([['a.dll', a.exe], ...(mode === 'missing' ? [] : [['b.dll', b.exe] as [string, Uint8Array]]),
    ['unused.dll', new Uint8Array([0, 1, 2])]]) };
}
