import { describe, expect, it } from 'vitest';
import { GuestVirtualMemory, describeGuestImage, MEM_COMMIT, MEM_FREE, MEM_IMAGE, MEM_PRIVATE, MEM_RESERVE } from '../src/guestVirtualMemory';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import type { Win32Call, Win32ShimOptions } from '../src/upstream/vm86/win32';
import { buildPe32 } from './browser-validation/fixture/peBuilder';
import { buildDllFixture } from './browser-dll/fixture';

const PE = buildPe32({ entryRva: 0x1000, sections: [
  { name: '.text', data: new Uint8Array(0x1800), characteristics: 0x60000020 },
  { name: '.data', data: new Uint8Array(0x1000), characteristics: 0xc0000040 },
], imports: [] });
const image = describeGuestImage(PE.exe, PE.imageBase, 0x5000);
function fixture(options: Win32ShimOptions = {}) {
  const bytes = new Uint8Array(32 * 1024 * 1024), view = new DataView(bytes.buffer);
  const shim = new Win32Shim({ read_memory: (p, n) => bytes.subarray(p, p + n), write_memory: (b, p) => bytes.set(b, p) }, {
    guestMemoryBytes: bytes.length, heapBase: 0x700000, heapTop: 0xe00000, virtualTop: 0xe00000,
    mainImageMemory: image, ...options,
  });
  const api = (name: string, args: number[]) => shim.dispatch({ imported: { id: 1, dll: 'KERNEL32.DLL', name,
    key: `KERNEL32.DLL!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x6ff000, args } as Win32Call)?.eax;
  const query = (address: number) => {
    expect(api('VirtualQuery', [address, 0x6ff000, 28])).toBe(28);
    return Array.from({ length: 7 }, (_, i) => view.getUint32(0x6ff000 + i * 4, true));
  };
  return { bytes, view, shim, api, query };
}

describe('finite VirtualQuery/Alloc/Free/Protect through the actual Win32 shim', () => {
  it('writes exactly the x86 28-byte structure and derives PE section protection', () => {
    const f = fixture();
    f.bytes.fill(0xcc, 0x6feffc, 0x6ff024);
    expect(f.query(0x401123)).toEqual([0x401000, 0x400000, 0x40, 0x2000, MEM_COMMIT, 0x20, MEM_IMAGE]);
    expect(f.query(0x402fff)).toEqual([0x402000, 0x400000, 0x40, 0x1000, MEM_COMMIT, 0x20, MEM_IMAGE]);
    expect(f.query(0x400000)[5]).toBe(2);
    expect(f.query(0x403000)[5]).toBe(4);
    expect(f.bytes.slice(0x6feffc, 0x6ff000)).toEqual(new Uint8Array(4).fill(0xcc));
    expect(f.bytes.slice(0x6ff01c, 0x6ff024)).toEqual(new Uint8Array(8).fill(0xcc));
    f.shim.dispose();
  });
  it('does not label firmware, TEB, stubs, callback scratch, stack or out-of-arena RAM as free', () => {
    const f = fixture();
    for (const p of [0, 0x60000, 0x70000, 0x78000, 0x80000, 0xc0000, 0xf0000, 0x100000, 0x220000, 0x260000, 0x270000, 0x600000, 0x1000000]) {
      expect(f.query(p)[4]).not.toBe(MEM_FREE);
      expect(f.api('VirtualAlloc', [p || 0x1000, 0x1000, 0x3000, 4])).toBe(0);
    }
    expect(f.query(0x700010)).toEqual([0x700000, 0, 0, 0x700000, MEM_FREE, 0, 0]);
    expect(f.api('VirtualAlloc', [0x400000, 0x5000, 0x3000, 4])).toBe(0);
    f.shim.dispose();
  });
  it('reserves at 64KiB, commits at 4KiB and reports true forward regions', () => {
    const f = fixture(), base = 0x900000;
    expect(f.api('VirtualAlloc', [base + 0x1234, 0x2000, 0x2000, 4])).toBe(base);
    expect(f.query(base)).toEqual([base, base, 4, 0x4000, MEM_RESERVE, 0, MEM_PRIVATE]);
    expect(f.api('VirtualAlloc', [base + 0x1fff, 2, 0x1000, 4])).toBe(base + 0x1000);
    expect(f.query(base)).toEqual([base, base, 4, 0x1000, MEM_RESERVE, 0, MEM_PRIVATE]);
    expect(f.query(base + 0x1000)).toEqual([base + 0x1000, base, 4, 0x2000, MEM_COMMIT, 4, MEM_PRIVATE]);
    expect(f.query(base + 0x3000)[4]).toBe(MEM_RESERVE);
    expect(f.api('VirtualAlloc', [base + 0x5000, 0x1000, 0x1000, 4])).toBe(0);
    f.shim.dispose();
  });
  it('NULL reserve/commit is page-sized, granularity-aligned and preserves committed bytes', () => {
    const f = fixture();
    const p = f.api('VirtualAlloc', [0, 0x1234, 0x3000, 4])!;
    expect(p % 0x10000).toBe(0); expect(f.query(p)[3]).toBe(0x2000);
    f.view.setUint32(p, 0xabcdef01, true);
    expect(f.api('VirtualAlloc', [p + 1, 0x1000, 0x1000, 0x20])).toBe(p);
    expect(f.view.getUint32(p, true)).toBe(0xabcdef01); expect(f.query(p)[5]).toBe(4);
    f.shim.dispose();
  });
  it('commits NULL without explicit RESERVE and supports bounded TOP_DOWN', () => {
    const f = fixture();
    const p = f.api('VirtualAlloc', [0, 1, 0x101000, 4])!;
    expect(p).toBe(0xdf0000); expect(f.query(p)[4]).toBe(MEM_COMMIT);
    f.shim.dispose();
  });
  it('decommit retains ownership, rounds straddling pages, and recommit zeroes them only', () => {
    const f = fixture(), p = f.api('VirtualAlloc', [0x900000, 0x4000, 0x3000, 4])!;
    f.bytes.fill(0xa5, p, p + 0x4000);
    expect(f.api('VirtualFree', [p + 0xfff, 2, 0x4000])).toBe(1);
    expect(f.query(p)[4]).toBe(MEM_RESERVE); expect(f.query(p)[3]).toBe(0x2000);
    expect(f.api('VirtualAlloc', [p, 0x1000, 0x3000, 4])).toBe(0);
    // A raw CPU write to logically decommitted RAM is not intercepted by flat v86.
    f.bytes[p] = 0xaa;
    expect(f.api('VirtualAlloc', [p, 0x2000, 0x1000, 4])).toBe(p);
    expect(f.bytes.slice(p, p + 0x2000).every((v) => v === 0)).toBe(true);
    expect(f.bytes[p + 0x2000]).toBe(0xa5);
    expect(f.api('VirtualFree', [p, 0, 0x4000])).toBe(1);
    expect(f.query(p)[3]).toBe(0x4000); expect(f.query(p)[4]).toBe(MEM_RESERVE);
    f.shim.dispose();
  });
  it('release requires exact base/zero size, then coalesces free regions and permits safe reuse', () => {
    const f = fixture(), p = 0x900000;
    expect(f.api('VirtualAlloc', [p, 0x2000, 0x3000, 4])).toBe(p);
    for (const args of [[p + 1, 0, 0x8000], [p, 1, 0x8000], [p, 0, 0xc000], [p + 1, 0, 0x4000]]) {
      expect(f.api('VirtualFree', args)).toBe(0); expect(f.query(p)[4]).toBe(MEM_COMMIT);
    }
    expect(f.api('VirtualFree', [p, 0, 0x8000])).toBe(1);
    expect(f.query(p)).toEqual([p, 0, 0, 0x500000, MEM_FREE, 0, 0]);
    f.bytes[p] = 99;
    expect(f.api('VirtualAlloc', [p, 0x2000, 0x3000, 4])).toBe(p); expect(f.bytes[p]).toBe(0);
    f.shim.dispose();
  });
  it('changes image logical protection, returns first-page old value, restores and coalesces', () => {
    const f = fixture();
    expect(f.api('VirtualProtect', [0x401fff, 2, 0x40, 0x6fe000])).toBe(1);
    expect(f.view.getUint32(0x6fe000, true)).toBe(0x20); expect(f.query(0x401000)[3]).toBe(0x2000);
    expect(f.query(0x401000)[5]).toBe(0x40);
    expect(f.api('VirtualProtect', [0x401000, 0x2000, 0x20, 0x6fe000])).toBe(1);
    expect(f.view.getUint32(0x6fe000, true)).toBe(0x40);
    expect(f.query(0x401000)[5]).toBe(0x20); f.shim.dispose();
  });
  it('does not merge adjacent allocations and rejects cross-reservation or uncommitted Protect atomically', () => {
    const f = fixture(), p = 0x900000;
    f.api('VirtualAlloc', [p, 0x10000, 0x3000, 4]);
    f.api('VirtualAlloc', [p + 0x10000, 0x10000, 0x3000, 4]);
    expect(f.query(p)[3]).toBe(0x10000);
    f.view.setUint32(0x6fe000, 0xfeedface, true);
    expect(f.api('VirtualProtect', [p + 0xffff, 2, 0x20, 0x6fe000])).toBe(0);
    expect(f.query(p)[5]).toBe(4); expect(f.view.getUint32(0x6fe000, true)).toBe(0xfeedface);
    f.api('VirtualFree', [p + 0x1000, 0x1000, 0x4000]);
    expect(f.api('VirtualProtect', [p, 0x3000, 0x20, 0x6fe000])).toBe(0);
    expect(f.query(p)[5]).toBe(4); expect(f.query(p + 0x1000)[4]).toBe(MEM_RESERVE); f.shim.dispose();
  });
  it('rejects unsupported flags/protections and invalid ranges with no memory/metadata writes', () => {
    const f = fixture(), before = f.shim.inspectHeapState();
    f.bytes.fill(0xcc, 0x6fe000, 0x6fe100);
    for (const [flags, prot] of [[0, 4], [0x80000, 4], [0x3000, 1], [0x3000, 0x104], [0x3000, 8], [0x20003000, 4]])
      expect(f.api('VirtualAlloc', [0, 4096, flags!, prot!])).toBe(0);
    for (const args of [[0, 0, 0x3000, 4], [0xfffff000, 0x2000, 0x3000, 4], [0, -1, 0x3000, 4]])
      expect(f.api('VirtualAlloc', args)).toBe(0);
    for (const args of [[0, 4, 4, 0x6fe000], [0x401000, 0, 4, 0x6fe000], [0x401000, 4, 1, 0x6fe000], [0x401000, 4, 4, 0]])
      expect(f.api('VirtualProtect', args)).toBe(0);
    expect(f.api('VirtualQuery', [0x400000, 0x6fe000, 27])).toBe(0);
    expect(f.api('VirtualQuery', [f.bytes.length, 0x6fe000, 28])).toBe(0);
    expect(f.api('VirtualQuery', [0x400000, 0x400000, 28])).toBe(0); // readonly image output
    expect(f.api('VirtualQuery', [0x400000, 0xfffffff0, 28])).toBe(0);
    expect(f.shim.inspectHeapState()).toEqual(before);
    expect(f.bytes.slice(0x6fe000, 0x6fe100).every((v) => v === 0xcc)).toBe(true);
    expect(f.query(0x401000)[5]).toBe(0x20); f.shim.dispose();
  });
  it('registers actual mapped DLL spans and relocated dependencies in the real shim', () => {
    const dlls = buildDllFixture('graph');
    const f = fixture({ files: dlls.files });
    f.shim.linkStaticGuestDllsBeforeEntry(['a.dll'], 0x401000, []);
    for (const base of [0x1000000, 0x1010000]) {
      expect(f.query(base + 0x1000)).toEqual([base + 0x1000, base, 0x40, 0x1000, MEM_COMMIT, 0x20, MEM_IMAGE]);
      expect(f.api('VirtualProtect', [base + 0x1000, 8, 0x40, 0x6fe000])).toBe(1);
      expect(f.view.getUint32(0x6fe000, true)).toBe(0x20);
      expect(f.api('VirtualFree', [base, 0, 0x8000])).toBe(0);
    }
    expect(f.query(0x400000)[6]).toBe(MEM_IMAGE); f.shim.dispose();
  });
  it('validates loader ownership before image writes, including main outside the allocator arena', () => {
    const dlls = buildDllFixture('graph');
    const f = fixture({ files: dlls.files, mainImageMemory: describeGuestImage(PE.exe, 0x1000000, 0x5000) });
    f.bytes.fill(0x5a, 0x1000000, 0x1005000);
    const before = f.query(0x1001000), data = f.bytes.slice(0x1000000, 0x1005000);
    expect(() => f.shim.linkStaticGuestDllsBeforeEntry(['b.dll'], 0x1001000, [])).toThrow('Overlapping');
    expect(f.bytes.slice(0x1000000, 0x1005000)).toEqual(data);
    expect(f.query(0x1001000)).toEqual(before); f.shim.dispose();
  });
  it('fails nonrelocatable DLL preferred-base collisions with main/heap without overwriting either owner', () => {
    for (const preferred of [0x400000, 0x700000]) {
      const dll = buildPe32({ imageBase: preferred, entryRva: 0, sections: [
        { name: '.text', data: new Uint8Array(512), characteristics: 0x60000020 },
      ], imports: [] });
      const v = new DataView(dll.exe.buffer); v.setUint16(0x96, v.getUint16(0x96, true) | 0x2000, true);
      const f = fixture({ files: new Map([['collision.dll', dll.exe]]) });
      f.api('HeapAlloc', [0x10001, 0, 4096]);
      f.bytes.fill(0x5a, preferred, preferred + 4096);
      const before = f.query(preferred), data = f.bytes.slice(preferred, preferred + 4096), heap = f.shim.inspectHeapState();
      expect(() => f.shim.linkStaticGuestDllsBeforeEntry(['collision.dll'], 0x401000, [])).toThrow('address conflict without valid relocations');
      expect(f.bytes.slice(preferred, preferred + 4096)).toEqual(data);
      expect(f.query(preferred)).toEqual(before); expect(f.shim.inspectHeapState()).toEqual(heap); f.shim.dispose();
    }
  });
  it('output-adapter rejection cannot turn a failed Protect into changed page metadata', () => {
    const bytes = new Uint8Array(32 * 1024 * 1024), view = new DataView(bytes.buffer);
    let rejectRead = false, rejectWrite = false;
    const shim = new Win32Shim({ read_memory(p, n) { if (rejectRead && p === 0x6fe000) throw new Error('unreadable output'); return bytes.subarray(p, p + n); },
      write_memory(b, p) { if (rejectWrite && p === 0x6fe000) throw new Error('unwritable output'); bytes.set(b, p); } }, {
      guestMemoryBytes: bytes.length, heapTop: 0xe00000, mainImageMemory: image,
    });
    const api = (name: string, args: number[]) => shim.dispatch({ imported: { id: 1, dll: 'KERNEL32.DLL', name,
      key: `KERNEL32.DLL!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x6ff000, args } as Win32Call)?.eax;
    for (const mode of ['read', 'write']) {
      rejectRead = mode === 'read'; rejectWrite = mode === 'write';
      expect(api('VirtualProtect', [0x401000, 4096, 0x40, 0x6fe000])).toBe(0);
      expect(api('VirtualQuery', [0x401000, 0x6ff000, 28])).toBe(28);
      expect(view.getUint32(0x6ff014, true)).toBe(0x20);
    }
    shim.dispose();
  });
  it('released VA pages claimed by heap no longer count as available virtual release bytes', () => {
    const f = fixture();
    f.api('VirtualAlloc', [0x700000, 4096, 0x3000, 4]); f.api('VirtualFree', [0x700000, 0, 0x8000]);
    expect(f.shim.inspectHeapState().virtualFreeBytes).toBe(4096);
    expect(f.api('HeapAlloc', [0x10001, 0, 16])).toBe(0x700000);
    expect(f.shim.inspectHeapState().virtualFreeBytes).toBe(0);
    expect(f.query(0x700000)[4]).toBe(MEM_COMMIT); f.shim.dispose();
  });
  it('keeps LastError unchanged on successful memory calls', () => {
    const f = fixture(); f.api('SetLastError', [1234]);
    const p = f.api('VirtualAlloc', [0, 4096, 0x3000, 4])!;
    f.query(p); f.api('VirtualProtect', [p, 4096, 0x20, 0x6fe000]); f.api('VirtualFree', [p, 0, 0x8000]);
    expect(f.api('GetLastError', [])).toBe(1234); f.shim.dispose();
  });
  it('heap then VA refuses both live and freed heap pages; normal heap reuse still works', () => {
    const f = fixture(), p = f.api('HeapAlloc', [0x10001, 8, 17])!;
    expect(p).toBe(0x700000); expect(f.api('HeapSize', [0x10001, 0, p])).toBe(32);
    f.bytes[p] = 0x77;
    expect(f.api('VirtualAlloc', [p, 4096, 0x3000, 4])).toBe(0); expect(f.bytes[p]).toBe(0x77);
    expect(f.api('HeapFree', [0x10001, 0, p])).toBe(1);
    expect(f.query(p)[4]).toBe(MEM_COMMIT);
    expect(f.api('VirtualAlloc', [p, 4096, 0x3000, 4])).toBe(0);
    expect(f.api('HeapAlloc', [0x10001, 0, 16])).toBe(p); expect(f.bytes[p]).toBe(0x77);
    expect(f.api('HeapAlloc', [0x10001, 8, 16])).toBe(p + 16); expect(f.bytes[p + 16]).toBe(0);
    f.shim.dispose();
  });
  it('VA then heap skips reservations, and exhausted heap fails without bump drift or data mutation', () => {
    const f = fixture({ heapTop: 0x720000, virtualTop: 0x720000 });
    f.api('VirtualAlloc', [0x700000, 0x10000, 0x2000, 4]);
    const before = f.shim.inspectHeapState(); f.bytes[0x700000] = 0x77;
    expect(f.api('HeapAlloc', [0x10001, 8, 0x10010])).toBe(0);
    expect(f.shim.inspectHeapState()).toEqual(before); expect(f.bytes[0x700000]).toBe(0x77);
    expect(f.api('HeapAlloc', [0x10001, 8, 16])).toBe(0x710000);
    expect(f.query(0x700000)[4]).toBe(MEM_RESERVE);
    f.shim.dispose();
  });
  it('skips more than 128 consecutive VA barriers without overwriting the 129th', () => {
    const f = fixture({ heapTop: 0x1800000, virtualTop: 0x1800000 });
    for (let i = 0; i < 130; i++) {
      const p = 0x700000 + i * 0x10000;
      expect(f.api('VirtualAlloc', [p, 0x10000, 0x2000, 4])).toBe(p); f.bytes[p] = i;
    }
    expect(f.api('HeapAlloc', [0x10001, 8, 16])).toBe(0xf20000);
    for (let i = 0; i < 130; i++) expect(f.bytes[0x700000 + i * 0x10000]).toBe(i);
    f.shim.dispose();
  });
  it('keeps mirror pool reserved and commits only its real used high-water pages', () => {
    const f = fixture({ fastFileMirrorBase: 0x1200000, fastFileMirrorTop: 0x1800000, enableFastFileMirror: true,
      files: new Map([['test.bin', new Uint8Array(0x1800).fill(0x55)]]) });
    expect(f.query(0x1200000)[4]).toBe(MEM_RESERVE);
    f.bytes.set(new TextEncoder().encode('test.bin\0'), 0x6fd000);
    const handle = f.api('CreateFileA', [0x6fd000, 0x80000000, 1, 0, 3, 0, 0])!;
    expect(handle).not.toBe(0xffffffff);
    expect(f.query(0x1200000)).toEqual([0x1200000, 0x1200000, 4, 0x2000, MEM_COMMIT, 4, MEM_PRIVATE]);
    expect(f.query(0x1202000)[4]).toBe(MEM_RESERVE);
    expect(f.api('VirtualAlloc', [0x1200000, 0x1000, 0x3000, 4])).toBe(0);
    expect(f.bytes[0x1200000]).toBe(0x55); f.api('CloseHandle', [handle]);
    expect(f.query(0x1200000)[4]).toBe(MEM_COMMIT); f.shim.dispose();
  });
});

