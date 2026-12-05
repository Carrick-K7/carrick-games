import { describe, expect, it, vi } from 'vitest';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import { HYPERCALL_LAST_ERROR } from '../src/upstream/vm86/pe';
import type { Win32Call, Win32ShimOptions } from '../src/upstream/vm86/win32';

const RAM = 32 * 1024 * 1024, CURRENT = 0xffffffff, SENTINEL = 0x12345678;
function fixture(options: Win32ShimOptions = {}) {
  const bytes = new Uint8Array(RAM), view = new DataView(bytes.buffer);
  const reads: number[][] = [], writes: number[][] = [];
  const shim = new Win32Shim({
    read_memory(p, n) { reads.push([p, n]); return bytes.subarray(p, p + n); },
    write_memory(b, p) { writes.push([p, b.length]); bytes.set(b, p); },
  }, { guestMemoryBytes: RAM, heapBase: 0x700000, heapTop: 0xe00000, ...options });
  const api = (name: string, args: number[]) => shim.dispatch({ imported: { id: 1, dll: 'KERNEL32.DLL', name,
    key: `KERNEL32.DLL!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x6ff000, args } as Win32Call)?.eax;
  const reset = () => { view.setUint32(HYPERCALL_LAST_ERROR, SENTINEL, true); reads.length = writes.length = 0; };
  reset();
  return { bytes, view, shim, api, reset, reads, writes, error: () => view.getUint32(HYPERCALL_LAST_ERROR, true) };
}

describe('FlushInstructionCache through actual Win32Shim, never eax=1 without CPU acknowledgement', () => {
  it.each([[0, 0, null], [0, 0xffffffff, null], [0x401001, 7, { start: 0x401001, end: 0x401008 }],
    [0x401fff, 2, { start: 0x401fff, end: 0x402001 }], [RAM - 1, 1, { start: RAM - 1, end: RAM }],
    [0x401000, 0, { start: 0x401000, end: 0x401000 }]] as const)(
    'invalidates base=%i size=%i without accessing program bytes or clearing LastError', (base, size, range) => {
      const flush = vi.fn(() => true), f = fixture({ flushInstructionCache: flush });
      try {
        expect(f.api('FlushInstructionCache', [CURRENT, base, size])).toBe(1);
        expect(flush).toHaveBeenCalledExactlyOnceWith(range);
        expect(f.error()).toBe(SENTINEL); expect(f.reads).toEqual([]); expect(f.writes).toEqual([]);
      } finally { f.shim.dispose(); }
    });
  it.each([-1, NaN, Infinity, 0x100000000])('NULL base ignores size even for direct-host input %s', (size) => {
    const flush = vi.fn(() => true), f = fixture({ flushInstructionCache: flush });
    try {
      expect(f.api('FlushInstructionCache', [CURRENT, 0, size])).toBe(1);
      expect(flush).toHaveBeenCalledExactlyOnceWith(null);
      expect(f.error()).toBe(SENTINEL); expect(f.reads).toEqual([]); expect(f.writes).toEqual([]);
    } finally { f.shim.dispose(); }
  });
  it.each([0, 1, 0xfffffffe, 0x10001, -1, 0x1ffffffff])('rejects non-current HANDLE %i before CPU access', (handle) => {
    const flush = vi.fn(() => true), f = fixture({ flushInstructionCache: flush });
    try {
      expect(f.api('FlushInstructionCache', [handle, 0, 0])).toBe(0);
      expect(f.error()).toBe(6); expect(flush).not.toHaveBeenCalled();
      expect(f.reads).toEqual([]); expect(f.writes).toEqual([[HYPERCALL_LAST_ERROR, 4]]);
    } finally { f.shim.dispose(); }
  });
  it('accepts actual current pseudo-handle, not GetCurrentProcessId', () => {
    const f = fixture({ flushInstructionCache: () => true });
    try {
      expect(f.api('GetCurrentProcess', [])).toBe(CURRENT);
      const pid = f.api('GetCurrentProcessId', [])!;
      expect(f.api('FlushInstructionCache', [pid, 0, 0])).toBe(0); expect(f.error()).toBe(6);
      expect(f.api('FlushInstructionCache', [CURRENT, 0, 0])).toBe(1); expect(f.error()).toBe(6);
    } finally { f.shim.dispose(); }
  });
  it.each([[RAM, 0], [RAM - 1, 2], [0xfffffff0, 32], [0x100000000, 1], [-1, 1],
    [0.5, 1], [NaN, 1], [1, -1], [1, 0x100000000], [1, 0.5], [1, NaN], [1, Infinity]])(
    'rejects invalid or overflowing range %s/%s without reads or non-error writes', (base, size) => {
      const flush = vi.fn(() => true), f = fixture({ flushInstructionCache: flush });
      try {
        expect(f.api('FlushInstructionCache', [CURRENT, base, size])).toBe(0);
        expect(f.error()).toBe(87); expect(flush).not.toHaveBeenCalled();
        expect(f.reads).toEqual([]); expect(f.writes).toEqual([[HYPERCALL_LAST_ERROR, 4]]);
      } finally { f.shim.dispose(); }
    });
  it.each([undefined, 0, NaN, 0.5])('does not guess a missing/invalid RAM bound (%s)', (guestMemoryBytes) => {
    const flush = vi.fn(() => true), f = fixture({ guestMemoryBytes, flushInstructionCache: flush });
    try {
      expect(f.api('FlushInstructionCache', [CURRENT, 0x401000, 1])).toBe(0); expect(f.error()).toBe(87);
      expect(flush).not.toHaveBeenCalled();
      expect(f.api('FlushInstructionCache', [CURRENT, 0, 0xffffffff])).toBe(1); // NULL size ignored, no range to guess.
    } finally { f.shim.dispose(); }
  });
  it.each([[0, 0], [0, 0xffffffff], [0x401000, 0], [0x401000, 4]])('missing capability fails even for %i/%i', (base, size) => {
    const f = fixture();
    try {
      expect(f.api('FlushInstructionCache', [CURRENT, base, size])).toBe(0); expect(f.error()).toBe(120);
      expect(f.reads).toEqual([]); expect(f.writes).toEqual([[HYPERCALL_LAST_ERROR, 4]]);
    } finally { f.shim.dispose(); }
  });
  it.each(['false', 'void', 'truthy', 'throw'])('CPU %s acknowledgement cannot silently succeed', (mode) => {
    const f = fixture({ flushInstructionCache: (() => {
      if (mode === 'throw') throw new Error('CPU unavailable');
      return mode === 'false' ? false : mode === 'truthy' ? 1 : undefined;
    }) as Win32ShimOptions['flushInstructionCache'] });
    try {
      expect(f.api('FlushInstructionCache', [CURRENT, 0, 0])).toBe(0); expect(f.error()).toBe(31);
      expect(f.reads).toEqual([]); expect(f.writes).toEqual([[HYPERCALL_LAST_ERROR, 4]]);
    } finally { f.shim.dispose(); }
  });
  it('invalidation of reserved RAM never commits, protects, writes or grants output-buffer rights', () => {
    const flush = vi.fn(() => true), f = fixture({ flushInstructionCache: flush });
    try {
      expect(f.api('VirtualAlloc', [0x900000, 4096, 0x2000, 4])).toBe(0x900000);
      const heap = f.shim.inspectHeapState(); f.bytes.fill(0xa5, 0x900000, 0x901000); f.reset();
      expect(f.api('FlushInstructionCache', [CURRENT, 0x900001, 4095])).toBe(1);
      expect(f.reads).toEqual([]); expect(f.writes).toEqual([]); expect(f.error()).toBe(SENTINEL);
      expect(f.shim.inspectHeapState()).toEqual(heap); expect(f.bytes.slice(0x900000, 0x901000).every(b => b === 0xa5)).toBe(true);
      expect(f.api('VirtualQuery', [0x900000, 0x6ff000, 28])).toBe(28);
      expect(f.view.getUint32(0x6ff010, true)).toBe(0x2000); // still MEM_RESERVE
      expect(f.api('VirtualQuery', [0x400000, 0x900000, 28])).toBe(0); // still not a writable output buffer
      expect(f.bytes.slice(0x900000, 0x901000).every(b => b === 0xa5)).toBe(true);
    } finally { f.shim.dispose(); }
  });
});
