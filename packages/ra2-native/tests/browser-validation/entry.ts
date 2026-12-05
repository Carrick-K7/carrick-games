// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetic PE fixture ONLY: this is not the RA2 game image or a gameplay test.
import { VmCore, type VmAudioSink } from '../../src/upstream/adapter/vmCore';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import type { SupportedGame } from '../../src/upstream/games/catalog';
import type { GameSource } from '../../src/upstream/games/source';
import type { VmStatus } from '../../src/upstream/app/session/runtimeEvents';
import { MemoryGameFileProvider } from '../../src/upstream/resources/providers/memory';
import { buildFixturePe, FIXTURE_ABI, FIXTURE_MODULE_NAME, FIXTURE_FILE_PATH, FIXTURE_FILE_BYTES } from './fixture/fixtureProgram';

const COMMON_CALLS = [
  'KERNEL32.DLL!GetVersion', 'KERNEL32.DLL!GetCommandLineA', 'KERNEL32.DLL!lstrlenA',
  'KERNEL32.DLL!HeapCreate', 'KERNEL32.DLL!HeapAlloc', 'KERNEL32.DLL!HeapFree',
  'KERNEL32.DLL!VirtualAlloc', 'KERNEL32.DLL!VirtualFree', 'KERNEL32.DLL!_lopen',
  'KERNEL32.DLL!_llseek', 'KERNEL32.DLL!_lclose', 'KERNEL32.DLL!CreateFileA',
  'KERNEL32.DLL!DeleteCriticalSection', 'KERNEL32.DLL!Sleep', 'KERNEL32.DLL!ExitProcess',
  'USER32.DLL!RegisterClassA', 'USER32.DLL!CreateWindowExA', 'USER32.DLL!SendMessageA',
  'USER32.DLL!PostMessageA', 'USER32.DLL!PostQuitMessage', 'USER32.DLL!GetMessageA',
  'USER32.DLL!DispatchMessageA', 'USER32.DLL!DefWindowProcA',
];
const FAST_CALLS = [
  'KERNEL32.DLL!_lread', 'KERNEL32.DLL!InitializeCriticalSection',
  'KERNEL32.DLL!EnterCriticalSection', 'KERNEL32.DLL!LeaveCriticalSection', 'KERNEL32.DLL!GetLastError',
];
function check(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error(`Synthetic fixture assertion failed: ${detail}`);
}
const sha256 = async (bytes: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice().buffer))]
  .map((byte) => byte.toString(16).padStart(2, '0')).join('');

