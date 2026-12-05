import { describe, expect, it, vi } from 'vitest';
import { NativeFileProvider, type NativeWriteStore } from '../src/files';
import { VmCore, type VmAudioSink } from '../src/upstream/adapter/vmCore';
import { createRa2Config, createRa2VmPlatform } from '../src/upstream/games/ra2/composition';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import { MemoryGameFileProvider } from '../src/upstream/resources/providers/memory';
import { OverlayGameFileProvider } from '../src/upstream/resources/providers/overlay';
import type { GameFileProvider } from '../src/upstream/resources/contracts';
import type { Win32Call } from '../src/upstream/vm86/win32';
import type { RangePrefetch } from '../src/upstream/adapter/rangePrefetch';

const bytes = (...values: number[]) => new Uint8Array(values);
const original = (path: string, value = 1) => ({ path, file: new Blob([bytes(value, 2, 3, 4)]) });
const native = (value = 1) => new NativeFileProvider('same label', [original('ra2.mix', value)]);
function fixture(files: GameFileProvider, sparse = false, fastFileRead = true) {
  const ram = new Uint8Array(48 * 1024 ** 2);
  const memory = { read_memory: (at: number, count: number) => ram.subarray(at, at + count),
    write_memory: (data: Uint8Array | number[], at: number) => ram.set(data, at),
    remove_listener() {}, async destroy() {} };
  const audio = { async destroy() {}, stopAll() {} } as VmAudioSink;
  const core = new VmCore({}, { files, executableBytes: bytes(), game: {
    ...createRa2Config(), sparseFilePrefixes: sparse ? { 'movies01.mix': 8 } : {},
  } }, createRa2VmPlatform({ wasmUrl: '/not-used', firmwareUrl: '/not-used', fastFileRead,
    audio, async fetchBytes() { throw new Error('Unit fixture must not boot a CPU'); }, scheduleFrame(emit) { emit(); } }));
  // Only the CPU memory boundary is synthetic; all file sync/mount/handle/ReadFile code is real source.
  const internals = core as unknown as { emulator: typeof memory; shim: Win32Shim;
    syncGuestFile(at: number, wide?: boolean): Promise<void> | null;
    queueFileWrite(path: string, data: Uint8Array): void; rangePrefetch: RangePrefetch };
  const shim = new Win32Shim(memory, { enableFastFileMirror: fastFileRead,
    fastFileMirrorBase: 0x1800000, fastFileMirrorTop: ram.length, fastFileMirrorLimit: 24 * 1024 ** 2,
    heapBase: 0x800000, heapTop: 0x1400000, virtualBase: 0x800000, virtualTop: 0x1400000,
    onFileWrite: (path, data) => internals.queueFileWrite(path, data) });
  internals.emulator = memory; internals.shim = shim;
  const pathAt = 0x100000, target = 0x101000, readCount = 0x102000;
  const putPath = (path: string, wide = false) => {
    ram.fill(0, pathAt, pathAt + 2048);
    if (wide) { const v = new DataView(ram.buffer); [...path].forEach((c, i) => v.setUint16(pathAt + i * 2, c.charCodeAt(0), true)); }
    else ram.set(new TextEncoder().encode(path), pathAt);
  };
  const api = (name: string, args: number[]) => shim.dispatch({ imported: {
    id: 1, dll: 'KERNEL32.DLL', name, key: `KERNEL32.DLL!${name}`, slot: 0, stub: 0, argBytes: args.length * 4,
  }, stack: 0x80000, args } as Win32Call)?.eax;
  const sync = async (path: string, wide = false) => { putPath(path, wide); await internals.syncGuestFile(pathAt, wide); };
  const open = (path: string) => { putPath(path); return api('CreateFileA', [pathAt, 0x80000000, 3, 0, 3, 0, 0])!; };
  const read = (handle: number, count = 4) => {
    expect(api('ReadFile', [handle, target, count, readCount, 0])).toBe(1);
    const length = new DataView(ram.buffer).getUint32(readCount, true);
    return ram.slice(target, target + length);
  };
  const readPath = async (path: string) => {
    await sync(path); const handle = open(path); expect(handle).not.toBe(0xffffffff);
    try { return read(handle); } finally { api('CloseHandle', [handle]); }
  };
  return { core, shim, internals, api, sync, open, read, readPath, ram, target, readCount, close: () => core.destroy() };
}

