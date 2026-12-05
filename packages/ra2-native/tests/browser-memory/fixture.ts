// SPDX-License-Identifier: GPL-3.0-or-later
// Authored synthetic PE. These guest instructions, not host patches, test memory APIs.
import { buildPe32 } from '../browser-validation/fixture/peBuilder';
export const ABI: Record<string, number> = {
  'KERNEL32.DLL!VirtualQuery': 12, 'KERNEL32.DLL!VirtualAlloc': 16, 'KERNEL32.DLL!VirtualFree': 12,
  'KERNEL32.DLL!VirtualProtect': 16, 'KERNEL32.DLL!GetLastError': 0, 'KERNEL32.DLL!ExitProcess': 4,
  'KERNEL32.DLL!HeapAlloc': 12, 'KERNEL32.DLL!HeapFree': 12,
};
export const DATA = 0x403000, OLD = DATA + 64, LOG = DATA + 68;
export function buildMemoryFixture() {
  const build = (code: Uint8Array) => buildPe32({ entryRva: 0x1000, sections: [
    { name: '.text', data: code, characteristics: 0x60000020 },
    { name: '.data', data: new Uint8Array(0x1000), characteristics: 0xc0000040 },
  ], imports: [{ dll: 'KERNEL32.DLL', names: Object.keys(ABI).map((key) => key.split('!')[1]!) }] });
  const skeleton = build(new Uint8Array(0x2000)), out: number[] = [];
  const emit = (...bytes: number[]) => out.push(...bytes);
  const u32 = (n: number) => emit(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
  const push = (n: number) => { emit(0x68); u32(n); };
  const call = (name: string, args: number[]) => {
    for (const n of [...args].reverse()) push(n);
    emit(0xff, 0x15); u32(skeleton.iat.get(`KERNEL32.DLL!${name}`)!);
  };
  let assertions = 0;
  const expectEax = (expected: number) => {
    emit(0x3d); u32(expected); emit(0x74, 11); // success skips push+IAT ExitProcess(failure ordinal)
    call('ExitProcess', [++assertions]);
  };
  const expectMem = (address: number, value: number) => { emit(0xa1); u32(address); expectEax(value); };
  const store = (address: number, value: number) => { emit(0xc7, 0x05); u32(address); u32(value); };
  const query = (address: number, fields: Record<number, number>) => {
    call('VirtualQuery', [address, DATA, 28]); expectEax(28);
    for (const [field, value] of Object.entries(fields)) expectMem(DATA + Number(field) * 4, value);
  };
  query(0x401123, { 0: 0x401000, 1: 0x400000, 2: 0x40, 3: 0x2000, 4: 0x1000, 5: 0x20, 6: 0x1000000 });
  query(0x70000, { 4: 0x1000, 5: 4, 6: 0x20000 });
  query(0x700000, { 1: 0, 3: 0x700000, 4: 0x10000 });
  // Explicit unaligned reserve includes the prefix down to allocation granularity.
  call('VirtualAlloc', [0x900012, 0x5000, 0x2000, 4]); expectEax(0x900000);
  query(0x900000, { 1: 0x900000, 3: 0x6000, 4: 0x2000, 5: 0 });
  call('VirtualAlloc', [0x901fff, 2, 0x1000, 4]); expectEax(0x901000);
  expectMem(0x901000, 0); store(0x901000, 0x11223344);
  call('VirtualAlloc', [0x901000, 0x1000, 0x1000, 4]); expectEax(0x901000); expectMem(0x901000, 0x11223344);
  call('VirtualProtect', [0x901000, 0x1000, 0x40, OLD]); expectEax(1); expectMem(OLD, 4);
  // The guest authors and executes its own tiny function: mov eax,12345678h; ret.
  store(0x901000, 0x345678b8); store(0x901004, 0x0000c312);
  call('VirtualProtect', [0x901000, 0x1000, 0x20, OLD]); expectEax(1); expectMem(OLD, 0x40);
  emit(0xb8); u32(0x901000); emit(0xff, 0xd0); expectEax(0x12345678);
  query(0x901000, { 3: 0x1000, 4: 0x1000, 5: 0x20 });
  // A failed protection change cannot alter either memory or lpflOldProtect.
  store(OLD, 0xfeedface);
  call('VirtualProtect', [0x900000, 0x3000, 4, OLD]); expectEax(0); expectMem(OLD, 0xfeedface);
  call('GetLastError', []); expectEax(487);
  call('VirtualFree', [0x901fff, 2, 0x4000]); expectEax(1);
  query(0x900000, { 3: 0x6000, 4: 0x2000, 5: 0 });
  call('VirtualAlloc', [0x901000, 0x1000, 0x1000, 4]); expectEax(0x901000); expectMem(0x901000, 0);
  call('VirtualFree', [0x900000, 1, 0x8000]); expectEax(0);
  call('VirtualFree', [0x900000, 0, 0x8000]); expectEax(1);
  query(0x900123, { 0: 0x900000, 1: 0, 3: 0x500000, 4: 0x10000, 5: 0, 6: 0 });
  // NULL allocation is bounded, aligned, zero-filled; unsupported guard is not success.
  call('VirtualAlloc', [0, 0x1234, 0x3000, 4]); expectEax(0xdf0000);
  expectMem(0xdf0000, 0); query(0xdf0000, { 1: 0xdf0000, 3: 0x2000, 4: 0x1000, 5: 4 });
  call('VirtualProtect', [0xdf0000, 0x1000, 0x104, OLD]); expectEax(0);
  call('GetLastError', []); expectEax(50);
  call('VirtualAlloc', [0x400000, 0x1000, 0x3000, 4]); expectEax(0);
  call('VirtualQuery', [0x2000000, DATA, 28]); expectEax(0);
  call('VirtualQuery', [0xdf0000, DATA, 27]); expectEax(0);
  call('VirtualFree', [0xdf0000, 0, 0x8000]); expectEax(1);
  call('HeapAlloc', [0x10001, 8, 16]); expectEax(0x700000);
  store(0x700000, 0x55667788);
  call('VirtualAlloc', [0x700000, 0x1000, 0x3000, 4]); expectEax(0); expectMem(0x700000, 0x55667788);
  call('HeapFree', [0x10001, 0, 0x700000]); expectEax(1);
  query(0x700000, { 4: 0x1000, 5: 4, 6: 0x20000 });
  store(LOG, assertions); call('ExitProcess', [0]); emit(0xf4);
  if (out.length > 0x2000) throw new Error('Synthetic memory fixture code exceeds text section');
  const code = new Uint8Array(0x2000); code.set(out);
  return { built: build(code), assertions };
}
