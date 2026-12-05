// SPDX-License-Identifier: GPL-3.0-or-later
// Test-only raw-memory access is restricted to the authored fixture and its control page.
import { VmCore, type VmAudioSink } from '../../src/upstream/adapter/vmCore';
import { V86 } from '../../src/vendor/v86-browser.mjs';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import type { SupportedGame } from '../../src/upstream/games/catalog';
import { MemoryGameFileProvider } from '../../src/upstream/resources/providers/memory';
import type { Win32ShimOptions } from '../../src/upstream/vm86/win32';
import type { VmStatus } from '../../src/upstream/app/session/runtimeEvents';
import { ABI, HOT, FIELD, RAM, OLD, NEW, expected, buildInstructionCachePe, type Scenario } from './fixture';

type TestCpu = {
  mem8: Uint8Array;
  jit_clear_cache?: () => void;
  jit_dirty_cache: (start: number, end: number) => void;
  test_hook_did_finalize_wasm?: (bytes: Uint8Array) => void;
};
const check: (value: unknown, detail: string) => asserts value = (value, detail) => {
  if (!value) throw new Error(`Instruction cache fixture: ${detail}`);
};
const sha256 = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b.slice().buffer))]
  .map(v => v.toString(16).padStart(2, '0')).join('');
export async function runInstructionCache(scenario: Scenario) {
  check(typeof window === 'object' && typeof document === 'object', 'real browser required');
  const fixture = buildInstructionCachePe(scenario), want = expected(scenario);
  const game: SupportedGame = {
    id: 'ra2', title: 'Synthetic instruction-cache PE — NOT RA2', folder: 'synthetic-cache',
    executable: 'synthetic-cache.exe', commandLineArguments: '', abi: ABI,
    argBytes(dll, name) { const n = ABI[`${dll.toUpperCase()}!${name}`]; if (n === undefined) throw new Error('Unknown synthetic ABI'); return n; },
    shimProfile: {}, runtimeHooks: undefined, preloadFiles: [], guestMemoryBytes: RAM,
    stackTop: 0x700000, heapBase: 0x700000, arenaTop: 0xe00000, driveTypes: { C: 3 },
  };
  const unexpected = (): never => { throw new Error('Unexpected synthetic audio request'); };
  let audioDestroyed = false, emulator: V86 | undefined, cpu: TestCpu | undefined;
  let compiled = 0, activeFlush = false, clear: (() => void) | undefined;
  let capability: Win32ShimOptions['flushInstructionCache'];
  const nativeCalls: Array<{ kind: string; start?: number; end?: number; returnType: string }> = [];
  const calls: Array<{ key: string; args: number[] }> = [], statuses: VmStatus[] = [];
  const audio: VmAudioSink = { createBuffer: unexpected, duplicateBuffer: unexpected, setFormat: unexpected,
    writeBuffer: unexpected, play: unexpected, stop: unexpected, setCurrentPosition: unexpected,
    setVolume: unexpected, setPan: unexpected, setFrequency: unexpected, getState: unexpected,
    releaseBuffer: unexpected, setMasterVolume: unexpected, stopAll() {}, async destroy() { audioDestroyed = true; } };
  let failure: Error | undefined, exited = false, exitCode: number | undefined;
  const platform = createRa2VmPlatform({
    wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', fastFileRead: false, audio,
    async fetchBytes(url) {
      check(url === '/__firmware.bin', 'only explicit firmware URL allowed');
      const response = await fetch(url); check(response.ok, 'firmware fetch');
      const bytes = new Uint8Array(await response.arrayBuffer());
      check(await sha256(bytes) === '2a20018d4657c06c46cf5e2d28fc574678c03a8ca5262606c42a67a2f7ab7387', 'firmware identity');
      return bytes;
    },
    scheduleFrame(emit) { emit(); },
    createEmulator(options) {
      check(options.disable_jit === false, 'JIT must remain enabled');
      emulator = new V86(options);
      emulator.add_listener('emulator-ready', () => {
        cpu = (emulator as unknown as { v86: { cpu: TestCpu } }).v86.cpu;
        check(typeof cpu.jit_clear_cache === 'function' && typeof cpu.jit_dirty_cache === 'function', 'pinned true cache exports');
        check(cpu.mem8.length === RAM, 'actual physical RAM bound');
        const dirty = cpu.jit_dirty_cache, originalClear = cpu.jit_clear_cache;
        cpu.jit_dirty_cache = function(start, end) {
          const result = dirty.call(this, start, end);
          if (activeFlush) nativeCalls.push({ kind: 'dirty', start, end, returnType: typeof result });
          return result;
        };
        clear = function(this: TestCpu) {
          const result = originalClear.call(this);
          if (activeFlush) nativeCalls.push({ kind: 'clear', returnType: typeof result });
          return result;
        };
        cpu.jit_clear_cache = scenario === 'missing-capability' ? undefined : clear;
        cpu.test_hook_did_finalize_wasm = () => { compiled++; };
      });
      return emulator;
    },
  });
  const createShim = platform.createShim;
  platform.createShim = (memory, options, hooks) => {
    check(options, 'VmCore supplies explicit shim options');
    capability = options.flushInstructionCache;
    check(cpu, 'CPU initialized before shim creation');
    if (scenario === 'missing-capability') {
      check(capability === undefined, 'VmCore must not inject success for an incomplete pinned capability');
      cpu.jit_clear_cache = clear; // Restore internal CPU operation; the shim still has no capability.
    } else {
      check(typeof capability === 'function', 'real VmCore capability injected after ready');
      for (const range of [{ start: -1, end: 1 }, { start: RAM, end: RAM }, { start: 10, end: 9 },
        { start: 1, end: RAM + 1 }, { start: 1, end: 0x100000000 }, { start: 1.5, end: 2 }])
        check(capability(range) === false, 'adapter range guard independently rejects invalid host input');
    }
    return createShim(memory, { ...options, flushInstructionCache: capability ? (range) => {
      activeFlush = true;
      try { return capability!(range); } finally { activeFlush = false; }
    } : undefined }, hooks);
  };
  const core = new VmCore({
    onStatus(status) { statuses.push({ ...status }); if (status.phase === 'error' || status.phase === 'blocked') failure = new Error(status.detail);
      if (status.phase === 'exited') exited = true; },
    onCall(call) { calls.push({ key: call.imported.key, args: [...call.args] });
      if (call.imported.name === 'ExitProcess') exitCode = call.args[0]; },
    onBlocked(call) { failure = new Error(`Blocked ${call.imported.key}`); },
  }, { game, files: new MemoryGameFileProvider(new Map(), true, 'Synthetic cache fixture only'), executableBytes: fixture.built.exe }, platform);
  const wait = async (predicate: () => boolean, detail: string) => {
    const start = performance.now();
    while (!predicate()) {
      if (failure) throw failure;
      if (performance.now() - start > 15000) throw new Error(`${detail} timed out: compiled=${compiled}, statuses=${JSON.stringify(statuses)}, calls=${JSON.stringify(calls)}`);
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  };
  let result;
  try {
    await core.start(); check(cpu && emulator, 'real CPU ready');
    const memory = new DataView(cpu.mem8.buffer, cpu.mem8.byteOffset, cpu.mem8.byteLength);
    const read = (p: number) => memory.getUint32(p, true);
    const rawControl = (p: number, n: number) => {
      check(p === FIELD.command, 'raw control writes stay on the synthetic control field'); memory.setUint32(p, n, true);
    };
    await wait(() => compiled > 0 && read(FIELD.iterations) >= 500000, 'warm actual JIT');
    check(read(FIELD.value) === OLD && read(FIELD.phase) === 0, 'old code executing before modification');
    const warmIterations = read(FIELD.iterations), compiledBeforePatch = compiled;
    // Deliberate TEST-ONLY bypass of write_memory/write_blob (which already dirties JIT).
    // Without this bypass the test could pass even if FlushInstructionCache were a fake no-op.
    check(memory.getUint32(HOT + 1, true) === OLD, 'only authored immediate is patched');
    memory.setUint32(HOT + 1, NEW, true);
    const modifiedCode = cpu.mem8.slice(HOT, HOT + fixture.hot.length);
    await wait(() => ((read(FIELD.iterations) - warmIterations) >>> 0) >= 500000, 'stale compiled execution after raw patch');
    check(read(FIELD.value) === OLD, 'negative control MUST execute stale JIT despite new bytes');
    const staleIterations = read(FIELD.iterations), staleValue = read(FIELD.value);
    rawControl(FIELD.command, 1);
    await wait(() => read(FIELD.phase) === 2, 'guest actual IAT FlushInstructionCache');
    const afterFlushIterations = read(FIELD.iterations);
    await wait(() => ((read(FIELD.iterations) - afterFlushIterations) >>> 0) >= 500000 && read(FIELD.value) === want.value, 'guest instruction result after Flush');
    check(read(FIELD.before) === OLD, 'guest records stale result before API');
    check(read(FIELD.result) === want.result && read(FIELD.error) === want.error, 'guest BOOL and LastError');
    check(await sha256(cpu.mem8.slice(HOT, HOT + fixture.hot.length)) === await sha256(modifiedCode), 'Flush does not modify synthetic program bytes');
    const flushCalls = calls.filter(c => c.key === 'KERNEL32.DLL!FlushInstructionCache');
    check(flushCalls.length === 1, 'guest executes actual IAT exactly once');
    if (want.result) {
      check(nativeCalls.length === 1, 'one real native cache invalidation');
      check(nativeCalls[0]!.kind === (scenario === 'range' ? 'dirty' : 'clear'), 'bounded dirty or stronger full clear');
      check(nativeCalls[0]!.returnType === 'undefined', 'Rust void return acknowledged, not tested for truthiness');
      if (scenario === 'range') check(nativeCalls[0]!.start === HOT + 1 && nativeCalls[0]!.end === HOT + 5, 'exact exclusive range end');
    } else check(nativeCalls.length === 0, 'rejected API must not invalidate CPU');
    rawControl(FIELD.command, 1);
    await wait(() => exited, 'guest ExitProcess');
    check(exitCode === 0 && read(FIELD.after) === want.value, 'guest post-flush result survives to actual ExitProcess(0)');
    check(!capability || capability(null) === false, 'terminal lifecycle fences retained callback');
    result = { scenario, passed: true, fixtureSha256: await sha256(fixture.built.exe), fixtureBytes: fixture.built.exe.length,
      jitEnabled: true, compiledBeforePatch, warmIterations, staleIterations, staleValue,
      patchedImmediate: memory.getUint32(HOT + 1, true), before: read(FIELD.before), after: read(FIELD.after),
      boolResult: read(FIELD.result), lastError: read(FIELD.error), nativeCalls, calls, statuses, exitCode,
      rawPatch: { syntheticOnly: true, address: HOT + 1, bytes: 4, bypassesAutomaticWriteInvalidation: true },
      terminalCapabilityRejected: true };
  } finally { await core.destroy(); }
  check(audioDestroyed, 'platform cleanup');
  check(!capability || capability(null) === false, 'destroyed lifecycle fences retained callback');
  return { ...result, destroyed: true, destroyedCapabilityRejected: true };
}