describe('VmCore provider-identity positive mounts with the real Win32 file layer', () => {
  it('reads a selected 8MiB Blob and mounts it once across normalized and Unicode reopens', async () => {
    const blob = new Blob([new Uint8Array(8 * 1024 ** 2).fill(7)]);
    const sliced = vi.spyOn(blob, 'slice');
    const files = new NativeFileProvider('selected big file', [{ path: 'RA2.MIX', file: blob }]);
    const read = vi.spyOn(files, 'read'); const f = fixture(files); const mount = vi.spyOn(f.shim, 'mountFile');
    try {
      for (let i = 0; i < 12; i++) expect(await f.readPath(i % 2 ? 'RA2.MIX' : './ra2.mix')).toEqual(bytes(7, 7, 7, 7));
      await f.sync('RA2.MIX', true);
      expect(read).toHaveBeenCalledTimes(1); expect(sliced).toHaveBeenCalledTimes(1); expect(mount).toHaveBeenCalledTimes(1);
      expect(mount.mock.calls[0]![2]).toBe(true); // transfer ownership, not an extra JS snapshot
    } finally { await f.close(); }
  });

  it.each([false, true])('replaces same-label/same-length provider while retaining old handle snapshot (fast=%s)', async fast => {
    const a = native(1), b = native(9); const readA = vi.spyOn(a, 'read'), readB = vi.spyOn(b, 'read'); const f = fixture(a, false, fast);
    try {
      await f.sync('ra2.mix'); const old = f.open('ra2.mix'); // creates the shared guest mirror
      f.core.setFileProvider(b);
      expect(await f.readPath('ra2.mix')).toEqual(bytes(9, 2, 3, 4));
      expect(f.read(old)).toEqual(bytes(1, 2, 3, 4)); f.api('CloseHandle', [old]);
      expect(await f.readPath('ra2.mix')).toEqual(bytes(9, 2, 3, 4));
      expect(readA).toHaveBeenCalledTimes(1); expect(readB).toHaveBeenCalledTimes(1);
    } finally { await f.close(); }
  });

  it('does not retroactively cache a snapshot read before an immutability promise existed', async () => {
    let immutable = false;
    const files = Object.assign(new MemoryGameFileProvider(new Map([['ra2.mix', bytes(1, 2, 3, 4)]])), {
      isSessionImmutable: () => immutable,
    });
    const read = vi.spyOn(files, 'read'); const f = fixture(files);
    try {
      expect(await f.readPath('ra2.mix')).toEqual(bytes(1, 2, 3, 4));
      await files.write('ra2.mix', bytes(7, 2, 3, 4)); immutable = true;
      expect(await f.readPath('ra2.mix')).toEqual(bytes(7, 2, 3, 4));
      expect(await f.readPath('ra2.mix')).toEqual(bytes(7, 2, 3, 4)); expect(read).toHaveBeenCalledTimes(2);
    } finally { await f.close(); }
  });

  it('does not hide new overlays behind an already-mounted immutable name', async () => {
    const a = native(1); const f = fixture(a);
    try {
      expect(await f.readPath('ra2.mix')).toEqual(bytes(1, 2, 3, 4));
      const overlay = new OverlayGameFileProvider(a, new Map([['ra2.mix', bytes(9, 8, 7, 6)]]), '+overlay', true);
      f.core.setFileProvider(overlay);
      expect(await f.readPath('ra2.mix')).toEqual(bytes(9, 8, 7, 6));
      await overlay.write('ra2.mix', bytes(5, 4, 3, 2));
      expect(await f.readPath('ra2.mix')).toEqual(bytes(5, 4, 3, 2));
    } finally { await f.close(); }
  });

  it('never caches generic mutable providers just because the name ends in MIX', async () => {
    const files = new MemoryGameFileProvider(new Map([['ra2.mix', bytes(1, 2, 3, 4)]])); const f = fixture(files);
    const read = vi.spyOn(files, 'read');
    try {
      expect(await f.readPath('ra2.mix')).toEqual(bytes(1, 2, 3, 4));
      await files.write('ra2.mix', bytes(9, 8, 7, 6));
      expect(await f.readPath('ra2.mix')).toEqual(bytes(9, 8, 7, 6)); expect(read).toHaveBeenCalledTimes(2);
    } finally { await f.close(); }
  });

  it('keeps missing→present and replaced-present→missing truthful without stale negative or mirror data', async () => {
    const files = new MemoryGameFileProvider(); const f = fixture(files);
    try {
      await f.sync('ra2.mix'); expect(f.open('ra2.mix')).toBe(0xffffffff);
      await files.write('ra2.mix', bytes(1, 2, 3, 4)); expect(await f.readPath('ra2.mix')).toEqual(bytes(1, 2, 3, 4));
      files.files.delete('ra2.mix'); await f.sync('ra2.mix'); expect(f.open('ra2.mix')).toBe(0xffffffff);
      f.core.setFileProvider(native(5)); expect(await f.readPath('ra2.mix')).toEqual(bytes(5, 2, 3, 4));
      f.core.setFileProvider(new NativeFileProvider('empty', [])); await f.sync('ra2.mix'); expect(f.open('ra2.mix')).toBe(0xffffffff);
      expect(f.shim.hasMountedFile('ra2.mix')).toBe(false);
    } finally { await f.close(); }
  });

  it('invalidates on explicit core invalidation, same-provider reset, and direct shim remount', async () => {
    const files = native(); const read = vi.spyOn(files, 'read'); const f = fixture(files);
    try {
      await f.readPath('ra2.mix'); f.core.invalidateGuestFileMount('RA2.MIX'); await f.readPath('ra2.mix');
      f.core.setFileProvider(files); await f.readPath('ra2.mix');
      f.shim.mountFile('ra2.mix', bytes(9, 9, 9, 9));
      expect(f.shim.hasMountedFile('ra2.mix')).toBe(true);
      expect(await f.readPath('ra2.mix')).toEqual(bytes(1, 2, 3, 4)); expect(read).toHaveBeenCalledTimes(4);
    } finally { await f.close(); }
  });

  it('does not publish an old asynchronous provider result after a hot mount', async () => {
    const a = native(), b = native(7); let finish!: (value: Uint8Array) => void;
    vi.spyOn(a, 'read').mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const f = fixture(a);
    try {
      const pending = f.sync('ra2.mix'); f.core.setFileProvider(b); finish(bytes(1, 2, 3, 4)); await pending;
      expect(await f.readPath('ra2.mix')).toEqual(bytes(7, 2, 3, 4));
    } finally { await f.close(); }
  });

  it('retries an old asynchronous miss against the new provider instead of deleting its mount', async () => {
    const a = new MemoryGameFileProvider(), b = native(8); let finish!: (value: null) => void;
    vi.spyOn(a, 'read').mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const f = fixture(a);
    try {
      const pending = f.sync('ra2.mix'); f.core.setFileProvider(b); finish(null); await pending;
      expect(await f.readPath('ra2.mix')).toEqual(bytes(8, 2, 3, 4));
    } finally { await f.close(); }
  });

  it('does not fail a replacement provider because the removed provider rejected its pending read', async () => {
    const a = native(), b = native(6); let reject!: (error: Error) => void;
    vi.spyOn(a, 'read').mockImplementationOnce(() => new Promise((_resolve, no) => { reject = no; }));
    const f = fixture(a);
    try {
      const pending = f.sync('ra2.mix'); f.core.setFileProvider(b); reject(new Error('old source detached')); await pending;
      expect(await f.readPath('ra2.mix')).toEqual(bytes(6, 2, 3, 4));
    } finally { await f.close(); }
  });

  it('does not poison positive mounts on failed reads', async () => {
    const files = native(); const read = vi.spyOn(files, 'read').mockRejectedValueOnce(new Error('I/O failure')); const f = fixture(files);
    try {
      await expect(f.sync('ra2.mix')).rejects.toThrow('I/O failure');
      expect(await f.readPath('ra2.mix')).toEqual(bytes(1, 2, 3, 4)); expect(read).toHaveBeenCalledTimes(2);
    } finally { await f.close(); }
  });

  it('reopens actual mutable SAV/INI/working bytes immediately after committed writes', async () => {
    const commit = vi.fn(async () => {});
    const files = new NativeFileProvider('selected', ['slot.sav', 'ra2.ini', 'xwis.mmx'].map(path => original(path)),
      { durability: 'persistent', commit }, new Map(), true); const f = fixture(files);
    try {
      for (const path of ['slot.sav', 'ra2.ini', 'xwis.mmx']) {
        expect(await f.readPath(path)).toEqual(bytes(1, 2, 3, 4));
        f.internals.queueFileWrite(path, bytes(7, 8, 9, 0)); await files.flush();
        expect(await f.readPath(path)).toEqual(bytes(7, 8, 9, 0));
      }
      expect(commit).toHaveBeenCalledTimes(2); expect([...files.exportWrites().keys()]).toEqual(['slot.sav', 'ra2.ini']);
    } finally { await f.close(); }
  });

  it('failed saves are never visible as committed provider bytes on reopen', async () => {
    const store: NativeWriteStore = { durability: 'persistent', async commit() { throw new Error('CAS failed'); } };
    const files = new NativeFileProvider('selected', [original('slot.sav')], store); const f = fixture(files);
    try {
      await f.readPath('slot.sav'); f.shim.mountFile('slot.sav', bytes(9, 9, 9, 9));
      f.internals.queueFileWrite('slot.sav', bytes(9, 9, 9, 9)); await expect(files.flush()).rejects.toThrow('not committed');
      expect(await f.readPath('slot.sav')).toEqual(bytes(1, 2, 3, 4));
    } finally { await expect(f.close()).rejects.toThrow('not committed'); }
  });

  it('never fills old sparse handles with fabricated zeros or replacement-provider ranges', async () => {
    const movie = (value: number) => new NativeFileProvider('same movie label', [{ path: 'movies01.mix', file: new Blob([new Uint8Array(64).fill(value)]) }]);
    const f = fixture(movie(3), true);
    try {
      await f.sync('movies01.mix'); f.shim.mountFileRange('movies01.mix', 16, bytes(9, 8, 7, 6));
      const old = f.open('movies01.mix');
      const sample = (offset: number) => {
        f.api('SetFilePointer', [old, offset, 0, 0]); f.ram.fill(99, f.target, f.target + 4);
        const result = f.api('ReadFile', [old, f.target, 4, f.readCount, 0]);
        return { result, bytes: [...f.ram.slice(f.target, f.target + 4)], count: new DataView(f.ram.buffer).getUint32(f.readCount, true) };
      };
      f.core.setFileProvider(movie(7));
      const missingBeforeReplacementMount = sample(32);
      await f.sync('movies01.mix'); f.shim.mountFileRange('movies01.mix', 16, bytes(4, 4, 4, 4));
      const oldPrefix = sample(0), oldLoadedPage = sample(16), oldMissingPage = sample(32);
      f.api('CloseHandle', [old]);
      expect({ missingBeforeReplacementMount, oldPrefix, oldLoadedPage, oldMissingPage }).toEqual({
        missingBeforeReplacementMount: { result: 0, bytes: [99, 99, 99, 99], count: 0 },
        oldPrefix: { result: 1, bytes: [3, 3, 3, 3], count: 4 },
        oldLoadedPage: { result: 1, bytes: [9, 8, 7, 6], count: 4 },
        oldMissingPage: { result: 0, bytes: [99, 99, 99, 99], count: 0 },
      });
    } finally { await f.close(); }
  });

  it.each([false, true])('isolates ordinary A and sparse B handles through A→B→C (fast=%s)', async fast => {
    const movie = (value: number, size: number) => new NativeFileProvider('same movie label', [{ path: 'movies01.mix', file: new Blob([new Uint8Array(size).fill(value)]) }]);
    const f = fixture(movie(3, 4), true, fast);
    try {
      await f.sync('movies01.mix'); const a = f.open('movies01.mix');
      f.core.setFileProvider(movie(7, 64)); await f.sync('movies01.mix');
      f.shim.mountFileRange('movies01.mix', 16, bytes(8, 8, 8, 8)); const b = f.open('movies01.mix');
      f.core.setFileProvider(movie(11, 64)); await f.sync('movies01.mix');
      f.shim.mountFileRange('movies01.mix', 16, bytes(12, 12, 12, 12)); const c = f.open('movies01.mix');
      expect(f.read(a)).toEqual(bytes(3, 3, 3, 3));
      expect(f.read(b)).toEqual(bytes(7, 7, 7, 7));
      f.api('SetFilePointer', [b, 16, 0, 0]); expect(f.read(b)).toEqual(bytes(8, 8, 8, 8));
      f.api('SetFilePointer', [b, 32, 0, 0]);
      expect(f.shim.inspectFileReadRequest(b, 4)).toBeNull(); // never fetch B's old missing page from C
      expect(f.api('ReadFile', [b, f.target, 4, f.readCount, 0])).toBe(0);
      expect(f.api('GetLastError', [])).toBe(30);
      expect(f.api('SetFilePointer', [b, 0, 0, 1])).toBe(32); // failed reads never advance
      expect(f.read(c)).toEqual(bytes(11, 11, 11, 11));
      f.api('SetFilePointer', [c, 16, 0, 0]); expect(f.read(c)).toEqual(bytes(12, 12, 12, 12));
      for (const handle of [a, b, c]) f.api('CloseHandle', [handle]);
    } finally { await f.close(); }
  });

  it('preserves immutable sparse prefixes, fetched ranges and speculative-page lifetime across reopen', async () => {
    const files = new NativeFileProvider('movie source', [{ path: 'movies01.mix', file: new Blob([new Uint8Array(64).fill(3)]) }]);
    const prefix = vi.spyOn(files, 'readPrefix'), full = vi.spyOn(files, 'read'); const f = fixture(files, true);
    const clear = vi.spyOn(f.internals.rangePrefetch, 'clear');
    try {
      await f.sync('movies01.mix'); f.shim.mountFileRange('movies01.mix', 16, bytes(9, 8, 7, 6));
      await f.sync('MOVIES01.MIX'); const handle = f.open('movies01.mix');
      expect(f.api('GetFileSize', [handle, 0])).toBe(64);
      f.api('SetFilePointer', [handle, 16, 0, 0]); expect(f.shim.inspectFileReadRequest(handle, 4)).toBeNull();
      expect(f.read(handle)).toEqual(bytes(9, 8, 7, 6));
      f.api('SetFilePointer', [handle, 32, 0, 0]); expect(f.shim.inspectFileReadRequest(handle, 4)).not.toBeNull();
      f.api('CloseHandle', [handle]);
      expect(prefix).toHaveBeenCalledTimes(1); expect(full).not.toHaveBeenCalled(); expect(clear).not.toHaveBeenCalled();
    } finally { await f.close(); }
  });
});
