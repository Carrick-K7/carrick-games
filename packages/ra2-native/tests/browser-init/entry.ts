// SPDX-License-Identifier: GPL-3.0-or-later
// Browser lifecycle fault injection with the real patched CPU. Synthetic only, NOT RA2.
import { V86 } from '../../src/vendor/v86-browser.mjs';
import { VmCore, type VmAudioSink } from '../../src/upstream/adapter/vmCore';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import { MemoryGameFileProvider } from '../../src/upstream/resources/providers/memory';
import type { SupportedGame } from '../../src/upstream/games/catalog';
import { buildFixturePe, FIXTURE_MODULE_NAME } from '../browser-validation/fixture/fixtureProgram';

function check(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const deferred = <T>() => { let resolve!: (value: T) => void; const promise = new Promise<T>((yes) => { resolve = yes; }); return { promise, resolve }; };
async function bounded<T>(promise: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`Timeout: ${label}`)), 2000); })]); }
  finally { clearTimeout(timer); }
}
async function rejected(promise: Promise<unknown>, text: string) {
  const error = await bounded(promise.then(() => { throw new Error('Unexpected initialization success'); }, (error: unknown) => error), 'expected rejection');
  check(error instanceof Error && error.message.includes(text), `Expected ${text}, got ${String(error)}`);
  return { name: error.name, message: error.message };
}
async function until(condition: () => boolean) {
  const deadline = performance.now() + 10000;
  while (!condition()) { check(performance.now() < deadline, 'Condition deadline'); await delay(5); }
}
let modulePromise: Promise<WebAssembly.Module> | undefined;
async function cpu(imports: WebAssembly.Imports) {
  modulePromise ??= fetch('/__cpu.wasm').then((r) => r.arrayBuffer()).then((bytes) => WebAssembly.compile(bytes));
  return (await WebAssembly.instantiate(await modulePromise, imports)).exports;
}
function memoryFault(): never {
  // Real browser RangeError at a deliberately constrained memory boundary, not host exhaustion.
  new WebAssembly.Memory({ initial: 1, maximum: 1 }).grow(1);
  throw new Error('Expected WebAssembly.Memory.grow to reject');
}
type Internals = V86 & {
  v86?: { worker: Worker | null; running: boolean; destroyed?: boolean };
  screen_adapter?: unknown;
  _initTimer: ReturnType<typeof setTimeout> | null;
  continue_init: (...args: unknown[]) => Promise<void>;
};
const baseOptions = { memory_size: 32 * 1024 * 1024, autostart: false, disable_keyboard: true, disable_mouse: true, disable_speaker: true };
function observe(vm: V86) {
  const events = { ready: 0, loaded: 0, started: 0, errors: [] as string[] };
  vm.add_listener('emulator-ready', () => events.ready++);
  vm.add_listener('emulator-loaded', () => events.loaded++);
  vm.add_listener('emulator-started', () => events.started++);
  vm.add_listener('emulator-init-error', (error) => events.errors.push(error.message));
  return events;
}
function noSuccess(events: ReturnType<typeof observe>) {
  check(events.ready === 0 && events.loaded === 0 && events.started === 0, `No fabricated success: ${JSON.stringify(events)}`);
}
function disposed(vm: Internals) {
  check(!vm.is_running(), 'CPU not running');
  check(!vm.v86 || (!vm.v86.running && vm.v86.worker === null && vm.v86.destroyed), 'Scheduler disposed');
  check(vm.screen_adapter == null && vm._initTimer === null, 'Adapters and init timer released');
}

