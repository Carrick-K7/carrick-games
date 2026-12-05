import { describe, expect, it } from 'vitest';
import { VmCore, type VmAudioSink } from '../src/upstream/adapter/vmCore';
import { createRa2Config, createRa2VmPlatform } from '../src/upstream/games/ra2/composition';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import { NativeWriteError, type NativeWriteErrorKind } from '../src/nativeWriteError';
import type { GameFileProvider } from '../src/upstream/resources/contracts';
import type { GuestFileWriteReceipt, Win32Call, Win32Result } from '../src/upstream/vm86/win32';
import { HYPERCALL_EAX, HYPERCALL_REQUEST, HYPERCALL_STACK, HYPERCALL_LAST_ERROR } from '../src/upstream/vm86/pe';
const turn = () => new Promise<void>(yes => setTimeout(yes, 0));
function fixture() {
  const ram = new Uint8Array(32 * 1024 ** 2), view = new DataView(ram.buffer);
  let released = false, memoryWrites = 0, audioPaused = false, audioDestroyed = false;
  const statuses: string[] = [], writes: { path: string; bytes: Uint8Array; resolve(): void; reject(error: unknown): void }[] = [];
  const files: GameFileProvider = { label: 'controlled persistent boundary', async read() { return null; }, async list() { return []; }, async flush() {},
    write(path, bytes) { return new Promise((resolve, reject) => { writes.push({ path, bytes, resolve, reject }); }); } };
  const emulator = {
    read_memory(p: number, n: number) { if (released) throw new Error('read after free'); return ram.subarray(p, p + n); },
    write_memory(bytes: Uint8Array | number[], p: number) { if (released) throw new Error('write after free'); memoryWrites++; ram.set(bytes, p); },
    remove_listener() {}, is_running: () => false, async stop() {}, async run() {}, serial0_send() {},
    async destroy() { released = true; },
  };
  const audio = { async setPresentationPaused(value: boolean) { audioPaused = value; }, stopAll() {}, async destroy() { audioDestroyed = true; } } as VmAudioSink;
  const core = new VmCore({ onStatus(status) { statuses.push(status.phase); } }, { files, game: createRa2Config(), executableBytes: new Uint8Array() },
    createRa2VmPlatform({ audio, wasmUrl: '/not-used', firmwareUrl: '/not-used', fastFileRead: false,
      async fetchBytes() { throw new Error('Unit fixture must not boot a CPU'); }, scheduleFrame(emit) { emit(); } }));
  const inner = core as unknown as { emulator: typeof emulator; shim: Win32Shim; image: { importList: Win32Call['imported'][] }; poll(): Promise<void>;
    queueFileWrite(path: string, bytes: Uint8Array, generation?: number): GuestFileWriteReceipt; handling: boolean; providerEpoch: number };
  const shim = new Win32Shim(emulator, { onFileWrite: (path, bytes, generation) => inner.queueFileWrite(path, bytes, generation) });
  inner.emulator = emulator; inner.shim = shim;
  const call = (name: string, args: number[]): Win32Call => ({ imported: { id: 1, dll: 'KERNEL32.DLL', name, key: `KERNEL32.DLL!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x600000, args });
  const api = (name: string, args: number[] = []): Win32Result => shim.dispatch(call(name, args))!;
  ram.set(new TextEncoder().encode('receipt.sav\0'), 0x100000);
  const handle = api('CreateFileA', [0x100000, 0xc0000000, 3, 0, 2, 0, 0]).eax;
  ram[0x101000] = 7; expect(api('WriteFile', [handle, 0x101000, 1, 0x102000, 0]).eax).toBe(1);
  const dispatch = (name = 'FlushFileBuffers') => {
    const request = call(name, [handle]); inner.image = { importList: [request.imported] };
    view.setUint32(HYPERCALL_STACK, request.stack, true); view.setUint32(request.stack + 4, handle, true);
    view.setUint32(HYPERCALL_EAX, 0xdeadbeef, true); view.setUint32(HYPERCALL_REQUEST, 1, true);
    return inner.poll();
  };
  const u32 = (at: number) => view.getUint32(at, true);
  return { core, inner, files, writes, ram, view, api, handle, dispatch, u32, statuses,
    state: () => ({ released, memoryWrites, audioPaused, audioDestroyed }) };
}

describe('VmCore per-hostcall write receipt gating (real shim; no CPU boot)', () => {
  it('holds only the actual call receipt, not an unrelated global pending promise', async () => {
    const f = fixture(); const unrelated = f.inner.queueFileWrite('unrelated.sav', Uint8Array.of(5));
    const pending = f.dispatch(); await turn(); expect(f.u32(HYPERCALL_REQUEST)).toBe(1); expect(f.u32(HYPERCALL_EAX)).toBe(0xdeadbeef);
    expect(f.writes).toHaveLength(2); f.writes[1]!.resolve(); await pending;
    expect(f.u32(HYPERCALL_REQUEST)).toBe(0); expect(f.u32(HYPERCALL_EAX)).toBe(1);
    f.writes[0]!.resolve(); await unrelated.settled; await f.core.destroy();
  });
  it.each([['quota', 112], ['stale', 33], ['io', 29], ['readonly', 5]] as const)('publishes %s failure/LastError before any terminal feedback, and permits explicit retry', async (kind, code) => {
    const f = fixture(); const pending = f.dispatch('CloseHandle'); f.writes[0]!.reject(new NativeWriteError(kind, 'controlled'));
    await pending; expect(f.u32(HYPERCALL_EAX)).toBe(0); expect(f.u32(HYPERCALL_LAST_ERROR)).toBe(code); expect(f.u32(HYPERCALL_REQUEST)).toBe(0);
    expect(f.statuses).not.toContain('error'); expect(f.api('SetFilePointer', [f.handle, 0, 0, 0]).eax).toBe(0);
    const retry = f.dispatch('CloseHandle'); f.writes[1]!.resolve(); await retry; expect(f.u32(HYPERCALL_EAX)).toBe(1);
    await f.core.destroy(); expect(f.writes).toHaveLength(2);
  });
  it('pause acknowledges without I/O, then defers all guest completion writes until resume', async () => {
    const f = fixture(), pending = f.dispatch(); await f.core.setPresentationPaused(true);
    const snapshot = f.state(); expect(snapshot.audioPaused).toBe(true); f.writes[0]!.resolve(); await turn();
    expect(f.state().memoryWrites).toBe(snapshot.memoryWrites); expect(f.u32(HYPERCALL_EAX)).toBe(0xdeadbeef); expect(f.u32(HYPERCALL_REQUEST)).toBe(1);
    const replacement = { ...f.files, label: 'replacement' };
    expect(() => f.core.setFileProvider(replacement)).toThrow('pending');
    await f.core.setPresentationPaused(false); await pending;
    expect(f.u32(HYPERCALL_EAX)).toBe(1); expect(f.u32(HYPERCALL_REQUEST)).toBe(0); await f.core.destroy();
  });
  it.each([false, true])('destroy cancels the guest waiter immediately, drains the actual late transaction (failure=%s)', async fail => {
    const f = fixture(), pending = f.dispatch(); const destroyed = f.core.destroy(); let closed = false;
    void destroyed.then(() => { closed = true; }, () => { closed = true; });
    await pending; await turn(); expect(f.inner.handling).toBe(false); expect(f.state().released).toBe(true); expect(closed).toBe(false);
    const writesAtDestroy = f.state().memoryWrites;
    if (fail) f.writes[0]!.reject(new NativeWriteError('io', 'late transaction failed')); else f.writes[0]!.resolve();
    if (fail) await expect(destroyed).rejects.toThrow('late transaction failed'); else await destroyed;
    expect(f.state().memoryWrites).toBe(writesAtDestroy); expect(f.u32(HYPERCALL_REQUEST)).toBe(1); expect(f.state().audioDestroyed).toBe(true);
    await expect(f.core.setPresentationPaused(false)).rejects.toThrow('ended'); expect(f.writes).toHaveLength(1);
  });
  it('rejects hot replacement and ABA during a receipt, with a provider-only epoch', async () => {
    const f = fixture(), other = { ...f.files, label: 'same label' }; const pending = f.dispatch();
    expect(() => f.core.setFileProvider(other)).toThrow('pending'); expect(f.inner.providerEpoch).toBe(0);
    expect(() => f.core.setFileProvider(f.files)).toThrow('pending'); expect(f.inner.providerEpoch).toBe(0);
    f.writes[0]!.resolve(); await pending; expect(f.inner.providerEpoch).toBe(0);
    expect(() => f.core.setFileProvider(other)).toThrow('writable handles');
    expect(f.api('CloseHandle', [f.handle]).eax).toBe(1);
    f.core.setFileProvider(f.files); expect(f.inner.providerEpoch).toBe(0); // cache invalidation, not source replacement
    f.core.setFileProvider(other); expect(f.inner.providerEpoch).toBe(1); f.core.setFileProvider(f.files); expect(f.inner.providerEpoch).toBe(2);
    await f.core.destroy();
  });
  it('a failed guest close stays fail-closed on teardown, without a second provider attempt', async () => {
    const f = fixture(), pending = f.dispatch('CloseHandle'); f.writes[0]!.reject(new NativeWriteError('io', 'observed failure'));
    await pending; expect(f.u32(HYPERCALL_EAX)).toBe(0);
    await expect(f.core.destroy()).rejects.toThrow('observed failure'); expect(f.writes).toHaveLength(1);
  });
  it('unobserved destructor writes remain close failures even when provider.flush itself succeeds', async () => {
    const f = fixture(), closing = f.core.destroy(); void closing.catch(() => {}); expect(f.writes).toHaveLength(1);
    f.writes[0]!.reject(new NativeWriteError('quota', 'unobserved quota')); await expect(closing).rejects.toThrow('unobserved quota');
    expect(f.state().released).toBe(true); expect(f.state().audioDestroyed).toBe(true);
  });
  it('stop releases a pending guest continuation without fabricating a provider rollback', async () => {
    const f = fixture(), pending = f.dispatch(); await f.core.stop(); await pending;
    expect(f.u32(HYPERCALL_REQUEST)).toBe(1); expect(f.u32(HYPERCALL_EAX)).toBe(0xdeadbeef);
    f.writes[0]!.resolve(); await f.core.destroy(); expect(f.writes).toHaveLength(1);
  });
});