describe('pure virtual-memory ownership ledger', () => {
  it('registers actual relocated native image base and refuses overlapping loader owners', () => {
    const vm = new GuestVirtualMemory(0x28000000, 0xd00000, 0x10000000);
    vm.registerOwned(0x12000000, 0x15f00000, 'mirror', 4, false);
    const actual = describeGuestImage(PE.exe, 0x11000000, 0x5000); vm.registerImage(actual);
    expect(vm.query(0x11001000)).toMatchObject({ allocationBase: 0x11000000, state: MEM_COMMIT, protect: 0x20, type: MEM_IMAGE });
    expect(vm.query(0x400000).state).toBe(MEM_RESERVE);
    expect(() => vm.registerImage(actual)).toThrow('Overlapping');
    expect(() => vm.allocate(0x11000000, 0x1000, 0x3000, 4)).toThrow();
  });
  it('preserves all metadata on failed reserve/commit/free/protect transitions', () => {
    const vm = new GuestVirtualMemory(0x2000000, 0x700000, 0xe00000);
    vm.allocate(0x900000, 0x3000, 0x2000, 4);
    const before = [0x900000, 0x901000, 0x902000, 0x903000].map((p) => vm.query(p));
    for (const operation of [() => vm.allocate(0x8fffff, 2, 0x3000, 4), () => vm.allocate(0x902000, 0x2000, 0x1000, 4),
      () => vm.free(0x902000, 0x2000, 0x4000), () => vm.protect(0x900000, 0x1000, 4)]) expect(operation).toThrow();
    expect([0x900000, 0x901000, 0x902000, 0x903000].map((p) => vm.query(p))).toEqual(before);
  });
});
