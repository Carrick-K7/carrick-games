// SPDX-License-Identifier: GPL-3.0-or-later
import { VmCore, type VmAudioSink } from '../../src/upstream/adapter/vmCore';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import { MemoryGameFileProvider } from '../../src/upstream/resources/providers/memory';
import type { GameSource } from '../../src/upstream/games/source';
import type { VmStatus } from '../../src/upstream/app/session/runtimeEvents';
import type { LoadedGuestDll } from '../../src/upstream/vm86/shim/state';
import { V86 } from '../../src/vendor/v86-browser.mjs';
import { ABI, buildThreadFixture, COUNT, DATA, LOG, type ThreadCase } from './fixture';
function check(condition: unknown, detail: string): asserts condition { if (!condition) throw new Error(detail); }
const delay = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
export async function runThreadCase(mode: ThreadCase) {
  const fixture = buildThreadFixture(mode), statuses: VmStatus[] = [], calls: string[] = [];
  const dynamic = mode.startsWith('dynamic-'), groupSize = dynamic ? 8 : 6;
  let guestDlls: Map<string, LoadedGuestDll> | undefined;
  const nativeMarkers: Array<{ name: string; state: number; initialized: boolean; scheduled: boolean }> = [];
  const latestMarkers = new Map<string, number>();
  const source: GameSource = { executableBytes: fixture.main.exe, files: new MemoryGameFileProvider(fixture.files, true, 'Synthetic TLS only'), game: {
    id: 'ra2', title: 'Synthetic guest thread TLS — NOT RA2', folder: 'thread-tls', executable: 'fixture.exe', abi: {},
    argBytes(dll, name) { if (dll === 'KERNEL32.DLL' && ABI[name] !== undefined) return ABI[name]!; throw new Error(`Fixture ABI missing ${dll}!${name}`); },
    shimProfile: {}, guestMemoryBytes: 32 * 1024 * 1024, stackTop: 0x700000, heapBase: 0x700000, arenaTop: 0xe00000,
  } };
  const unexpected = () => { throw new Error('Unexpected fixture audio'); };
  let audioDestroyed = false;
  const audio: VmAudioSink = { createBuffer: unexpected, duplicateBuffer: unexpected, setFormat: unexpected, writeBuffer: unexpected,
    play: unexpected, stop: unexpected, setCurrentPosition: unexpected, setVolume: unexpected, setPan: unexpected, setFrequency: unexpected,
    getState: unexpected, releaseBuffer: unexpected, setMasterVolume: unexpected, stopAll() {}, async setPresentationPaused() {}, async destroy() { audioDestroyed = true; } };
  let emulator: V86 | undefined, exitCode: number | undefined, logs: number[][] = [];
  const u32 = (address: number) => new DataView(emulator!.read_memory(address, 4).slice().buffer).getUint32(0, true);
  const markers = () => {
    if (emulator?.initState !== 'ready') return;
    for (const name of ['d.dll', 'e.dll']) {
      const module = guestDlls?.get(name); if (!module) continue;
      const state = u32(module.initializationState);
      if (latestMarkers.get(name) === state) continue;
      latestMarkers.set(name, state);
      nativeMarkers.push({ name, state, initialized: module.initialized, scheduled: module.initializationScheduled });
    }
  };
  const sample = () => { if (emulator?.initState === 'ready') logs = Array.from({ length: Math.min(128, u32(COUNT)) }, (_, i) => [0, 4, 8, 12].map((n) => u32(LOG + i * 16 + n))); markers(); };
  let settle!: (status: VmStatus) => void;
  const terminal = new Promise<VmStatus>((resolve) => { settle = resolve; });
  const platform = createRa2VmPlatform({ wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', fastFileRead: mode === 'fast' || mode === 'dynamic-fast', audio,
    async fetchBytes(url) { const response = await fetch(url); check(response.ok, 'Firmware fetch failed'); return new Uint8Array(await response.arrayBuffer()); },
    scheduleFrame(emit) { emit(); } });
  platform.createEmulator = (options) => (emulator = new V86(options));
  const createShim = platform.createShim;
  platform.createShim = (...args) => {
    const shim = createShim(...args);
    guestDlls = (shim as unknown as { loadedGuestDlls: Map<string, LoadedGuestDll> }).loadedGuestDlls;
    return shim;
  };
  const core = new VmCore({ onStatus(status) { statuses.push({ ...status }); if (['error', 'blocked', 'exited'].includes(status.phase)) { sample(); settle(status); } },
    onCall(call) { markers(); calls.push(call.imported.key); if (call.imported.name === 'ExitProcess') exitCode = call.args[0]; },
    onFrame() { throw new Error('Unexpected native frame in synthetic TLS test'); } }, source, platform);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const started = performance.now();
  try {
    let failure: unknown;
    try { await core.start(); } catch (error) { failure = error; }
    if (mode === 'pause-destroy') {
      const deadline = performance.now() + 10000;
      while (emulator?.initState !== 'ready' || u32(DATA + 0x40) !== 1) {
        check(performance.now() < deadline && !statuses.some((s) => ['error', 'blocked'].includes(s.phase)), `Suspended setup failed: ${JSON.stringify(statuses)}`);
        await delay(5);
      }
      await core.setPresentationPaused(true); sample(); const before = JSON.stringify(logs), beforeCalls = calls.length;
      await delay(50); sample(); check(JSON.stringify(logs) === before && calls.length === beforeCalls, 'Paused native callbacks advanced');
      const resume = core.setPresentationPaused(false); const destroy = core.destroy();
      const transitions = await Promise.allSettled([resume, destroy]);
      check(transitions[1]!.status === 'fulfilled', 'Destroy must acknowledge cleanup');
      const destroyedCalls = calls.length;
      const late = await Promise.allSettled([core.setPresentationPaused(false)]);
      check(late[0]!.status === 'rejected', 'Destroyed core must reject a late resume');
      await delay(50);
      check(calls.length === destroyedCalls, 'Late resume resurrected destroyed thread callbacks');
      check(logs.length === 6, 'Suspended threads must not receive attach/detach on host destroy');
      return { name: 'Native thread TLS pause/destroy', passed: true, mode, statuses, logs, calls: calls.length, noLateCallbacks: true };
    }
    const status = failure ? statuses[statuses.length - 1]! : await Promise.race([terminal, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Thread TLS timeout: ${mode}; ${JSON.stringify(statuses)}; last calls ${calls.slice(-12)}`)), 20000);
    })]); sample();
    if (mode === 'fast' || mode === 'slow' || mode === 'dynamic-fast' || mode === 'dynamic-slow') {
      check(status.phase === 'exited' && exitCode === 0, `Expected ExitProcess(0), got ${JSON.stringify(status)} logs=${JSON.stringify(logs)} last=${calls.slice(-20)}`);
      check(logs.length === groupSize * 7, `Expected ${groupSize * 7} real original callouts, got ${logs.length}`);
      check(JSON.stringify(logs.slice(0, 6).map((r) => r.slice(0, 3))) === JSON.stringify([11,12,13,21,22,23].map((tag) => [tag, 1, 1])), 'Dependency-first PROCESS_ATTACH order');
      if (dynamic) {
        check(JSON.stringify(logs.slice(6, 8).map((r) => r.slice(0, 3))) === JSON.stringify([[31,1,1],[41,1,1]]), 'Pre-thread dynamic DLLs attach exactly once in load order');
        for (const name of ['d.dll', 'e.dll']) {
          check(nativeMarkers.some((m) => m.name === name && m.state === 1 && !m.initialized && m.scheduled), 'No eager host initialized=true during original dynamic DllMain');
          check(nativeMarkers.some((m) => m.name === name && m.state === 2 && m.initialized && m.scheduled), 'Original guest return must publish attached state');
        }
      }
      const remaining = logs.slice(groupSize);
      for (let at = 0; at < remaining.length; at += groupSize) {
        const group = remaining.slice(at, at + groupSize), reason = group[0]![1]!, tid = group[0]![2]!, vector = group[0]![3]!;
        check(JSON.stringify(group.map((r) => r[0])) === JSON.stringify(reason === 2 ? [11,12,13,21,22,23, ...(dynamic ? [31,41] : [])] : [...(dynamic ? [41,31] : []),21,22,23,11,12,13]), 'Serialized dependency attach/reverse detach order');
        check(group.every((r) => r[1] === reason && r[2] === tid && r[3] === vector), 'Notification must keep actual thread/vector identity');
        check(tid !== 1 && vector !== logs[0]![3], 'Child callouts may not use main TLS/context');
      }
      const initialAttach = remaining.filter((r) => r[0] === 11 && r[1] === 2);
      check(initialAttach.length === 3 && initialAttach[0]![2] !== initialAttach[1]![2] && initialAttach[0]![3] !== initialAttach[1]![3], 'Two live independent child TLS vectors');
      check(initialAttach.slice(0, 2).some((r) => r[2] === initialAttach[2]![2]), 'Exited ID must be recycled with fresh template data');
      check(calls.filter((name) => name === 'KERNEL32.DLL!ExitThread').length === 6, 'Three detach requests and three guest-completed exit signals');
      return { name: `Native thread TLS ${mode}`, passed: true, mode, status, logs, nativeMarkers, exitCode, hostCalls: calls.length,
        dynamicTlsGetHostCalls: calls.filter((name) => name.endsWith('TlsGetValue')).length, elapsedMs: Math.round(performance.now() - started) };
    }
    const expected = mode === 'false' || mode === 'dynamic-false' ? /CPU 异常 #6/ : mode === 'missing' ? /Required native DLL is missing/ : /TLS template/;
    check(status.phase === 'error' && expected.test(status.detail), `Expected ${expected}: ${JSON.stringify(status)}`);
    check(exitCode === undefined, 'Invalid DLL must not enter main');
    if (mode === 'false') check(JSON.stringify(logs.map((r) => r.slice(0, 3))) === JSON.stringify([
      ...[11,12,13,21,22,23].map((tag) => [tag,1,1]), ...[21,22,23,11,12,13].map((tag) => [tag,0,1]),
    ]), `Failed PROCESS_ATTACH must execute genuine reverse cleanup: ${JSON.stringify(logs)}`);
    else if (mode === 'dynamic-false') {
      check(JSON.stringify(logs.map((r) => r.slice(0, 3))) === JSON.stringify([
        ...[11,12,13,21,22,23].map((tag) => [tag,1,1]), [31,1,1], [31,0,1],
      ]), 'Failed dynamic DllMain must really detach only the failing module');
      check(nativeMarkers.some((m) => m.name === 'd.dll' && m.state === 3 && !m.initialized), 'Failed guest state must remain quarantined, never attached');
      check(u32(DATA + 0x50) === 0, 'Failed LoadLibrary cannot return a fake HMODULE to its caller');
    } else check(logs.length === 0, 'Preflight failure must execute no native callouts');
    return { name: `Native thread TLS ${mode}`, passed: true, mode, status, logs, nativeMarkers, elapsedMs: Math.round(performance.now() - started) };
  } finally { if (timer) clearTimeout(timer); await core.destroy(); check(audioDestroyed, 'Audio teardown missing'); }
}