export async function runBindingFailure(mode: string) {
  const options: ConstructorParameters<typeof V86>[0] = { ...baseOptions, wasm_fn: cpu };
  let expected = 'injected';
  if (mode === 'reject') options.wasm_fn = () => Promise.reject(new Error('injected wasm reject'));
  else if (mode === 'throw') options.wasm_fn = () => { throw new Error('injected wasm throw'); };
  else if (mode === 'memory') { options.wasm_fn = async (imports) => ({ ...await cpu(imports), allocate_memory: memoryFault }); expected = 'grow'; }
  else if (mode === 'state') { options.initial_state = { buffer: new ArrayBuffer(1) }; expected = ''; }
  else if (mode === 'http') { delete options.wasm_fn; options.wasm_path = '/__cpu-reject.wasm'; expected = 'HTTP 503'; }
  else if (mode === 'invalid') { delete options.wasm_fn; options.wasm_path = '/__cpu-invalid.wasm'; expected = ''; }
  else if (mode === 'bios') { options.bios = { url: '/__firmware-missing.bin' }; expected = 'HTTP 404'; }
  else check(mode === 'continue', 'Known failure mode');
  const vm = new V86(options) as Internals;
  if (mode === 'continue') vm.continue_init = async () => { await delay(5); throw new Error('injected async continue_init reject'); };
  const events = observe(vm);
  try {
    const error = await rejected(vm.initPromise, expected);
    check(vm.initState === 'failed' && vm.initError?.message === error.message, 'Observable original failure');
    check(events.errors.length === 1 && events.errors[0] === error.message, 'Exactly one explicit initialization error');
    noSuccess(events); disposed(vm);
    await rejected(vm.run(), expected);
    const destruction = vm.destroy(); check(vm.destroy() === destruction, 'Destroy idempotent');
    await bounded(destruction, 'failed destroy');
    return { name: `Binding failure: ${mode}`, passed: true, error, events };
  } finally { await vm.destroy(); }
}

export async function runBindingCancellation(mode: string) {
  const entered = deferred<void>(), held = deferred<WebAssembly.Exports>();
  let exports!: WebAssembly.Exports, rustCalls = 0;
  const options: ConstructorParameters<typeof V86>[0] = { ...baseOptions, autostart: true };
  if (mode === 'held' || mode === 'never') options.wasm_fn = async (imports) => {
    if (mode === 'held') {
      const real = await cpu(imports);
      exports = { ...real, rust_init: () => { rustCalls++; (real.rust_init as () => void)(); } };
    }
    entered.resolve();
    return held.promise;
  };
  else options.wasm_fn = cpu;
  let lateResource = () => {};
  if (mode === 'resource') {
    const resource = { get() {}, set() {}, load() { lateResource = resource.onload; entered.resolve(); }, onload() {}, buffer: new ArrayBuffer(65536) };
    options.bios = resource;
  }
  const vm = new V86(options) as Internals, events = observe(vm);
  try {
    if (mode === 'timer') {
      const original = vm.continue_init;
      // Cancel at the real continue_init host-task boundary, before its timer fires.
      vm.continue_init = async function (...args) {
        const operation = original.apply(this, args);
        await Promise.resolve();
        check(this._initTimer !== null, 'Real init timer installed');
        entered.resolve();
        return operation;
      };
    }
    await bounded(entered.promise, 'factory/resource entered');
    const start = performance.now();
    const destruction = vm.destroy(); check(vm.destroy() === destruction, 'Same destruction acknowledgement');
    await bounded(destruction, 'pending destroy');
    const elapsedMs = performance.now() - start;
    const error = await rejected(vm.initPromise, 'cancelled');
    check(vm.initState === 'cancelled' && error.name === 'AbortError', 'Cancellation is terminal and explicit');
    if (mode === 'held') held.resolve(exports);
    if (mode === 'resource') lateResource();
    await delay(60);
    check(rustCalls === 0, 'Late WASM cannot call rust_init');
    if (mode === 'held' || mode === 'never') check(!vm.v86, 'Late or never-ready WASM never allocates G/CPU');
    noSuccess(events); disposed(vm);
    await rejected(vm.run(), 'cancelled');
    let restartFailed = false; try { vm.restart(); } catch { restartFailed = true; }
    check(restartFailed, 'Restart cannot revive disposed emulator');
    return { name: `Binding cancellation: ${mode}`, passed: true, elapsedMs, rustCalls, events };
  } finally { await vm.destroy(); }
}

export async function runReadyDestroy() {
  const bios = await (await fetch('/__firmware.bin')).arrayBuffer();
  const vm = new V86({ ...baseOptions, wasm_fn: cpu, bios: { buffer: bios } }) as Internals;
  const events = observe(vm);
  let reentrant: Promise<void> | undefined;
  // Register before continue_init's internal listener to exercise real bus ordering.
  vm.add_listener('emulator-stopped', () => { reentrant = vm.destroy(); });
  try {
    await bounded(vm.initPromise, 'real CPU and firmware initialized');
    check(events.ready === 1 && events.loaded === 1 && events.errors.length === 0, 'Readiness emitted once after genuine completion');
    await vm.run();
    const stopped = vm.stop();
    const destroyed = vm.destroy();
    check(reentrant === destroyed, 'Synchronous stopped-listener reentry shares destruction acknowledgement');
    await bounded(Promise.all([stopped, destroyed]), 'pending stop and destruction both acknowledge');
    await delay(60);
    disposed(vm);
    check(vm.initState === 'destroyed', 'Completed instance remains destroyed');
    await rejected(vm.run(), 'destroyed');
    return { name: 'Real ready CPU: pending stop/destroy releases scheduler and both waiters', passed: true, events };
  } finally { await vm.destroy(); }
}

