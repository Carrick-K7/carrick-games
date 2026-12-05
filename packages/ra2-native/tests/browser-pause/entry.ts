// SPDX-License-Identifier: GPL-3.0-or-later
// Authored asset-free PE ticker. Real patched v86 execution, NOT Red Alert 2 gameplay.
import { V86 } from '../../src/vendor/v86-browser.mjs';
import { VmCore } from '../../src/upstream/adapter/vmCore';
import { WebAudioPcmSink } from '../../src/upstream/adapter/audio';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import { MemoryGameFileProvider } from '../../src/upstream/resources/providers/memory';
import type { Win32Shim } from '../../src/upstream/games/win32Shim';
import type { SupportedGame } from '../../src/upstream/games/catalog';
import { buildPe32 } from '../browser-validation/fixture/peBuilder';
import workletUrl from '../../src/upstream/adapter/pcmStreamWorklet.js?url';

function check(value: unknown, why: string): asserts value { if (!value) throw new Error(why); }
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const deferred = <T>() => { let resolve!: (value: T) => void; const promise = new Promise<T>((yes) => { resolve = yes; }); return { promise, resolve }; };
async function until(condition: () => boolean, why: string) {
  const deadline = performance.now() + 10000;
  while (!condition()) { if (performance.now() > deadline) throw new Error(`Timeout: ${why}`); await delay(10); }
}
const DATA = 0x402000;
function ticker(withIo: boolean, sleepMs: number) {
  const text = new Uint8Array(0x200), data = new Uint8Array(0x100);
  new DataView(data.buffer).setUint32(8, sleepMs, true);
  data.set(new TextEncoder().encode('held.dat\0'), 32);
  const imports = [{ dll: 'KERNEL32.DLL', names: ['GetTickCount', 'Sleep', '_lopen', '_lclose'] }];
  const build = () => buildPe32({ entryRva: 0x1000, sections: [
    { name: '.text', data: text, characteristics: 0x60000020 },
    { name: '.data', data, characteristics: 0xc0000040 },
  ], imports });
  const layout = build(); let at = 0;
  const emit = (...bytes: number[]) => { text.set(bytes, at); at += bytes.length; };
  const u32 = (value: number) => { new DataView(text.buffer).setUint32(at, value >>> 0, true); at += 4; };
  const api = (name: string) => { emit(0xff, 0x15); u32(layout.iat.get(`KERNEL32.DLL!${name}`)!); };
  if (withIo) {
    emit(0x6a, 0, 0x68); u32(DATA + 32); api('_lopen');
    emit(0x50); api('_lclose');
  }
  const loop = at;
  api('GetTickCount'); emit(0xa3); u32(DATA + 4);
  emit(0xff, 0x05); u32(DATA); // inc [counter]
  emit(0xff, 0x35); u32(DATA + 8); api('Sleep'); // Sleep([delay])
  emit(0xe9); u32(loop - (at + 4));
  return build().exe;
}

