// SPDX-License-Identifier: GPL-3.0-or-later
// Host state/ownership unit tests only. Actual guest callout claims are verified in Chromium.
import { describe, expect, it } from 'vitest';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import { GUEST_THREAD_STATIC_TLS, GUEST_THREAD_DLL_STATE, GUEST_THREAD_TLS_ABI, GUEST_THREAD_CONTEXT_STACK_TOP,
  GUEST_THREAD_CONTEXT_STACK_BOTTOM, GUEST_THREAD_CONTEXT_ESPS, GUEST_THREAD_RUN_STATES, GUEST_DLL_LOADER_OWNER, HYPERCALL_THREAD_CURRENT } from '../src/upstream/vm86/pe';
import { FAST_TLS_TABLE } from '../src/upstream/vm86/shim/state';
import type { Win32Call } from '../src/upstream/vm86/win32';
import { ABI, buildThreadFixture, rawOffset } from './browser-thread-tls/fixture';
class InspectShim extends Win32Shim {
  modules() { return [...this.loadedGuestDlls.values()]; }
  threads() { return [...this.guestThreads.values()]; }
  release() { this.reclaimExitedGuestThreads(); }
}
function setup(load = true, nonTlsA = false) {
  const fixture = buildThreadFixture('slow'), bytes = new Uint8Array(32 * 1024 * 1024), view = new DataView(bytes.buffer);
  if (nonTlsA) new DataView(fixture.a.exe.buffer).setBigUint64(0x98 + 168, 0n, true);
  const shim = new InspectShim({ read_memory: (p, n) => bytes.subarray(p, p + n), write_memory: (b, p) => bytes.set(b, p) }, {
    guestMemoryBytes: bytes.length, heapBase: 0x700000, heapTop: 0xe00000, virtualTop: 0xe00000,
    files: fixture.files, importArgBytes: (_dll, name) => ABI[name],
  });
  if (load) shim.linkStaticGuestDllsBeforeEntry(['A.DLL'], 0x401000, []);
  const get = (p: number) => view.getUint32(p, true), put = (p: number, n: number) => view.setUint32(p, n, true);
  const api = (name: string, args: number[] = []) => {
    const call: Win32Call = { imported: { id: 1, dll: 'KERNEL32.DLL', name, key: `KERNEL32.DLL!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x6ff000, args };
    return { call, result: shim.dispatch(call)! };
  };
  const ready = () => { put(GUEST_THREAD_TLS_ABI, 1); for (const module of shim.modules()) put(module.initializationState, 2); };
  const create = (flags = 4) => api('CreateThread', [0, 65536, 0x401800, 101, flags, 0x6fe000]).result.eax;
  return { fixture, bytes, shim, get, put, api, ready, create };
}
describe('native thread TLS loader state and memory ownership', () => {
  it('keeps the capability gate when firmware does not advertise real static-TLS context switching', () => {
    const f = setup(); expect(() => f.create()).toThrow(/require compatible firmware/);
    expect(f.shim.threads()).toHaveLength(1); expect(f.get(GUEST_THREAD_STATIC_TLS + 4)).toBe(0); f.shim.dispose();
  });
  it('allocates separate vectors, original templates, zero-fill/alignment and unchanged process indices', () => {
    const f = setup(); f.ready(); const main = f.get(GUEST_THREAD_STATIC_TLS);
    for (const module of f.shim.modules()) f.put(f.get(main + module.staticTls!.index * 4), 0xdeadbeef);
    const a = f.create(), b = f.create(); expect(a).not.toBe(b);
    const vectors = [main, f.get(GUEST_THREAD_STATIC_TLS + 4), f.get(GUEST_THREAD_STATIC_TLS + 8)];
    expect(new Set(vectors).size).toBe(3);
    for (const module of f.shim.modules()) {
      const tls = module.staticTls!; expect(f.get(module.base + 0x2180)).toBe(tls.index);
      for (const vector of vectors.slice(1)) {
        const pointer = f.get(vector + tls.index * 4); expect(pointer % tls.alignment).toBe(0);
        expect(f.get(pointer)).toBe(17); expect([...f.bytes.slice(pointer + 1, pointer + 16)]).toEqual(new Array(15).fill(0));
      }
    }
    expect(f.get(GUEST_THREAD_DLL_STATE + 4)).toBe(1); expect(f.get(GUEST_THREAD_RUN_STATES + 4)).toBe(0);
    const context = f.get(GUEST_THREAD_CONTEXT_ESPS + 4); expect(f.get(context + 28)).toBe(0x401800);
    expect(f.get(context + 44)).toBe(101); f.shim.dispose();
  });
  it('retains collision-safe heap backing for user stacks and static TLS around VirtualAlloc reservations', () => {
    const f = setup(); f.ready(); expect(f.api('VirtualAlloc', [0x700000, 65536, 0x3000, 4]).result.eax).toBe(0x700000);
    f.bytes.fill(0xab, 0x700000, 0x710000); f.create();
    const bottom = f.get(GUEST_THREAD_CONTEXT_STACK_BOTTOM + 4), top = f.get(GUEST_THREAD_CONTEXT_STACK_TOP + 4), tls = f.get(GUEST_THREAD_STATIC_TLS + 4);
    expect(bottom).toBeGreaterThanOrEqual(0x710000); expect(top - bottom).toBe(65536); expect(tls).toBeGreaterThanOrEqual(top);
    expect(f.api('VirtualAlloc', [bottom, 4096, 0x3000, 4]).result.eax).toBe(0);
    expect(f.api('VirtualAlloc', [tls, 4096, 0x3000, 4]).result.eax).toBe(0);
    expect([...f.bytes.slice(0x700000, 0x710000)]).toEqual(new Array(65536).fill(0xab)); f.shim.dispose();
  });
  it('counts suspension and never signals a join before guest detach completion', () => {
    const f = setup(); f.ready(); const handle = f.create();
    expect(f.api('SuspendThread', [handle]).result.eax).toBe(1);
    expect(f.api('ResumeThread', [handle]).result.eax).toBe(2); expect(f.get(GUEST_THREAD_RUN_STATES + 4)).toBe(0);
    expect(f.api('ResumeThread', [handle]).result.eax).toBe(1); expect(f.get(GUEST_THREAD_RUN_STATES + 4)).toBe(1);
    // Model only CPU completion markers here; the browser tests execute those instructions for real.
    f.put(HYPERCALL_THREAD_CURRENT, 1); f.put(GUEST_THREAD_DLL_STATE + 4, 2);
    const exit = f.api('ExitThread', [77]); expect(exit.result.threadExit).toBeUndefined();
    expect(f.get(GUEST_THREAD_DLL_STATE + 4)).toBe(3); expect(f.shim.threads()[1]!.terminated).toBe(false);
    expect(() => f.api('ExitThread', [88])).toThrow(/during native DLL/);
    f.put(HYPERCALL_THREAD_CURRENT, 0); expect(f.api('WaitForSingleObject', [handle, 0]).result.eax).toBe(258);
    f.put(HYPERCALL_THREAD_CURRENT, 1); f.put(GUEST_THREAD_DLL_STATE + 4, 4);
    const completed = f.api('ExitThread', [0]); expect(completed.result).toEqual({ eax: 77, threadExit: true });
    f.shim.prepareGuestThreadReturn(completed.call, completed.result);
    expect(() => f.api('ExitThread', [0])).toThrow(/inactive/);
    f.put(HYPERCALL_THREAD_CURRENT, 0); expect(f.api('WaitForSingleObject', [handle, 0]).result.eax).toBe(0); f.shim.dispose();
  });
  it('does not reclaim live/active TLS and makes repeated cleanup plus ID reuse safe', () => {
    const f = setup(); f.ready(); const handle = f.create(), thread = f.shim.threads()[1]!, base = thread.staticTlsBase!;
    f.api('CloseHandle', [handle]); f.shim.release(); expect(thread.staticTlsBase).toBe(base);
    thread.terminated = true; f.put(HYPERCALL_THREAD_CURRENT, 1); f.shim.release(); expect(thread.staticTlsBase).toBe(base);
    f.put(HYPERCALL_THREAD_CURRENT, 0); f.shim.release(); f.shim.release(); expect(f.get(GUEST_THREAD_STATIC_TLS + 4)).toBe(0);
    const replacement = f.create(); expect(replacement).not.toBe(handle); expect(f.shim.threads()[1]!.id).toBe(1);
    const vector = f.get(GUEST_THREAD_STATIC_TLS + 4); expect(f.get(f.get(vector))).toBe(17); f.shim.dispose();
  });
  it('separates dynamic fast and expansion TLS values, frees/reuses slots and clears old generations', () => {
    const f = setup(false); for (let i = 0; i <= 64; i++) expect(f.api('TlsAlloc').result.eax).toBe(i);
    f.api('TlsSetValue', [0, 10]); f.api('TlsSetValue', [64, 20]); const handle = f.create();
    f.put(HYPERCALL_THREAD_CURRENT, 1); expect(f.api('TlsGetValue', [0]).result.eax).toBe(0); expect(f.api('TlsGetValue', [64]).result.eax).toBe(0);
    f.api('TlsSetValue', [0, 30]); f.api('TlsSetValue', [64, 40]); f.put(HYPERCALL_THREAD_CURRENT, 0);
    expect(f.api('TlsGetValue', [0]).result.eax).toBe(10); expect(f.api('TlsGetValue', [64]).result.eax).toBe(20);
    expect(f.api('TlsFree', [0]).result.eax).toBe(1); expect(f.api('TlsGetValue', [0]).result.eax).toBe(0);
    expect(f.api('TlsAlloc').result.eax).toBe(0); expect(f.get(FAST_TLS_TABLE + 256)).toBe(0);
    expect(f.api('TlsSetValue', [1088, 1]).result.eax).toBe(0); expect(handle).toBeGreaterThan(0); f.shim.dispose();
  });
  it('fails DisableThreadLibraryCalls for static TLS and invalid handles, permits genuine non-TLS modules', () => {
    const f = setup(); f.ready();
    for (const module of f.shim.modules()) expect(f.api('DisableThreadLibraryCalls', [module.base]).result.eax).toBe(0);
    expect(f.api('DisableThreadLibraryCalls', [0x400000]).result.eax).toBe(0);
    f.shim.dispose();
    const g = setup(true, true); g.ready(); const module = g.shim.modules().find((m) => m.name === 'a.dll')!;
    expect(module.staticTls).toBeUndefined();
    expect(g.api('DisableThreadLibraryCalls', [module.base]).result.eax).toBe(1); expect(g.get(module.notificationsDisabled)).toBe(1); g.shim.dispose();
  });
  it('explicitly refuses forced thread termination and post-disposal creation', () => {
    const f = setup(); f.ready(); expect(() => f.api('TerminateThread', [f.create(), 1])).toThrow(/unsupported/);
    f.shim.dispose(); expect(() => f.create()).toThrow(/after disposal/);
  });
  it('keeps incomplete/failed initialization and reentrant loader ExitThread as explicit boundaries', () => {
    const f = setup(); f.put(GUEST_THREAD_TLS_ABI, 1);
    expect(() => f.create()).toThrow(/initialization incomplete/);
    f.put(GUEST_DLL_LOADER_OWNER, 1); // A queued child is allowed while main really owns initialization.
    expect(f.create()).toBeGreaterThan(0); expect(f.get(GUEST_THREAD_DLL_STATE + 4)).toBe(1);
    expect(() => f.api('ExitThread', [0])).toThrow(/during native DLL/);
    f.put(f.shim.modules()[0]!.initializationState, 3);
    expect(() => f.create()).toThrow(/initialization failed/); f.shim.dispose();
  });
  it('rejects dynamic new module loading after threads exist without changing module indices', () => {
    const f = setup(); f.ready(); f.create(); const before = f.shim.modules().map((m) => m.staticTls?.index);
    const pointer = 0x6ff100; f.bytes.set(new TextEncoder().encode('c.dll\0'), pointer);
    expect(() => f.api('LoadLibraryA', [pointer])).toThrow(/after thread creation is unsupported/);
    expect(f.shim.modules().map((m) => m.staticTls?.index)).toEqual(before); f.shim.dispose();
  });
  it('uses only guest completion words for dynamic DLL initialized state, never eager host success', () => {
    const f = setup(); f.ready(); const pointer = 0x6ff100;
    f.bytes.set(new TextEncoder().encode('d.dll\0'), pointer); f.put(0x6ff000, 0x401100);
    expect(f.api('LoadLibraryA', [pointer]).result.eax).toBe(0); // Pending guest initializer, not a successful HMODULE.
    const module = f.shim.modules().find((m) => m.name === 'd.dll')!;
    expect(module.initializationScheduled).toBe(true); expect(f.get(module.initializationState)).toBe(0);
    expect(module.initialized).toBe(false); expect(Object.getOwnPropertyDescriptor(module, 'initialized')?.set).toBeUndefined();
    expect(f.get(0x6ff000)).not.toBe(0x401100); expect(f.get(0x402100)).toBe(0);
    expect(() => f.api('LoadLibraryA', [pointer])).toThrow(/d.dll.*state 0/);
    expect(() => f.create()).toThrow(/initialization incomplete: d.dll/);
    // State-machine unit only; Chromium separately executes DllMain and these guest stores.
    f.put(module.initializationState, 2); expect(module.initialized).toBe(true);
    f.put(0x6ff000, 0x401100); expect(f.api('LoadLibraryA', [pointer]).result.eax).toBe(module.base);
    expect(f.get(0x6ff000)).toBe(0x401100); expect(f.create()).toBeGreaterThan(0);
    f.put(module.initializationState, 3); expect(module.initialized).toBe(false);
    expect(() => f.api('LoadLibraryA', [pointer])).toThrow(/d.dll.*state 3/); f.shim.dispose();
  });
  it('rejects reentrant dynamic initialization and names every unscheduled module rather than excluding it', () => {
    const f = setup(); f.ready(); const pointer = 0x6ff100;
    f.bytes.set(new TextEncoder().encode('d.dll\0'), pointer); f.put(GUEST_DLL_LOADER_OWNER, 1);
    expect(() => f.api('LoadLibraryA', [pointer])).toThrow(/Reentrant dynamic.*d.dll/);
    f.put(GUEST_DLL_LOADER_OWNER, 0); expect(() => f.create()).toThrow(/scheduled guest initialization: d.dll \(state 0\)/);
    expect(f.shim.modules().find((m) => m.name === 'd.dll')?.initialized).toBe(false); f.shim.dispose();
  });
  it('keeps dynamic TLS and native dependency expansion unsupported even before any thread', () => {
    const f = setup(false), pointer = 0x6ff100;
    for (const name of ['a.dll', 'b.dll']) {
      f.bytes.set(new TextEncoder().encode(`${name}\0`), pointer);
      expect(() => f.api('LoadLibraryA', [pointer])).toThrow(/Dynamic native DLL TLS\/dependency initialization unsupported/);
    }
    expect(f.shim.modules()).toHaveLength(0); f.shim.dispose();
  });
  it('rejects absent TLS index and invalid original template before a thread can run', () => {
    for (const kind of ['index', 'template']) {
      const f = setup(false), pe = f.fixture.b, view = new DataView(pe.exe.buffer);
      view.setUint32(rawOffset(pe, kind === 'index' ? 0x2108 : 0x2100), kind === 'index' ? 0 : 0x1009000, true);
      f.shim.mountFile('b.dll', pe.exe);
      expect(() => f.shim.linkStaticGuestDllsBeforeEntry(['A.DLL'], 0x401000, [])).toThrow(/TLS/); f.shim.dispose();
    }
  });
});