export async function runCoreFailure(mode: string) {
  const { built, abi } = buildFixturePe();
  const game: SupportedGame = {
    id: 'ra2', title: 'Synthetic init only — NOT RA2', folder: 'synthetic', executable: FIXTURE_MODULE_NAME, abi,
    argBytes(dll, name) { return abi[`${dll.toUpperCase()}!${name}`]; }, shimProfile: {}, runtimeHooks: undefined,
    guestMemoryBytes: 32 * 1024 * 1024, stackTop: 0x700000, heapBase: 0x700000, arenaTop: 0xe00000, preloadFiles: [],
  };
  const entered = deferred<void>(), held = deferred<WebAssembly.Exports>();
  let exports!: WebAssembly.Exports, vm!: Internals, audioDestroyed = 0, flushed = 0, rustCalls = 0;
  let reentrantDestroy: Promise<void> | undefined;
  const files = new MemoryGameFileProvider(new Map(), true, 'Synthetic initialization');
  files.flush = async () => { flushed++; };
  const unexpected = (): never => { throw new Error('Unexpected audio use'); };
  const audio: VmAudioSink = { createBuffer: unexpected, duplicateBuffer: unexpected, setFormat: unexpected, writeBuffer: unexpected,
    play: unexpected, stop: unexpected, setCurrentPosition: unexpected, setVolume: unexpected, setPan: unexpected,
    setFrequency: unexpected, getState: unexpected, releaseBuffer: unexpected, setMasterVolume: unexpected,
    stopAll() {}, async destroy() { audioDestroyed++; } };
  const statuses: { phase: string; detail: string }[] = [];
  const core = new VmCore({ onStatus: (status) => statuses.push(status) }, { game, files, executableBytes: built.exe }, createRa2VmPlatform({
    wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', audio, fastFileRead: false, scheduleFrame: (emit) => emit(),
    async fetchBytes(url) { check(url === '/__firmware.bin', 'Legacy firmware-only fetchBytes is preserved'); return new Uint8Array(await (await fetch(url)).arrayBuffer()); },
    createEmulator(options) {
      options.wasm_fn = async (imports) => {
        if (mode === 'reject') throw new Error('injected Core WASM rejection');
        if (mode === 'memory') return { ...await cpu(imports), allocate_memory: memoryFault };
        if (mode === 'held') {
          const real = await cpu(imports);
          exports = { ...real, rust_init: () => { rustCalls++; (real.rust_init as () => void)(); } };
        }
        entered.resolve(); return held.promise;
      };
      vm = new V86(options) as Internals;
      const destroy = vm.destroy.bind(vm);
      vm.destroy = () => { reentrantDestroy = core.destroy(); return destroy(); };
      return vm;
    },
  }));
  const starting = core.start(); void starting.catch(() => {});
  try {
    if (mode === 'held' || mode === 'never') {
      await bounded(entered.promise, 'Core factory entered');
      const destruction = core.destroy(); check(core.destroy() === destruction, 'Core destroy acknowledgement shared');
      await bounded(destruction, 'Core pending destroy');
      await rejected(starting, 'destroyed');
      if (mode === 'held') held.resolve(exports);
      await delay(60);
      check(!vm.v86 && rustCalls === 0, 'Core late factory cannot create or revive CPU');
    } else await rejected(starting, mode === 'memory' ? 'grow' : 'injected');
    check(statuses.some((s) => s.phase === 'error'), 'Core surfaces startup error');
    check(!statuses.some((s) => ['ready', 'running'].includes(s.phase)), 'Core never reports false readiness');
    check(audioDestroyed === 1 && flushed === 1, 'Error/cancel still releases platform once');
    check(reentrantDestroy === core.destroy(), 'Core destructor reentry shares the same acknowledgement');
    disposed(vm);
    return { name: `VmCore initialization: ${mode}`, passed: true, statuses, audioDestroyed, flushed };
  } finally { await core.destroy(); }
}