async function machine(options: { io?: boolean; sleep?: number; fast?: boolean; prepareHeld?: boolean; wasmHeld?: boolean } = {}) {
  const prepared = deferred<void>(), wasmReady = deferred<void>(), io = deferred<Uint8Array>();
  const fileEntered = deferred<void>();
  const files = new MemoryGameFileProvider(new Map(), true, 'Synthetic pause fixture');
  const originalRead = files.read.bind(files);
  files.read = async (path) => {
    if (path.toLowerCase().endsWith('held.dat')) { fileEntered.resolve(); return io.promise; }
    return originalRead(path);
  };
  const abi: Record<string, number> = { GetTickCount: 0, Sleep: 4, _lopen: 8, _lclose: 4 };
  const game: SupportedGame = {
    id: 'ra2', title: 'Synthetic ticker — NOT RA2', folder: 'synthetic', executable: 'ticker.exe',
    argBytes(_dll, name) { check(name in abi, `Unexpected API ${name}`); return abi[name]; },
    abi: Object.fromEntries(Object.entries(abi).map(([key, value]) => [`KERNEL32.DLL!${key}`, value])),
    shimProfile: {}, runtimeHooks: undefined, preloadFiles: [], guestMemoryBytes: 32 * 1024 * 1024,
    stackTop: 0x700000, heapBase: 0x700000, arenaTop: 0xe00000,
  };
  let emulator!: V86, shim!: Win32Shim, cpuInstances = 0, sleepCalls = 0, calls = 0;
  const errors: string[] = [];
  const audio = new WebAudioPcmSink();
  const platform = createRa2VmPlatform({
    wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', fastFileRead: options.fast ?? false, audio,
    fetchBytes: async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer()), scheduleFrame: (emit) => emit(),
    createEmulator(config) {
      cpuInstances++;
      if (options.wasmHeld) config.wasm_fn = async (imports) => {
        await wasmReady.promise;
        return (await WebAssembly.instantiate(await (await fetch('/__cpu.wasm')).arrayBuffer(), imports)).instance.exports;
      };
      return emulator = new V86(config);
    },
  });
  const createShim = platform.createShim;
  platform.createShim = (memory, config, hooks) => shim = createShim(memory, config, hooks) as Win32Shim;
  if (options.prepareHeld) platform.resourcePolicy = { ...platform.resourcePolicy, async prepareSource(source) { await prepared.promise; return source; } };
  const core = new VmCore({
    onCall(call) { calls++; if (call.imported.name === 'Sleep') sleepCalls++; },
    onStatus(status) { if (['error', 'blocked'].includes(status.phase)) errors.push(status.detail); },
  }, { game, files, executableBytes: ticker(options.io ?? false, options.sleep ?? 30) }, platform);
  const u32 = (at: number) => new DataView(emulator.read_memory(at, 4).slice().buffer).getUint32(0, true);
  const sample = () => ({ counter: u32(DATA), tick: u32(DATA + 4),
    instructions: emulator.get_instruction_counter(), calls,
    clock: shim.dispatch({ imported: { id: 1, dll: 'KERNEL32.DLL', name: 'GetTickCount', key: 'KERNEL32.DLL!GetTickCount', argBytes: 0, slot: 0, stub: 0 }, stack: 0x80000, args: [] })!.eax,
  });
  return { core, audio, sample, prepared, wasmReady, io, fileEntered,
    get emulator() { return emulator; }, get shim() { return shim; }, get cpuInstances() { return cpuInstances; },
    get sleepCalls() { return sleepCalls; }, errors };
}

export async function runTickerPause(fast: boolean) {
  const m = await machine({ fast, sleep: 300 });
  try {
    await m.core.start();
    await until(() => m.sleepCalls >= 1, 'first actual Sleep hypercall');
    await delay(25);
    await m.core.setPresentationPaused(true);
    const before = m.sample();
    check(!m.emulator.is_running(), 'pause acknowledges real stopped CPU');
    const wallStart = performance.now();
    await delay(450);
    await m.core.setPresentationPaused(true);
    check(JSON.stringify(m.sample()) === JSON.stringify(before), 'CPU/instruction counter/ticker/Win32 clock must all freeze across walltime');
    // Released keys must still reach the shim while host-paused.
    m.core.setKeyState(65, true); m.core.setKeyState(65, false); m.core.postMessage(0x101, 65, 0xc0000001);
    const released = m.shim.dispatch({ imported: { id: 1, dll: 'USER32.DLL', name: 'GetAsyncKeyState', key: 'USER32.DLL!GetAsyncKeyState', argBytes: 4, slot: 0, stub: 0 }, stack: 0x80000, args: [65] });
    check(!!released && (released.eax & 0x8000) === 0, 'keyup releases a held guest key even while paused');
    const sameCpu = m.emulator, sameShim = m.shim;
    await m.core.setPresentationPaused(false);
    await delay(100);
    check(m.sample().counter === before.counter, 'paused walltime must not consume remaining Sleep');
    await until(() => m.sample().counter > before.counter, 'same ticker resumes');
    const after = m.sample();
    check(after.clock - before.clock < 450, 'game time excludes the paused 450ms');
    check(m.emulator === sameCpu && m.shim === sameShim && m.cpuInstances === 1, 'no reconstructed world');
    await Promise.all([m.core.setPresentationPaused(true), m.core.setPresentationPaused(false), m.core.setPresentationPaused(true)]);
    check(!m.emulator.is_running(), 'last pause wins an overlapping pause/resume/pause');
    const held = m.sample(); await delay(120);
    check(JSON.stringify(m.sample()) === JSON.stringify(held), 'overlapping transition leaves CPU and gameclock frozen');
    await Promise.all([m.core.setPresentationPaused(false), m.core.setPresentationPaused(false)]);
    await until(() => m.sample().counter > held.counter, 'duplicate resume remains live');
    check(m.errors.length === 0, m.errors.join('\n'));
    return { name: `Actual PE Sleep/ticker repeated pause (${fast ? 'fast' : 'slow'})`, passed: true, before, after, wallMs: performance.now() - wallStart, cpuInstances: m.cpuInstances };
  } finally { await m.core.destroy(); }
}