export async function runSyntheticPe(fastFileRead: boolean) {
  check(typeof window === 'object' && typeof document === 'object', 'a browser realm is required');
  const { built, abi } = buildFixturePe();
  const fixtureSha256 = await sha256(built.exe);
  const files = new MemoryGameFileProvider(new Map([[FIXTURE_FILE_PATH, FIXTURE_FILE_BYTES]]), true, 'Synthetic HELLO memory provider');
  // The ra2 discriminator selects the adopted composition contract only. All executable,
  // ABI, memory and compatibility fields below describe the asset-free synthetic fixture.
  const game: SupportedGame = {
    id: 'ra2', title: 'Synthetic PE fixture — NOT Red Alert 2', folder: 'synthetic-fixture',
    executable: FIXTURE_MODULE_NAME, commandLineArguments: '', abi,
    argBytes(dll, name) {
      const value = abi[`${dll.toUpperCase()}!${name}`];
      if (value === undefined) throw new Error(`Unregistered synthetic ABI: ${dll}!${name}`);
      return value;
    },
    shimProfile: {}, runtimeHooks: undefined, preloadFiles: [],
    guestMemoryBytes: 32 * 1024 * 1024, stackTop: 0x0070_0000, heapBase: 0x0070_0000,
    arenaTop: 0x00e0_0000, driveTypes: { C: 3 },
  };
  const source: GameSource = { game, files, executableBytes: built.exe };
  const statuses: VmStatus[] = [];
  const callCounts: Record<string, number> = {};
  let firstCall = '', calls = 0, exitArgument: number | undefined, audioDestroyed = false;
  const unexpectedAudio = (): never => { throw new Error('Synthetic fixture unexpectedly requested audio'); };
  const audio: VmAudioSink = {
    createBuffer: unexpectedAudio, duplicateBuffer: unexpectedAudio, setFormat: unexpectedAudio,
    writeBuffer: unexpectedAudio, play: unexpectedAudio, stop: unexpectedAudio,
    setCurrentPosition: unexpectedAudio, setVolume: unexpectedAudio, setPan: unexpectedAudio,
    setFrequency: unexpectedAudio, getState: unexpectedAudio, releaseBuffer: unexpectedAudio,
    setMasterVolume: unexpectedAudio, stopAll() {}, async destroy() { audioDestroyed = true; },
  };
  let settle!: (status: VmStatus) => void;
  let fail!: (error: Error) => void;
  const completion = new Promise<VmStatus>((resolve, reject) => { settle = resolve; fail = reject; });
  // Observe failures even if startup has not resolved yet.
  void completion.catch(() => {});
  const core = new VmCore({
    onStatus(status) {
      statuses.push({ ...status });
      if (status.phase === 'error' || status.phase === 'blocked') fail(new Error(`Synthetic ${status.phase}: ${status.detail}`));
      if (status.phase === 'exited') settle(status);
    },
    onCall(call, ordinal) {
      calls = ordinal;
      firstCall ||= call.imported.key;
      callCounts[call.imported.key] = (callCounts[call.imported.key] ?? 0) + 1;
      if (call.imported.key === 'KERNEL32.DLL!ExitProcess') exitArgument = call.args[0];
    },
    onBlocked(call) { fail(new Error(`Synthetic blocked: ${call.imported.key}`)); },
    onFrame() { fail(new Error('Unexpected frame in CPU/Win32-only synthetic fixture')); },
  }, source, createRa2VmPlatform({
    wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', fastFileRead, audio,
    async fetchBytes(url) {
      check(url === '/__firmware.bin', 'only the explicitly injected firmware URL is permitted');
      const response = await fetch(url);
      check(response.ok, `firmware HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      check(bytes.length === 65536, 'firmware length');
      check(await sha256(bytes) === '2a20018d4657c06c46cf5e2d28fc574678c03a8ca5262606c42a67a2f7ab7387', 'firmware SHA-256');
      return bytes;
    },
    scheduleFrame(emit) { emit(); },
  }));
  const timeout = setTimeout(() => fail(new Error(`Synthetic fixture timeout; calls=${calls}; last=${JSON.stringify(statuses.at(-1))}`)), 30000);
  const startedAt = performance.now();
  let result;
  try {
    await core.start();
    const status = await completion;
    check(status.phase === 'exited' && /(?:^|\D)code=0$/.test(status.detail), `must exit through ExitProcess(0): ${status.detail}`);
    check(exitArgument === 0 && callCounts['KERNEL32.DLL!ExitProcess'] === 1, 'observed guest ExitProcess(0) call exactly once');
    check(firstCall === 'KERNEL32.DLL!GetVersion', 'first IAT hypercall');
    for (const key of COMMON_CALLS) check((callCounts[key] ?? 0) >= 1, `missing real hypercall ${key}`);
    for (const [key, expected] of [
      ['USER32.DLL!GetMessageA', 4], ['USER32.DLL!DispatchMessageA', 3],
      ['USER32.DLL!PostMessageA', 3], ['USER32.DLL!SendMessageA', 2],
    ] as const) check(callCounts[key] === expected, `${key} must be called ${expected} times`);
    if (fastFileRead) {
      for (const key of FAST_CALLS) check((callCounts[key] ?? 0) === 0, `${key} must complete in guest fast stub`);
    } else {
      check(callCounts['KERNEL32.DLL!_lread'] === 2, 'slow _lread host round trips');
      for (const key of FAST_CALLS.slice(1)) check((callCounts[key] ?? 0) >= 1, `missing slow hypercall ${key}`);
      check(callCounts['KERNEL32.DLL!EnterCriticalSection'] === 2, 'slow recursive enter');
      check(callCounts['KERNEL32.DLL!LeaveCriticalSection'] === 2, 'slow recursive leave');
    }
    for (const key of Object.keys(FIXTURE_ABI)) check((callCounts[key] ?? 0) > 0 || (fastFileRead && FAST_CALLS.includes(key)), `uncovered fixture import ${key}`);
    const diagnostics = await core.getDiagnostics('sample');
    result = {
      name: `Synthetic PE → IAT → Win32 → guest callback (${fastFileRead ? 'fast' : 'slow'} file path)`,
      passed: true, fastFileRead, exitCode: exitArgument, calls, firstCall, callCounts,
      fixtureSha256, fixtureBytes: built.exe.length, importCount: Object.keys(FIXTURE_ABI).length,
      guestMemoryBytes: game.guestMemoryBytes, runtimeHooks: 'undefined', shimProfile: 'empty synthetic profile',
      statuses, diagnostics, elapsedMs: Math.round(performance.now() - startedAt),
    };
  } finally {
    clearTimeout(timeout);
    await core.destroy();
  }
  check(audioDestroyed, 'core destroy must release the injected platform');
  return { ...result, destroyed: true };
}
