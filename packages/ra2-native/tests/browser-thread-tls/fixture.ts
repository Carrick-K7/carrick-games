// SPDX-License-Identifier: GPL-3.0-or-later
// Authored PE32 test programs, never derived from the original game binaries.
import { buildPe32, type BuiltPe } from '../browser-validation/fixture/peBuilder';
export const DATA = 0x402000, LOG = DATA + 0x400, COUNT = DATA + 0x100;
export const ABI: Record<string, number> = { ExitProcess: 4, ExitThread: 4, CreateThread: 24, ResumeThread: 4, SuspendThread: 4,
  WaitForSingleObject: 8, CloseHandle: 4, GetExitCodeThread: 8, Sleep: 4, TlsAlloc: 0, TlsFree: 4,
  TlsSetValue: 8, TlsGetValue: 4, SetLastError: 4, GetLastError: 0, GetCurrentThreadId: 0, DisableThreadLibraryCalls: 4, LoadLibraryA: 4, GetProcAddress: 8 };
export type ThreadCase = 'fast' | 'slow' | 'false' | 'missing' | 'invalid-template' | 'pause-destroy' | 'dynamic-fast' | 'dynamic-slow' | 'dynamic-false';
class Code {
  bytes: number[] = [];
  labels = new Map<string, number>(); patches: Array<[number, string]> = [];
  emit(...n: number[]) { this.bytes.push(...n); return this; }
  u32(n: number) { return this.emit(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24); }
  push(n: number) { return this.emit(0x68).u32(n); }
  store(address: number, n: number) { return this.emit(0xc7, 0x05).u32(address).u32(n); }
  load(address: number) { return this.emit(0xa1).u32(address); }
  save(address: number) { return this.emit(0xa3).u32(address); }
  call(pe: BuiltPe, name: string, ...args: number[]) { for (const arg of [...args].reverse()) this.push(arg); return this.emit(0xff, 0x15).u32(pe.iat.get(name)!); }
  eq(n: number) { return this.emit(0x3d).u32(n).emit(0x74, 2, 0x0f, 0x0b); }
  label(name: string) { this.labels.set(name, this.bytes.length); return this; }
  branch(condition: number, label: string) { this.emit(0x0f, condition); this.patches.push([this.bytes.length, label]); return this.u32(0); }
  jump(label: string) { this.emit(0xe9); this.patches.push([this.bytes.length, label]); return this.u32(0); }
  pad(n: number) { if (this.bytes.length > n) throw new Error(`Fixture code overlap ${this.bytes.length}/${n}`); while (this.bytes.length < n) this.emit(0x90); }
  finish() { for (const [at, label] of this.patches) { const target = this.labels.get(label); if (target === undefined) throw new Error(label); const n = target - at - 4; for (let i = 0; i < 4; i++) this.bytes[at + i] = n >>> (8 * i) & 255; } return this.bytes; }
}
export function rawOffset(pe: BuiltPe, rva: number): number {
  const v = new DataView(pe.exe.buffer), table = 0x178;
  for (let i = 0; i < v.getUint16(0x86, true); i++) { const at = table + i * 40, base = v.getUint32(at + 12, true), size = v.getUint32(at + 16, true);
    if (rva >= base && rva < base + size) return v.getUint32(at + 20, true) + rva - base; }
  throw new Error('Missing fixture RVA');
}
function dll(name: 'A' | 'B', mode: ThreadCase): BuiltPe {
  const base = name === 'A' ? 0x1100000 : 0x1000000, data = base + 0x2000;
  const pe = buildPe32({ imageBase: base, entryRva: 0x1000, sections: [
    { name: '.text', data: new Uint8Array(4096), characteristics: 0x60000020 },
    { name: '.data', data: new Uint8Array(4096), characteristics: 0xc0000040 }],
    imports: [{ dll: 'KERNEL32.DLL', names: ['GetCurrentThreadId', 'DisableThreadLibraryCalls'] }, ...(name === 'A' ? [{ dll: 'B.DLL', names: ['probe'] }] : [])] });
  const code = new Code(), ptr = () => code.emit(0x64, 0xa1).u32(0x2c).emit(0x8b, 0x0d).u32(data + 0x180).emit(0x8b, 0x04, 0x88);
  // DllMain: verify both TLS callbacks ran; return FALSE for THREAD_ATTACH deliberately (ignored by Windows).
  code.emit(0x8b, 0x44, 0x24, 8, 0x83, 0xf8, 1).branch(0x84, 'dll-init');
  code.emit(0x83, 0xf8, 2).branch(0x85, 'dll-log');
  code.label('dll-init'); ptr(); code.emit(0x8b, 0x00).eq(23); ptr(); code.emit(0xc7, 0x00).u32(24);
  code.label('dll-log'); log(code, pe, name === 'B' ? 13 : 23);
  code.call(pe, 'KERNEL32.DLL!DisableThreadLibraryCalls', base).eq(0);
  if (mode === 'false' && name === 'A') code.emit(0x8b, 0x44, 0x24, 8, 0x83, 0xf8, 1).branch(0x84, 'dll-false');
  code.emit(0x8b, 0x44, 0x24, 8, 0x83, 0xf8, 2).branch(0x84, 'dll-false');
  code.emit(0xb8).u32(1).emit(0xc2, 12, 0).label('dll-false').emit(0x31, 0xc0, 0xc2, 12, 0);
  code.pad(0x180); ptr(); code.emit(0xc3); // exported probe returns the actual current TLS pointer.
  code.pad(0x200);
  code.emit(0x8b, 0x44, 0x24, 8, 0x83, 0xf8, 1).branch(0x84, 'tls-init');
  code.emit(0x83, 0xf8, 2).branch(0x85, 'tls-log');
  code.label('tls-init'); ptr(); code.emit(0x25).u32(name === 'A' ? 63 : 31).eq(0);
  ptr(); code.emit(0x8b, 0x00).eq(17); ptr(); code.emit(0x8b, 0x40, 4).eq(0); ptr(); code.emit(0xc7, 0x00).u32(23);
  code.label('tls-log'); log(code, pe, name === 'B' ? 11 : 21); code.emit(0xc2, 12, 0);
  code.pad(0x380); log(code, pe, name === 'B' ? 12 : 22); code.emit(0xc2, 12, 0);
  pe.exe.set(code.finish(), rawOffset(pe, 0x1000));
  const v = new DataView(pe.exe.buffer), put = (rva: number, n: number) => v.setUint32(rawOffset(pe, rva), n, true);
  v.setUint16(0x96, 0x2102, true); v.setUint32(0x98 + 96, 0x2000, true); v.setUint32(0x98 + 100, 0x100, true);
  for (const [at, n] of [[0x2010, 1], [0x2014, 1], [0x2018, 1], [0x201c, 0x2040], [0x2020, 0x2050], [0x2024, 0x2060], [0x2040, 0x1180], [0x2050, 0x2070]]) put(at!, n!);
  pe.exe.set(new TextEncoder().encode('probe\0'), rawOffset(pe, 0x2070));
  v.setUint32(0x98 + 168, 0x2100, true); v.setUint32(0x98 + 172, 24, true);
  for (const [at, n] of [[0x2100, mode === 'invalid-template' ? base + 0x9000 : data + 0x160], [0x2104, mode === 'invalid-template' ? base + 0x9001 : data + 0x161],
    [0x2108, data + 0x180], [0x210c, data + 0x170], [0x2110, 15], [0x2114, name === 'A' ? 0x700000 : 0x600000],
    [0x2170, base + 0x1200], [0x2174, base + 0x1380]]) put(at!, n!);
  pe.exe[rawOffset(pe, 0x2160)] = 17;
  return pe;
}
// Log {tag, reason, actual GetCurrentThreadId, actual FS:[2c]} while preserving registers.
function log(code: Code, pe: BuiltPe, tag: number) {
  code.emit(0x60).call(pe, 'KERNEL32.DLL!GetCurrentThreadId').emit(0x89, 0xc2).load(COUNT).emit(0xc1, 0xe0, 4, 0x05).u32(LOG);
  code.emit(0xc7, 0x00).u32(tag).emit(0x8b, 0x4c, 0x24, 40, 0x89, 0x48, 4, 0x89, 0x50, 8, 0x64, 0x8b, 0x0d).u32(0x2c);
  code.emit(0x89, 0x48, 12, 0xff, 0x05).u32(COUNT).emit(0x61);
}
// A genuine no-TLS DLL disables callouts in PROCESS_ATTACH; any later DllMain call faults.
function disabledDll(): BuiltPe {
  const base = 0x1200000;
  const pe = buildPe32({ imageBase: base, entryRva: 0x1000, sections: [
    { name: '.text', data: new Uint8Array(4096), characteristics: 0x60000020 },
    { name: '.data', data: new Uint8Array(4096), characteristics: 0xc0000040 }],
    imports: [{ dll: 'KERNEL32.DLL', names: ['DisableThreadLibraryCalls'] }] });
  const code = new Code();
  code.emit(0x8b, 0x44, 0x24, 8).eq(1).call(pe, 'KERNEL32.DLL!DisableThreadLibraryCalls', base).eq(1);
  code.emit(0xb8).u32(1).emit(0xc2, 12, 0); code.pad(0x180); code.emit(0xb8).u32(42).emit(0xc3);
  pe.exe.set(code.finish(), rawOffset(pe, 0x1000));
  const v = new DataView(pe.exe.buffer); v.setUint16(0x96, 0x2102, true);
  v.setUint32(0x98 + 96, 0x2000, true); v.setUint32(0x98 + 100, 0x100, true);
  for (const [at, n] of [[0x2010, 1], [0x2014, 1], [0x2018, 1], [0x201c, 0x2040], [0x2020, 0x2050], [0x2024, 0x2060], [0x2040, 0x1180], [0x2050, 0x2070]])
    v.setUint32(rawOffset(pe, at!), n!, true);
  pe.exe.set(new TextEncoder().encode('probe\0'), rawOffset(pe, 0x2070));
  return pe;
}
// These authored DLLs have no TLS/native dependencies; their original DllMain logs every reason.
export function buildDynamicThreadDll(name: 'D' | 'E', fail = false): BuiltPe {
  const base = name === 'D' ? 0x1300000 : 0x1400000;
  const pe = buildPe32({ imageBase: base, entryRva: 0x1000, sections: [
    { name: '.text', data: new Uint8Array(4096), characteristics: 0x60000020 },
    { name: '.data', data: new Uint8Array(4096), characteristics: 0xc0000040 }],
    imports: [{ dll: 'KERNEL32.DLL', names: ['GetCurrentThreadId'] }] });
  const code = new Code(); log(code, pe, name === 'D' ? 31 : 41);
  code.emit(0x8b, 0x44, 0x24, 12).eq(0); // lpReserved must be NULL for dynamic/process and thread notifications.
  code.emit(0x8b, 0x44, 0x24, 8, 0x83, 0xf8, 1).branch(0x85, 'not-process-attach');
  code.store(base + 0x2180, 0x1234).emit(0xb8).u32(fail ? 0 : 1).emit(0xc2, 12, 0);
  code.label('not-process-attach').emit(0xb8).u32(1).emit(0xc2, 12, 0);
  code.pad(0x180); code.load(base + 0x2180).emit(0xc3);
  pe.exe.set(code.finish(), rawOffset(pe, 0x1000));
  const v = new DataView(pe.exe.buffer); v.setUint16(0x96, 0x2102, true);
  v.setUint32(0x98 + 96, 0x2000, true); v.setUint32(0x98 + 100, 0x100, true);
  for (const [at, n] of [[0x2010, 1], [0x2014, 1], [0x2018, 1], [0x201c, 0x2040], [0x2020, 0x2050], [0x2024, 0x2060], [0x2040, 0x1180], [0x2050, 0x2070]])
    v.setUint32(rawOffset(pe, at!), n!, true);
  pe.exe.set(new TextEncoder().encode('probe\0'), rawOffset(pe, 0x2070));
  return pe;
}
export function buildThreadFixture(mode: ThreadCase) {
  const dynamic = mode.startsWith('dynamic-'), processCalls = dynamic ? 8 : 6;
  const main = buildPe32({ entryRva: 0x1000, sections: [
    { name: '.text', data: new Uint8Array(4096), characteristics: 0x60000020 },
    { name: '.data', data: new Uint8Array(4096), characteristics: 0xc0000040 }], imports: [
    { dll: 'KERNEL32.DLL', names: Object.keys(ABI) }, { dll: 'A.DLL', names: ['probe'] }, { dll: 'B.DLL', names: ['probe'] },
    { dll: 'C.DLL', names: ['probe'] }] });
  const c = new Code(), api = (name: string, ...args: number[]) => c.call(main, `KERNEL32.DLL!${name}`, ...args);
  c.load(COUNT).eq(6);
  if (dynamic) {
    main.exe.set(new TextEncoder().encode('d.dll\0'), rawOffset(main, 0x2200));
    main.exe.set(new TextEncoder().encode('e.dll\0'), rawOffset(main, 0x2220));
    main.exe.set(new TextEncoder().encode('probe\0'), rawOffset(main, 0x2240));
    for (const [pointer, base] of [[DATA + 0x200, 0x1300000], [DATA + 0x220, 0x1400000]]) {
      api('LoadLibraryA', pointer!).eq(base!).save(DATA + 0x50);
      api('LoadLibraryA', pointer!).eq(base!); // Repeated load must not repeat DllMain.
      api('GetProcAddress', base!, DATA + 0x240).emit(0xff, 0xd0).eq(0x1234);
    }
    c.load(COUNT).eq(processCalls);
  }
  c.call(main, 'A.DLL!probe').emit(0xc7, 0x00).u32(99); c.call(main, 'B.DLL!probe').emit(0xc7, 0x00).u32(88);
  for (let i = 0; i <= 64; i++) api('TlsAlloc').eq(i);
  api('TlsSetValue', 0, 500); api('TlsSetValue', 64, 600);
  api('CreateThread', 0, 65536, 0x401800, 101, 4, DATA + 0x20).save(DATA);
  api('CreateThread', 0, 65536, 0x401800, 102, 4, DATA + 0x24).save(DATA + 4);
  c.store(DATA + 0x40, 1);
  if (mode === 'pause-destroy') {
    c.label('held').load(DATA + 0x44).eq(0); api('Sleep', 5); c.jump('held');
  }
  for (let i = 0; i < 4; i++) api('Sleep', 0);
  c.load(COUNT).eq(processCalls);
  c.load(DATA).emit(0x50, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!SuspendThread')!).eq(1);
  c.load(DATA).emit(0x50, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!ResumeThread')!).eq(2);
  c.load(COUNT).eq(processCalls);
  for (const offset of [0, 4]) c.load(DATA + offset).emit(0x50, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!ResumeThread')!).eq(1);
  for (const offset of [0, 4]) {
    c.push(0xffffffff).load(DATA + offset).emit(0x50, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!WaitForSingleObject')!).eq(0);
    c.push(DATA + 0x30).load(DATA + offset).emit(0x50, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!GetExitCodeThread')!).eq(1);
    c.load(DATA + 0x30).eq(101 + offset / 4);
    c.load(DATA + offset).emit(0x50, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!CloseHandle')!).eq(1);
  }
  c.load(COUNT).eq(processCalls * 5); // join must observe all original detach callbacks already returned.
  api('CreateThread', 0, 65536, 0x401800, 103, 0, DATA + 0x28).save(DATA + 8);
  c.push(0xffffffff).load(DATA + 8).emit(0x50, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!WaitForSingleObject')!).eq(0);
  c.load(COUNT).eq(processCalls * 7);
  c.call(main, 'A.DLL!probe').emit(0x8b, 0x00).eq(99); c.call(main, 'B.DLL!probe').emit(0x8b, 0x00).eq(88);
  api('TlsGetValue', 0).eq(500); api('TlsGetValue', 64).eq(600); api('ExitProcess', 0).emit(0x0f, 0x0b);
  c.pad(0x800);
  c.emit(0x8b, 0x5c, 0x24, 4); // EBX=original argument.
  c.emit(0x64, 0x89, 0x1d).u32(0); // Per-thread SEH sentinel, restored before return.
  c.emit(0x64, 0xa1).u32(4).emit(0x39, 0xc4, 0x72, 2, 0x0f, 0x0b); // ESP < StackBase.
  c.emit(0x64, 0xa1).u32(8).emit(0x39, 0xc4, 0x77, 2, 0x0f, 0x0b); // ESP > StackLimit.
  c.call(main, 'A.DLL!probe').emit(0x89, 0xc6, 0x8b, 0x00).eq(24);
  c.call(main, 'B.DLL!probe').emit(0x89, 0xc7, 0x8b, 0x00).eq(24);
  api('TlsGetValue', 0).eq(0); api('TlsGetValue', 64).eq(0);
  c.emit(0x89, 0x1e, 0x89, 0x1f, 0x53, 0x6a, 0, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!TlsSetValue')!);
  c.emit(0x53).push(64).emit(0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!TlsSetValue')!);
  c.emit(0xbd).u32(24).label('worker-loop');
  c.emit(0x53, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!SetLastError')!); api('Sleep', 0); api('GetLastError');
  c.emit(0x39, 0xd8, 0x74, 2, 0x0f, 0x0b); api('Sleep', 1);
  c.emit(0x64, 0xa1).u32(0).emit(0x39, 0xd8, 0x74, 2, 0x0f, 0x0b);
  api('GetCurrentThreadId'); c.emit(0x8b, 0x0d).u32(0x60068).emit(0x41, 0x39, 0xc8, 0x74, 2, 0x0f, 0x0b);
  c.call(main, 'A.DLL!probe').emit(0x39, 0xf0, 0x74, 2, 0x0f, 0x0b, 0x8b, 0x00, 0x39, 0xd8, 0x74, 2, 0x0f, 0x0b);
  c.call(main, 'B.DLL!probe').emit(0x39, 0xf8, 0x74, 2, 0x0f, 0x0b, 0x8b, 0x00, 0x39, 0xd8, 0x74, 2, 0x0f, 0x0b);
  for (const slot of [0, 64]) { api('TlsGetValue', slot); c.emit(0x39, 0xd8, 0x74, 2, 0x0f, 0x0b); }
  c.emit(0x4d).branch(0x85, 'worker-loop');
  // No host calls: require 40ms of actual PIT time while repeatedly checking current FS TLS.
  c.load(0x6005c).emit(0x83, 0xc0, 40, 0x89, 0xc5).label('preempt');
  c.call(main, 'A.DLL!probe').emit(0x39, 0xf0, 0x74, 2, 0x0f, 0x0b);
  c.load(0x6005c).emit(0x39, 0xe8).branch(0x82, 'preempt');
  c.emit(0x64, 0xc7, 0x05).u32(0).u32(0xffffffff);
  c.emit(0x83, 0xfb, 102).branch(0x84, 'explicit-exit');
  c.emit(0x89, 0xd8, 0xc2, 4, 0).label('explicit-exit').emit(0x53, 0xff, 0x15).u32(main.iat.get('KERNEL32.DLL!ExitThread')!).emit(0x0f, 0x0b);
  main.exe.set(c.finish(), rawOffset(main, 0x1000));
  const a = dll('A', mode), b = dll('B', mode);
  return { main, a, b, files: new Map([['a.dll', a.exe], ['c.dll', disabledDll().exe], ['d.dll', buildDynamicThreadDll('D', mode === 'dynamic-false').exe], ['e.dll', buildDynamicThreadDll('E').exe], ...(mode === 'missing' ? [] : [['b.dll', b.exe] as [string, Uint8Array]])]) };
}