export async function runHostYieldPause() {
  const m = await machine({ sleep: 0 });
  try {
    await m.core.start();
    await until(() => m.sample().calls >= 260, 'busy guest crosses 128-call MessageChannel yield boundary');
    await m.core.setPresentationPaused(true);
    const before = m.sample(); await delay(150);
    check(JSON.stringify(m.sample()) === JSON.stringify(before), 'queued hostYield and fallback polls cannot run a paused busy CPU');
    await m.core.setPresentationPaused(false);
    await until(() => m.sample().counter > before.counter, 'busy guest resumes');
    await m.core.destroy(); await delay(100);
    check(!m.emulator.is_running() && m.errors.length === 0, 'queued yields do not revive destroyed guest');
    return { name: 'Busy PE MessageChannel hostYield and poll fencing', passed: true, before };
  } finally { await m.core.destroy(); }
}

export async function runPendingIoPause(destroyWhilePending: boolean) {
  const m = await machine({ io: true });
  try {
    await m.core.start(); await m.fileEntered.promise;
    await m.core.setPresentationPaused(true); // must not wait for provider completion
    const before = m.sample();
    check(before.counter === 0 && !m.emulator.is_running(), 'IO is genuinely pending at pause acknowledgement');
    if (destroyWhilePending) {
      await m.core.destroy(); m.io.resolve(new Uint8Array([7]));
      await delay(150);
      await m.core.setPresentationPaused(false).then(() => { throw new Error('destroyed resume unexpectedly succeeded'); }, () => {});
      check(m.cpuInstances === 1, 'late IO cannot create a replacement CPU');
    } else {
      m.io.resolve(new Uint8Array([7])); await delay(160);
      check(JSON.stringify(m.sample()) === JSON.stringify(before), 'late file completion cannot mutate or restart a paused guest');
      check(!m.shim.hasMountedFile('held.dat'), 'IO mount also waits at pause barrier');
      await m.core.setPresentationPaused(false);
      await until(() => m.sample().counter > 0, 'late file returns to existing guest after resume');
      check(m.shim.hasMountedFile('held.dat'), 'real file bytes mounted on resume');
    }
    check(m.errors.length === 0, m.errors.join('\n'));
    return { name: destroyWhilePending ? 'Destroy with unresolved file IO and late completion' : 'Pause with unresolved file IO and gated late completion', passed: true };
  } finally { await m.core.destroy(); }
}

export async function runStartupPause(destroyDuringStart: boolean) {
  const m = await machine({ prepareHeld: true });
  const starting = m.core.start(); void starting.catch(() => {});
  try {
    await m.core.setPresentationPaused(true);
    if (destroyDuringStart) {
      await m.core.destroy(); m.prepared.resolve();
      await starting.then(() => { throw new Error('destroyed startup succeeded'); }, () => {});
      check(m.cpuInstances === 0, 'destroyed source preparation cannot create CPU');
    } else {
      m.prepared.resolve(); await starting;
      check(!m.emulator.is_running() && m.sample().counter === 0, 'pause before CPU creation keeps entry unexecuted');
      const before = m.sample(); await delay(150);
      check(JSON.stringify(m.sample()) === JSON.stringify(before), 'new shim inherits held game clock');
      await m.core.setPresentationPaused(false);
      await until(() => m.sample().counter > 0, 'paused startup can resume once');
      await m.core.stop();
      await m.core.setPresentationPaused(false).then(() => { throw new Error('terminal stop resumed'); }, () => {});
      check(!m.emulator.is_running(), 'terminal stop remains terminal');
    }
    return { name: destroyDuringStart ? 'Destroy during source preparation' : 'Pause during startup and terminal stop fencing', passed: true };
  } finally { m.prepared.resolve(); await starting.catch(() => {}); await m.core.destroy(); }
}

