// SPDX-License-Identifier: GPL-3.0-or-later
// Authored synthetic PE only. The CPU checks every returned DWORD, count and missing-file result.
import { buildPe32 } from '../browser-validation/fixture/peBuilder';
export const ABI: Record<string, number> = Object.fromEntries(Object.entries({
  CreateFileA: 28, ReadFile: 20, WriteFile: 20, CloseHandle: 4, SetFilePointer: 16,
  GetLastError: 0, Sleep: 4, ExitProcess: 4,
}).map(([name, size]) => [`KERNEL32.DLL!${name}`, size]));
const TEXT_SIZE = 0x3000, DATA_BASE = 0x404000;
const u32 = (value: number) => [value & 255, value >>> 8 & 255, value >>> 16 & 255, value >>> 24 & 255];
export function buildResourceProgram() {
  const data = new Uint8Array(4096);
  const addresses: Record<string, number> = {};
  let next = 0;
  for (const path of ['ra2.mix', 'slot.sav', 'ra2.ini', 'xwis.mmx', 'movies01.mix']) {
    addresses[path] = DATA_BASE + next;
    const encoded = new TextEncoder().encode(path + '\0'); data.set(encoded, next); next += encoded.length;
  }
  const buffer = DATA_BASE + 256, count = DATA_BASE + 264, output = DATA_BASE + 268;
  const imports = [{ dll: 'KERNEL32.DLL', names: Object.keys(ABI).map(key => key.split('!')[1]!) }];
  const sections = (text: Uint8Array) => [{ name: '.text', data: text, characteristics: 0x60000020 },
    { name: '.data', data, characteristics: 0xc0000040 }];
  const layout = buildPe32({ entryRva: 0x1000, sections: sections(new Uint8Array(TEXT_SIZE)), imports });
  const code: number[] = [], branches: number[] = [];
  let assertion = 0;
  const emit = (...values: number[]) => { code.push(...values); };
  const push = (value: number) => emit(0x68, ...u32(value));
  const call = (name: string, args: number[]) => {
    for (let i = args.length - 1; i >= 0; i--) push(args[i]!);
    emit(0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!' + name)!));
  };
  const failIf = (opcode: number) => {
    emit(0xbb, ...u32(++assertion)); // preserve the failing assertion id in EBX without changing flags
    emit(0x0f, opcode); branches.push(code.length); emit(0, 0, 0, 0);
  };
  const eaxEquals = (value: number) => { emit(0x3d, ...u32(value)); failIf(0x85); };
  const memoryEquals = (at: number, value: number) => { emit(0x81, 0x3d, ...u32(at), ...u32(value)); failIf(0x85); };
  const open = (path: string, writable = false) => {
    call('CreateFileA', [addresses[path]!, writable ? 0x40000000 : 0x80000000, 3, 0, 3, 0, 0]);
    emit(0x3d, ...u32(0xffffffff)); failIf(0x84); emit(0x89, 0xc6); // ESI = real guest handle
  };
  const close = () => { emit(0x56, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!CloseHandle')!)); eaxEquals(1); };
  const read = (path: string, value: number, offset = 0) => {
    open(path);
    if (offset) { push(0); push(0); push(offset); emit(0x56, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!SetFilePointer')!)); eaxEquals(offset); }
    push(0); push(count); push(4); push(buffer); emit(0x56, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!ReadFile')!));
    eaxEquals(1); memoryEquals(count, 4); memoryEquals(buffer, value); close();
  };
  const write = (path: string, value: number) => {
    open(path, true); emit(0xc7, 0x05, ...u32(output), ...u32(value));
    push(0); push(count); push(4); push(output); emit(0x56, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!WriteFile')!));
    eaxEquals(1); memoryEquals(count, 4); close(); read(path, value);
  };
  for (let i = 0; i < 12; i++) read('ra2.mix', 0x04030201);
  open('ra2.mix'); emit(0x89, 0xf7); // EDI retains an A handle while the canonical source changes
  call('Sleep', [1]); // nonzero Sleep must cross the host boundary; Sleep(0) has a guest-only fast stub
  for (let i = 0; i < 2; i++) read('ra2.mix', 0x04030209);
  push(0); push(count); push(4); push(buffer); emit(0x57, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!ReadFile')!));
  eaxEquals(1); memoryEquals(count, 4); memoryEquals(buffer, 0x04030201);
  emit(0x57, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!CloseHandle')!)); eaxEquals(1);
  call('Sleep', [1]); // a new overlay shadows B
  for (let i = 0; i < 2; i++) read('ra2.mix', 0x0607080b);
  call('Sleep', [1]); // truly missing on the new provider
  call('CreateFileA', [addresses['ra2.mix']!, 0x80000000, 3, 0, 3, 0, 0]); eaxEquals(0xffffffff);
  call('GetLastError', []); eaxEquals(2);
  call('Sleep', [1]); // same mutable provider gains the missing name
  read('ra2.mix', 0x04030213);
  call('Sleep', [1]); // same provider's bytes change again
  read('ra2.mix', 0x04030214);
  call('Sleep', [1]); // NativeFileProvider with writable originals and a range-backed original
  write('slot.sav', 0x04030215); write('ra2.ini', 0x04030216); write('xwis.mmx', 0x04030217);
  for (let i = 0; i < 3; i++) read('movies01.mix', 0x03030303, 2 * 1024 ** 2 + 17);
  read('movies01.mix', 0x03030303, 4 * 1024 ** 2 + 17);
  open('movies01.mix'); emit(0x89, 0xf7); // retain the sparse A snapshot across a replacement
  call('Sleep', [1]);
  read('movies01.mix', 0x07070707, 2 * 1024 ** 2 + 17);
  const readOldSparse = (offset: number, value: number | null) => {
    push(0); push(0); push(offset); emit(0x57, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!SetFilePointer')!)); eaxEquals(offset);
    emit(0xc7, 0x05, ...u32(buffer), ...u32(0xdeadbeef));
    push(0); push(count); push(4); push(buffer); emit(0x57, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!ReadFile')!));
    eaxEquals(value === null ? 0 : 1); memoryEquals(count, value === null ? 0 : 4); memoryEquals(buffer, value ?? 0xdeadbeef);
    if (value === null) { call('GetLastError', []); eaxEquals(30); }
  };
  readOldSparse(0, 0x03030303);
  readOldSparse(2 * 1024 ** 2 + 17, 0x03030303);
  readOldSparse(1024 ** 2 + 17, null); // unrequested old-source page must fail, never become zeros or B bytes
  emit(0x57, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!CloseHandle')!)); eaxEquals(1);
  call('ExitProcess', [0]); emit(0xf4);
  const fail = code.length;
  emit(0x53, 0xff, 0x15, ...u32(layout.iat.get('KERNEL32.DLL!ExitProcess')!), 0xf4);
  for (const at of branches) code.splice(at, 4, ...u32(fail - (at + 4)));
  if (code.length > TEXT_SIZE) throw new Error('Synthetic resource program exceeds fixed text region');
  const text = new Uint8Array(TEXT_SIZE); text.set(code);
  const built = buildPe32({ entryRva: 0x1000, sections: sections(text), imports });
  return { built, assertions: assertion };
}
