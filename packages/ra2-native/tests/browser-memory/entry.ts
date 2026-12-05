// SPDX-License-Identifier: GPL-3.0-or-later
import { VmCore, type VmAudioSink } from '../../src/upstream/adapter/vmCore';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import { MemoryGameFileProvider } from '../../src/upstream/resources/providers/memory';
import type { GameSource } from '../../src/upstream/games/source';
import type { VmStatus } from '../../src/upstream/app/session/runtimeEvents';
import { V86 } from '../../src/vendor/v86-browser.mjs';
import { ABI, buildMemoryFixture, LOG } from './fixture';
const check = (condition: unknown, detail: string) => { if (!condition) throw new Error(detail); };
export async function runMemoryCase(fastFileRead: boolean) {
  check(typeof document === 'object' && typeof (globalThis as { process?: unknown }).process === 'undefined', 'Real browser required');
  const fixture = buildMemoryFixture(), statuses: VmStatus[] = [], calls: string[] = [];
  const source: GameSource = { executableBytes: fixture.built.exe,
    files: new MemoryGameFileProvider(new Map(), true, 'Authored synthetic memory PE only'), game: {
      id: 'ra2', title: 'Synthetic memory APIs — NOT RA2', folder: 'synthetic-memory', executable: 'memory.exe', abi: ABI,
      argBytes(dll, name) { const value = ABI[`${dll}!${name}`]; if (value === undefined) throw new Error(`Unknown synthetic import ${dll}!${name}`); return value; },
      shimProfile: {}, runtimeHooks: undefined, preloadFiles: [], guestMemoryBytes: 32 * 1024 * 1024,
      stackTop: 0x700000, heapBase: 0x700000, arenaTop: 0xe00000, driveTypes: { C: 3 },
    } };
  const unexpectedAudio = () => { throw new Error('Unexpected memory-only fixture audio'); };
  let audioDestroyed = false;
  const audio: VmAudioSink = {
    createBuffer: unexpectedAudio, duplicateBuffer: unexpectedAudio, setFormat: unexpectedAudio, writeBuffer: unexpectedAudio,
    play: unexpectedAudio, stop: unexpectedAudio, setCurrentPosition: unexpectedAudio, setVolume: unexpectedAudio,
    setPan: unexpectedAudio, setFrequency: unexpectedAudio, getState: unexpectedAudio, releaseBuffer: unexpectedAudio,
    setMasterVolume: unexpectedAudio, stopAll() {}, async setPresentationPaused() {}, async destroy() { audioDestroyed = true; },
  };
  let emulator: V86 | undefined, exitCode: number | undefined, assertions = 0;
  let settle!: (status: VmStatus) => void;
  const terminal = new Promise<VmStatus>((resolve) => { settle = resolve; });
  const platform = createRa2VmPlatform({ wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', fastFileRead, audio,
    async fetchBytes(url) { const response = await fetch(url); check(response.ok, 'Firmware fetch failed'); return new Uint8Array(await response.arrayBuffer()); },
    scheduleFrame(emit) { emit(); } });
  platform.createEmulator = (options) => (emulator = new V86(options));
  const core = new VmCore({ onStatus(status) {
    statuses.push({ ...status });
    if (['error', 'blocked', 'exited'].includes(status.phase)) {
      if (emulator?.initState === 'ready') assertions = new DataView(emulator.read_memory(LOG, 4).slice().buffer).getUint32(0, true);
      settle(status);
    }
  }, onCall(call) { calls.push(call.imported.key); if (call.imported.name === 'ExitProcess') exitCode = call.args[0]; },
    onFrame() { throw new Error('Unexpected frame in memory-only fixture'); } }, source, platform);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await core.start();
    const status = await Promise.race([terminal, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Memory fixture exceeded 15 seconds')), 15000);
    })]);
    check(status.phase === 'exited' && exitCode === 0, `Guest assertion ${exitCode}: ${JSON.stringify(status)}`);
    check(assertions === fixture.assertions, `Guest completed ${assertions}/${fixture.assertions} assertions`);
    for (const key of Object.keys(ABI)) {
      if (fastFileRead && key === 'KERNEL32.DLL!GetLastError') {
        check(!calls.includes(key), 'Fast GetLastError must execute in the guest stub; guest assertions still verify its result');
      } else check(calls.includes(key), `Missing guest API ${key}`);
    }
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', fixture.built.exe.slice().buffer))].map((b) => b.toString(16).padStart(2, '0')).join('');
    return { name: `Synthetic memory PE (${fastFileRead ? 'fast' : 'slow'} stubs)`, passed: true, fastFileRead, exitCode,
      assertions, calls, statuses, fixtureSha256: hash, fixtureBytes: fixture.built.exe.length,
      limits: 'Finite logical allocation/protection metadata; no hardware page faults/guard/stack growth; NOT original RA2 gameplay' };
  } finally { if (timer) clearTimeout(timer); await core.destroy(); check(audioDestroyed, 'Owned audio sink not destroyed'); }
}