export async function runWasmStartupRace(destroyDuringStart: boolean) {
  const m = await machine({ wasmHeld: true });
  const starting = m.core.start(); void starting.catch(() => {});
  try {
    await until(() => m.cpuInstances === 1, 'emulator constructor pending real WASM');
    await m.core.setPresentationPaused(true);
    if (destroyDuringStart) {
      const destroying = m.core.destroy();
      check(m.core.destroy() === destroying, 'repeat destroy shares cleanup acknowledgement');
      m.wasmReady.resolve();
      await destroying;
      await starting.then(() => { throw new Error('destroyed WASM startup succeeded'); }, () => {});
      check(!m.emulator.is_running(), 'late real WASM initialization never starts CPU');
    } else {
      m.wasmReady.resolve(); await starting;
      const before = m.sample(); await delay(120);
      check(!m.emulator.is_running() && JSON.stringify(m.sample()) === JSON.stringify(before), 'WASM ready inherits existing host hold');
      await m.core.setPresentationPaused(false);
      await until(() => m.sample().counter > 0, 'same initialized CPU resumes');
    }
    return { name: destroyDuringStart ? 'Destroy while real WASM initialization is held' : 'Pause while real WASM initialization is held', passed: true };
  } finally { m.wasmReady.resolve(); await starting.catch(() => {}); await m.core.destroy(); }
}

export async function runResumeDestroyRace() {
  const m = await machine();
  try {
    await m.core.start(); await until(() => m.sample().counter > 0, 'ticker live');
    await m.core.setPresentationPaused(true);
    const release = deferred<void>(), entered = deferred<void>();
    const original = m.audio.setPresentationPaused.bind(m.audio);
    m.audio.setPresentationPaused = async (paused) => {
      if (!paused) { entered.resolve(); await release.promise; }
      await original(paused);
    };
    const resuming = m.core.setPresentationPaused(false); void resuming.catch(() => {});
    await entered.promise;
    await m.core.destroy(); release.resolve();
    await resuming.catch(() => {}); await delay(100);
    check(!m.emulator.is_running() && m.cpuInstances === 1, 'late audio resume completion cannot resurrect destroyed CPU');
    return { name: 'Destroy during delayed audio resume acknowledgement', passed: true };
  } finally { await m.core.destroy(); }
}

export async function runNativeAudioPause(live: boolean | 'worklet') {
  let context!: AudioContext;
  const errors: string[] = [];
  const sink = new WebAudioPcmSink({ workletUrl: live === 'worklet' ? workletUrl : undefined, contextFactory: () => context = new AudioContext(), onError: (error) => errors.push(String(error)) });
  try {
    check(await sink.unlock(), 'real browser WebAudio must unlock');
    const format = { wFormatTag: 1, nChannels: 1, nSamplesPerSec: 22050, nAvgBytesPerSec: 44100, nBlockAlign: 2, wBitsPerSample: 16, cbSize: 0 };
    sink.createBuffer(1, 441000, format);
    sink.play(1, { loop: true });
    if (live) sink.writeBuffer(1, 0, new Uint8Array(1000)); // ScriptProcessor ring path, not a fake sink
    const internal = sink as unknown as { buffers: Map<number, { worklet: AudioWorkletNode | null; stream: ScriptProcessorNode | null }> };
    if (live === 'worklet') await until(() => !!internal.buffers.get(1)?.worklet, 'actual AudioWorklet ring created');
    else if (live) check(!!internal.buffers.get(1)?.stream, 'actual ScriptProcessor ring created');
    await delay(250);
    await sink.setPresentationPaused(true);
    const before = sink.getState(1)!, clock = context.currentTime;
    check(context.state === 'suspended' && before.playing, 'suspend preserves guest playing state');
    check(!await sink.unlock(), 'gesture unlock is not a hidden resume');
    await delay(300); await sink.setPresentationPaused(true);
    check(context.currentTime === clock, 'actual WebAudio render clock stopped');
    check(JSON.stringify(sink.getState(1)) === JSON.stringify(before), 'both native PCM cursors freeze');
    await sink.setPresentationPaused(false); await delay(250);
    const after = sink.getState(1)!;
    check(after.playing && after.writePositionBytes > before.writePositionBytes, 'same PCM continues without stop/reset');
    await Promise.all([sink.setPresentationPaused(true), sink.setPresentationPaused(false), sink.setPresentationPaused(true)]);
    check(context.state === 'suspended', 'last audio pause wins overlap');
    const final = sink.getState(1); await delay(150);
    check(JSON.stringify(sink.getState(1)) === JSON.stringify(final), 'overlap audio hold keeps cursor fixed');
    await sink.destroy();
    check(!await sink.unlock(), 'late unlock cannot revive destroyed audio');
    check(errors.length === 0, errors.join('\n'));
    return { name: `Real WebAudio ${live === 'worklet' ? 'AudioWorklet ring' : live ? 'ScriptProcessor ring' : 'static PCM'} cursor pause`, passed: true, before, after };
  } finally { await sink.destroy(); }
}
