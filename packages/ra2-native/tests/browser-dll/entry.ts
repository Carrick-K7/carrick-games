// SPDX-License-Identifier: GPL-3.0-or-later
import { VmCore, type VmAudioSink } from '../../src/upstream/adapter/vmCore';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import { MemoryGameFileProvider } from '../../src/upstream/resources/providers/memory';
import type { GameSource } from '../../src/upstream/games/source';
import type { VmStatus } from '../../src/upstream/app/session/runtimeEvents';
import { V86 } from '../../src/vendor/v86-browser.mjs';
import { buildDllFixture, LOG, THREAD_STARTED, type DllCase } from './fixture';
import { GUEST_THREAD_DLL_STATE, GUEST_THREAD_STATIC_TLS, GUEST_THREAD_TLS_ABI, HYPERCALL_THREAD_COUNT } from '../../src/upstream/vm86/pe';
function check(condition: unknown, detail: string): asserts condition { if (!condition) throw new Error(detail); }
export async function runDllCase(mode: DllCase) {
  const fixture = buildDllFixture(mode), statuses: VmStatus[] = [], calls: string[] = [], reads: string[] = [];
  const files = new MemoryGameFileProvider(fixture.files, true, 'Authored synthetic DLLs only');
  const read = files.read.bind(files);
  files.read = async (path) => { reads.push(path.toLowerCase()); return read(path); };
  const source: GameSource = { executableBytes: fixture.main.exe, files, game: {
    id: 'ra2', title: 'Synthetic native DLL loader — NOT RA2', folder: 'synthetic-dll', executable: 'fixture.exe',
    abi: { 'KERNEL32.DLL!ExitProcess': 4, 'KERNEL32.DLL!CreateThread': 24 },
    argBytes(dll, name) {
      if (dll === 'KERNEL32.DLL' && name === 'ExitProcess') return 4;
      if (dll === 'KERNEL32.DLL' && name === 'CreateThread') return 24;
      if (dll === 'KERNEL32.DLL' && name === 'TlsAlloc') return 0;
      if (dll === 'KERNEL32.DLL' && name === 'TlsSetValue') return 8;
      if (dll === 'KERNEL32.DLL' && name === 'TlsGetValue') return 4;
      throw new Error(`Fixture has no host ABI for ${dll}!${name}`);
    }, shimProfile: {}, runtimeHooks: undefined, preloadFiles: mode === 'preload' ? [{ path: 'A.DLL', linkBeforeEntry: true }] : [],
    guestMemoryBytes: 32 * 1024 * 1024, stackTop: 0x700000, heapBase: 0x700000, arenaTop: 0xe00000, driveTypes: { C: 3 },
  } };
  const unexpectedAudio = () => { throw new Error('Unexpected synthetic DLL audio'); };
  let audioDestroyed = false;
  const audio: VmAudioSink = {
    createBuffer: unexpectedAudio, duplicateBuffer: unexpectedAudio, setFormat: unexpectedAudio, writeBuffer: unexpectedAudio,
    play: unexpectedAudio, stop: unexpectedAudio, setCurrentPosition: unexpectedAudio, setVolume: unexpectedAudio,
    setPan: unexpectedAudio, setFrequency: unexpectedAudio, getState: unexpectedAudio, releaseBuffer: unexpectedAudio,
    setMasterVolume: unexpectedAudio, stopAll() {}, async setPresentationPaused() {}, async destroy() { audioDestroyed = true; },
  };
  let emulator: V86 | undefined, exitCode: number | undefined, log = 0, nativeReads: number[] = [];
  const u32 = (address: number) => new DataView(emulator!.read_memory(address, 4).slice().buffer).getUint32(0, true);
  const sample = () => { if (emulator?.initState === 'ready') { log = u32(LOG); nativeReads = [u32(0x1002180), u32(0x1012180), u32(0x7002c)]; } };
  let settle!: (status: VmStatus) => void;
  const terminal = new Promise<VmStatus>((resolve) => { settle = resolve; });
  const platform = createRa2VmPlatform({ wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', fastFileRead: false, audio,
    async fetchBytes(url) { const response = await fetch(url); check(response.ok, 'firmware fetch failed'); return new Uint8Array(await response.arrayBuffer()); },
    scheduleFrame(emit) { emit(); } });
  platform.createEmulator = (options) => (emulator = new V86(options));
  const core = new VmCore({ onStatus(status) {
    statuses.push({ ...status });
    if (['error', 'blocked', 'exited'].includes(status.phase)) { sample(); settle(status); }
  }, onCall(call) { calls.push(call.imported.key); if (call.imported.name === 'ExitProcess') exitCode = call.args[0]; },
    onFrame() { throw new Error('Unexpected frame in DLL-only fixture'); } }, source, platform);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const started = performance.now();
  try {
    let failure: unknown;
    try { await core.start(); } catch (error) { failure = error; }
    const status = failure ? statuses[statuses.length - 1]! : await Promise.race([terminal, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`DLL fixture timeout: ${mode}`)), 15000);
    })]);
    sample();
    const threadGateEvidence = mode === 'thread' && emulator?.initState === 'ready' ? {
      firmwareAbi: u32(GUEST_THREAD_TLS_ABI), threadCount: u32(HYPERCALL_THREAD_COUNT),
      threadStarted: u32(THREAD_STARTED), childDllState: u32(GUEST_THREAD_DLL_STATE + 4),
      childTlsVector: u32(GUEST_THREAD_STATIC_TLS + 4),
    } : undefined;
    if (['graph', 'shared', 'preload', 'zero-entry', 'tls-dynamic'].includes(mode)) {
      check(status.phase === 'exited' && exitCode === 0, `Expected real ExitProcess(0): ${JSON.stringify(status)}`);
      check(log === (mode === 'zero-entry' ? 134 : 1234), `TLS/B/A/main guest order: ${log}`);
      check(nativeReads[1] === (mode === 'zero-entry' ? 0 : 42) && nativeReads[0] === 0, 'B relocation must preserve A and reach its own data');
      check(reads.filter((name) => name === 'a.dll').length === 1 && reads.filter((name) => name === 'b.dll').length === 1, 'Graph nodes read once');
    } else {
      const expected: Partial<Record<DllCase, RegExp>> = {
        missing: /Required native DLL is missing.*b\.dll/i, ordinal: /Missing native DLL export.*A\.DLL!ord99/,
        false: /CPU 异常 #6/, cycle: /dependency cycle unsupported/, 'tls-invalid': /Invalid native DLL TLS callback/,
        'reloc-missing': /address conflict without valid relocations/,
        thread: /Native DLL static TLS: new-thread TLS\/notifications require compatible firmware/,
        'export-hole': /Missing native DLL export.*A\.DLL!ord2/, 'main-tls': /Main executable static TLS initialization is unsupported/,
      };
      check(status.phase === 'error' && expected[mode]!.test(status.detail), `Expected ${expected[mode]}, got ${JSON.stringify(status)}`);
      check(exitCode === undefined, 'Failure must not reach main ExitProcess');
      check(log === (mode === 'false' ? 12 : mode === 'thread' ? 123 : 0), `Unexpected guest execution on failure: ${log}`);
    }
    if (mode === 'thread') {
      check(calls.filter((key) => key === 'KERNEL32.DLL!CreateThread').length === 1, 'Real CreateThread must reach the firmware compatibility gate exactly once');
      check(threadGateEvidence?.firmwareAbi === 0, 'Synthetic guest must remove the firmware ABI marker');
      check(threadGateEvidence.threadCount === 1 && threadGateEvidence.threadStarted === 0,
        'Missing firmware ABI must reject before creating or running a child thread');
      check(threadGateEvidence.childDllState === 0 && threadGateEvidence.childTlsVector === 0,
        'Missing firmware ABI must not allocate child TLS or schedule DLL thread callouts');
    }
    check(!reads.includes('unused.dll'), 'Must not enumerate/execute unrelated directory DLLs');
    check(!calls.some((key) => /^[AB]\.DLL!/.test(key)), 'Native imports must execute guest exports, not host stubs');
    return { name: mode === 'thread' ? 'Native DLL thread rejects missing firmware ABI' : `Native DLL ${mode}`,
      passed: true, mode, statuses, calls, reads, log, exitCode, nativeReads, threadGateEvidence,
      elapsedMs: Math.round(performance.now() - started), scope: 'Synthetic PE32/i386: initial-thread DLL TLS and missing-firmware-ABI rejection; NOT original RA2 or positive thread-TLS coverage' };
  } finally { if (timer) clearTimeout(timer); await core.destroy(); check(audioDestroyed, 'Audio resource not destroyed'); }
}
