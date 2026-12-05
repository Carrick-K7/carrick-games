// Modified 2026-10-31 for Carrick RA2-only integration; see third-party/ra2vm/MODIFICATIONS.md.
import { readDebugContext, writeDebugContext } from '../vm86/debugContext';
import { describeGuestImage } from '../../guestVirtualMemory';
import { normalizeNativeWriteError } from '../../nativeWriteError';
import type { ProcessDebugger } from '../vm86/processDebugger';
import {
  GuestProcessKernel,
  GuestKernelError,
  type GuestProcessContext,
  type GuestProcessRequest,
} from '../vm86/processKernel';
import { GamePerformanceMeter, type GameFrameReader, type GamePerformanceSample } from './gamePerformance';
import { V86 } from '../../vendor/v86-browser.mjs';
import { RangePrefetch } from './rangePrefetch';
import { readGuestFileSearch } from './fileSearch';
import {
  HYPERCALL_EAX,
  HYPERCALL_EDX,
  HYPERCALL_ENTRY,
  HYPERCALL_THREAD_CURRENT,
  HYPERCALL_CALLBACK_DEPTH,
  HYPERCALL_HALTED,
  HYPERCALL_EXCEPTION,
  HYPERCALL_EXCEPTION_EAX,
  HYPERCALL_EXCEPTION_EBP,
  HYPERCALL_EXCEPTION_EBX,
  HYPERCALL_EXCEPTION_CS,
  HYPERCALL_EXCEPTION_ECX,
  HYPERCALL_EXCEPTION_EDI,
  HYPERCALL_EXCEPTION_EIP,
  HYPERCALL_EXCEPTION_EDX,
  HYPERCALL_EXCEPTION_ERROR,
  HYPERCALL_EXCEPTION_ESP,
  HYPERCALL_EXCEPTION_EFLAGS,
  HYPERCALL_EXCEPTION_ESI,
  HYPERCALL_REQUEST,
  HYPERCALL_STACK,
  HYPERCALL_STACK_TOP,
  loadPe,
  type PeImage,
  type PeImport,
} from '../vm86/pe';
import {
  annotateWin32Modules,
  decodeGuestNarrow,
  readStackArgs,
  makeWin32ImportStub,
  makeWin32ImportStubWithFastRead,
  type Win32Call,
  type Win32AudioSink,
  type GuestFileWriteReceipt,
  type GuestFileWriteOutcome,
} from '../vm86/win32';
import { normalizeGuestPath } from '../vm86/paths';
import { guestDllDependencies, isHostShimModule } from '../vm86/shim/stateGuestDll';
import type { Win32ShimBase } from '../vm86/win32';
import type { GuestMemRecordResult } from './memRecord';
import { accumulateChangedWords, diffMemory } from '../utils/memoryDiff';
import { normalizeGameClockRate, ScaledClock } from '../vm86/clock';
import type { GameFileProvider, ResourcePolicy } from '../resources/contracts';
import type { GameSource } from '../games/source';
import type { VmPointerState } from './vmShell';
import type { GameVmCallbacks, VmStatus } from '../app/session/runtimeEvents';
import type { VmExecutionProbe } from '../vm86/diagnostics';
import type { VmDiagnosticAction, VmDiagnostics } from './vmDiagnostics';

const DEFAULT_GUEST_MEMORY_SIZE = 128 * 1024 * 1024;
/** Recording sample interval: v86 has no per-write hook, so modification counts approximate sampling windows, incrementing once per window. */
const MEM_RECORD_SAMPLE_MS = 500;
/** Tracked-address limit: bound the table for frequently changing heap/stack regions; after the limit, increment only existing entries. */
const MEM_RECORD_MAX_ADDRESSES = 100_000;
/** Maximum address-statistic entries returned to the main thread; the UI shows only the first 200. */
const MEM_RECORD_MAX_REPORT = 10_000;
/** Leave 2MB between the heap arena end and total guest memory, matching the historical 0x7e00000/128MB layout. */
const GUEST_MEMORY_MARGIN = 2 * 1024 * 1024;
// The RA2 image ends at 0xb46000; staging must cover the highest image address rather than relying only on file size.
const STAGING_SIZE = 16 * 1024 * 1024;
const STUB_BASE = 0x0008_0000;
// Multithreaded import stubs include register/SEH/TLS context switches; RA2's 369 imports exceed
// the original 64KiB range. Reserve 0x80000..0xc0000 for static stubs, still far below the PE image at 0x400000.
const STUB_LIMIT = 0x000c_0000;
/** After a small run of hypercalls, yield to a host macrotask so microtask chains cannot starve input/network events. */
const HYPERCALLS_PER_HOST_YIELD = 128;
/** Yielding by call count is not yielding by time: complex guest frames can stretch 128 calls into tens of milliseconds. */
const HOST_SLICE_MS = 4;
/** Development builds log heap/stub/sound-buffer state at this interval to diagnose long-session degradation. */
const DIAGNOSTICS_INTERVAL_MS = 30_000;

/** Win32 audio output plus host master-volume, stop-all, and destruction capabilities. */
export interface VmAudioSink extends Win32AudioSink {
  setMasterVolume(linear: number): void;
  stopAll(): void;
  /** Required to acknowledge presentation pause; legacy non-audio test sinks may omit it. */
  setPresentationPaused?(paused: boolean): Promise<void>;
  destroy(): Promise<void>;
}

type ResolvedRuntimeHooks = NonNullable<GameSource['game']['runtimeHooks']>;
interface WriteReceiptRecord {
  receipt: GuestFileWriteReceipt;
  callId: number | null;
  provider: GameFileProvider;
  providerEpoch: number;
  lifecycleEpoch: number;
  path: string;
  generation: number;
  bytes: Uint8Array;
  outcome?: GuestFileWriteOutcome;
  observed: boolean;
}

/** Platform injection boundary: supply main-thread or Worker host facilities here; VmCore contains no DOM/window references. */
export interface VmCorePlatform {
  /** Internal session process context; never serialized across Workers. */
  processContext?: GuestProcessContext;
  createGuestProcess?: (request: GuestProcessRequest) => Promise<readonly number[]>;
  executionProbe?: VmExecutionProbe;
  /** Inject game-resource policies at composition time; the core does not infer policies from extensions, game names, or URLs. */
  resourcePolicy: ResourcePolicy<GameSource>;
  startupPage?: string;
  /** Immutable game-owned artifact URLs, resolved by this instance's host.assetUrl closure. */
  wasmUrl: string;
  firmwareUrl: string;
  /** Fetch boot.bin firmware bytes with matching main-thread and Worker semantics. */
  fetchBytes(url: string): Promise<Uint8Array>;
  /** Frame emission scheduling: coalesce with rAF on the main thread; emit directly in Workers since postMessage is asynchronous. */
  scheduleFrame(emit: () => void): void;
  /** Defer snapshots when the Worker mailbox is full; default false preserves main-thread presentation-boundary semantics. */
  deferFrameSnapshot?: boolean;
  packedRgb565Frames?: boolean;
  takeFrameBuffer?: (size: number) => ArrayBuffer;
  audio: VmAudioSink;
  /** Fast guest _lread stubs; ?fast-files=0 restores the per-call hypercall slow path. */
  fastFileRead: boolean;
  /** The host injects emulator construction and scheduling; the outer layer always assembles the shim. */
  createEmulator?: (options: ConstructorParameters<typeof V86>[0]) => V86;
  createShim: (
    emulator: V86,
    options: ConstructorParameters<typeof Win32ShimBase>[1],
    hooks?: ResolvedRuntimeHooks,
  ) => Win32ShimBase;
}

/**
 * Platform-independent VM driver: v86, PE loading, Win32 shim, hypercall polling, and frame forwarding.
 * Shared by main-thread Win32GameVm and Worker vmWorker.ts.
 */
export class VmCore {
  private launcherCore: VmCore | null = null;
  private processContext: GuestProcessContext | undefined;
  private destroyed = false;
  private destruction: Promise<void> | null = null;
  private emulatorReady: Promise<void> | null = null;
  private readonly initCancellation = new AbortController();
  private starting = false;
  private terminal = false;
  private imageReady = false;
  private presentationPaused = false;
  private pauseRevision = 0;
  private presentationTransition: Promise<void> = Promise.resolve();
  private readonly presentationWaiters = new Set<() => void>();
  private readonly delayWakeups = new Set<() => void>();
  private readonly lifecycleClock = new ScaledClock();
  private cancelBootstrap: ((error: Error) => void) | null = null;
  private readonly rangePrefetch = new RangePrefetch();
  private emulator: V86 | null = null;
  private image: PeImage | null = null;
  private shim: Win32ShimBase | null = null;
  private pollTimer: ReturnType<typeof globalThis.setInterval> | null = null;
  /** Development-only periodic console diagnostics for long sessions (heap, stubs, sound buffers, logic FPS). */
  private diagnosticsTimer: ReturnType<typeof globalThis.setInterval> | null = null;
  private handling = false;
  private suspendedAtCreation = false;
  private debugPaused = false;
  private debugSession: ProcessDebugger | undefined;
  private calls = 0;
  private readonly recentCalls: string[] = [];
  private lastCallStack: { key: string; stack: number; returnAddress: number } | null = null;
  private readonly writeReceipts = new Map<GuestFileWriteReceipt, WriteReceiptRecord>();
  /** Only replacement changes this epoch; cache/write invalidation uses fileSourceRevision instead. */
  private providerEpoch = 0;
  private lifecycleEpoch = 0;
  private writeCallSequence = 0;
  private activeWriteCallId: number | null = null;
  private readonly guestContinuationWaiters = new Set<() => void>();
  private gameClockRate = 1;
  private runtimeHooks: ResolvedRuntimeHooks | undefined;
  private control: ReturnType<NonNullable<ResolvedRuntimeHooks['createControl']>> = null;
  private frameReader: Promise<GameFrameReader | null> | null = null;
  private readonly gamePerformance = new GamePerformanceMeter();
  private guestMemoryBytes = DEFAULT_GUEST_MEMORY_SIZE;
  private memRecordBase: Uint8Array | null = null;
  private memRecordPrev: Uint8Array | null = null;
  private memRecordCounts = new Map<number, number>();
  private memRecordSamples = 0;
  private memRecordTruncated = false;
  private memRecordTimer: ReturnType<typeof globalThis.setInterval> | null = null;
  /** MessageChannel provides a host task boundary without a minimum delay; use setTimeout(0) only when unavailable. */
  private readonly hostYieldChannel: MessageChannel | null =
    typeof globalThis.MessageChannel === 'function' ? new globalThis.MessageChannel() : null;
  private hostYieldPending = false;
  private nextHostYieldAt = performance.now() + HOST_SLICE_MS;
  // Do not reenter read_memory while v86 is on the WASM I/O callback stack; defer to a microtask immediately after the current CPU slice.
  // v86 serial callbacks cannot directly reenter read_memory, so normally defer to a microtask; however,
  // an endless serial -> microtask -> serial chain must not monopolize the Worker and indefinitely queue mouse, WebSocket, stop,
  // and other external messages, which would make units appear frozen.
  private readonly hypercallListener = () => {
    if (this.calls > 0 && (this.calls % HYPERCALLS_PER_HOST_YIELD === 0 || performance.now() >= this.nextHostYieldAt)) {
      this.yieldToHost();
    } else {
      queueMicrotask(() => void this.poll());
    }
  };
  private lastShellPageTitle = '';

  constructor(
    private readonly callbacks: GameVmCallbacks,
    private source: GameSource,
    private readonly platform: VmCorePlatform,
  ) {
    this.runtimeHooks = source.game.runtimeHooks;
    this.processContext = platform.processContext;
    this.hostYieldChannel?.port1.addEventListener('message', () => {
      this.hostYieldPending = false;
      this.nextHostYieldAt = performance.now() + HOST_SLICE_MS;
      void this.poll();
    });
    this.hostYieldChannel?.port1.start();
  }

  /** Replace the actual provider identity, including when a new overlay shadows the same names. */
  setFileProvider(files: GameFileProvider): void {
    if (this.destroyed || this.terminal) throw new Error('VM session has ended');
    if (this.writeReceipts.size || (this.shim && !this.shim.canReplaceFileProvider()))
      throw new Error('Cannot replace provider while native writes are pending or writable handles remain');
    this.launcherCore?.setFileProvider(files);
    if (files !== this.source.files) this.providerEpoch++;
    this.shim?.invalidateStorageDocuments();
    this.invalidateGuestFileMount();
    this.source = { ...this.source, files };
  }

  /** Explicit mount invalidation, not provider directory-index invalidation or Blob replacement. */
  invalidateGuestFileMount(path?: string): void {
    this.fileSourceRevision++;
    this.rangePrefetch.clear();
    if (path !== undefined) {
      const normalized = normalizeGuestPath(path);
      this.mountedGuestFiles.delete(normalized);
      this.shim?.invalidateMountedFile(normalized);
    } else {
      for (const normalized of this.mountedGuestFiles.keys()) this.shim?.invalidateMountedFile(normalized);
      this.mountedGuestFiles.clear();
    }
  }

  async start(): Promise<void> {
    if (this.starting || this.emulator || this.launcherCore || this.destroyed || this.terminal)
      throw new Error('VM session cannot be started twice');
    this.starting = true;
    try {
      this.source = await this.platform.resourcePolicy.prepareSource(this.source);
      if (this.destroyed || this.terminal) throw new Error('VM session was destroyed during preparation');
      if (this.source.nativeLauncher && !this.processContext) await this.startNativeLauncher();
      else await this.startImage();
    } catch (error) {
      this.status('error', error instanceof Error ? error.message : String(error));
      await this.destroy();
      throw error;
    } finally {
      this.starting = false;
    }
  }

  private async startNativeLauncher(): Promise<void> {
    const plan = this.source.nativeLauncher!;
    const kernel = new GuestProcessKernel();
    const launcherPid = kernel.createProcess();
    let launched = false;
    let resolve!: () => void;
    let reject!: (error: Error) => void;
    const started = new Promise<void>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    // Startup failures can occur before the parent start promise settles.
    void started.catch(() => {});
    this.cancelBootstrap = reject;
    const deadline = this.lifecycleClock.now() + 60_000;
    const timeout = globalThis.setInterval(() => {
      if (this.lifecycleClock.now() >= deadline) reject(new Error('Native launcher did not start the game within 60 seconds'));
    }, 1_000);
    const launcherAudio = Object.create(this.platform.audio) as VmAudioSink;
    launcherAudio.destroy = async () => {};
    launcherAudio.setPresentationPaused = async () => {};
    this.launcherCore = new VmCore(
      {
        onStatus: (status) => {
          if (['error', 'blocked', 'exited'].includes(status.phase) && !launched)
            reject(new Error(`Native launcher: ${status.detail}`));
          if (['error', 'blocked'].includes(status.phase) && launched) {
            this.status(status.phase, `Native launcher: ${status.detail}`);
            void this.destroy();
          }
        },
      },
      { ...this.source, nativeLauncher: undefined, game: plan.game, executableBytes: plan.executableBytes },
      {
        ...this.platform,
        audio: launcherAudio,
        startupPage: undefined,
        resourcePolicy: { ...this.platform.resourcePolicy, prepareSource: async (source) => source },
        processContext: { kernel, pid: launcherPid },
        createGuestProcess: async (request) => {
          const match = /^\s*(?:"([^"]+)"|(\S+))(?:\s+(.*))?$/.exec(request.commandLine);
          const executable = request.application || match?.[1] || match?.[2] || '';
          const relative = executable.replace(/^C:\\GAME\\/i, '').toLowerCase();
          if (launched || relative !== this.source.game.executable.toLowerCase())
            throw new GuestKernelError(50, 'Unsupported child executable');
          if (request.directory && !/^C:[\\/]GAME[\\/]?$/i.test(request.directory))
            throw new GuestKernelError(3, 'Unsupported child working directory');
          const pid = kernel.createProcess(launcherPid, request.inherit);
          this.processContext = { kernel, pid };
          this.source = { ...this.source, game: { ...this.source.game, commandLineArguments: match?.[3] ?? '' } };
          try {
            this.suspendedAtCreation = request.flags === 6;
            await this.startImage();
            if (this.destroyed || this.terminal) throw new Error('VM session destroyed during child creation');
            launched = true;
            const handles = kernel.processHandles(launcherPid, pid);
            if (request.flags === 6) {
              const emulator = this.emulator!,
                shim = this.shim!,
                image = this.image!;
              this.debugSession = kernel.attachDebugger(launcherPid, pid, {
                memory: emulator,
                memoryBytes: this.guestMemoryBytes,
                imageBase: image.imageBase,
                entry: image.entry,
                allocate: (address, size) => shim.allocateProcessMemory(address, size),
                free: (address) => shim.freeProcessMemory(address),
                context: () => readDebugContext(emulator),
                setContext: (bytes) => writeDebugContext(emulator, bytes, this.guestMemoryBytes),
                unhandledException: (code, address) => {
                  this.clearPoll();
                  this.status(
                    'error',
                    `Unhandled guest exception 0x${code.toString(16)} at 0x${address.toString(16)}; ` +
                      `native SEH dispatch is unsupported; ESP=0x${this.readU32(HYPERCALL_EXCEPTION_ESP).toString(16)}; ` +
                      `recent calls: ${this.recentCalls.join(' → ')}`,
                  );
                  kernel.exit(pid, code);
                },
                resume: () => {
                  if (this.destroyed || this.terminal) return;
                  this.debugPaused = false;
                  this.suspendedAtCreation = false;
                  this.writeU32(HYPERCALL_EXCEPTION, 0);
                  void this.resumeCpu();
                },
              });
            }
            resolve();
            return [handles.process, handles.thread, pid, kernel.threadId(pid, 0)];
          } catch (error) {
            kernel.exit(pid, 1);
            reject(error instanceof Error ? error : new Error(String(error)));
            throw error;
          }
        },
      },
    );
    try {
      if (this.presentationPaused) await this.launcherCore.setPresentationPaused(true);
      await this.launcherCore.start();
      await started;
    } finally {
      clearInterval(timeout);
      this.cancelBootstrap = null;
    }
  }

  private async startImage(): Promise<void> {
    if (this.emulator) throw new Error('VM 已创建');
    this.hasPresentedFrame = false;
    this.runningDetail = '';
    try {
      if (!this.platform.wasmUrl?.trim() || !this.platform.firmwareUrl?.trim()) {
        throw new Error('The platform must inject non-empty WASM and firmware artifact URLs');
      }
      const { game, files: gameFiles, executableBytes: exe } = this.source;
      const guestMemoryBytes = game.guestMemoryBytes ?? DEFAULT_GUEST_MEMORY_SIZE;
      this.guestMemoryBytes = guestMemoryBytes;
      this.status('loading', `读取原版 ${game.executable} 和 VM 固件…`);
      const preloadSpecs = game.preloadFiles ?? [];
      const [bios, ...preloadBytes] = await Promise.all([
        this.platform.fetchBytes(this.platform.firmwareUrl),
        ...preloadSpecs.map((file) => {
          this.status('loading', `正在读取 ${file.path}…`);
          return gameFiles.read(file.path);
        }),
      ]);
      if (this.destroyed || this.terminal) throw new Error('VM session destroyed while loading resources');
      const preloadedFiles = new Map<string, Uint8Array>();
      preloadSpecs.forEach((file, index) => {
        const bytes = preloadBytes[index];
        if (bytes) preloadedFiles.set(file.path, bytes);
      });
      for (const file of preloadSpecs) {
        if (file.linkBeforeEntry && !preloadedFiles.get(file.path)?.length) {
          throw new Error(
            `Required installation file is missing or empty: ${file.path}. Import your complete installation.`,
          );
        }
      }
      const staging = new Uint8Array(STAGING_SIZE);
      let stubNext = STUB_BASE;
      const importStub = this.platform.fastFileRead ? makeWin32ImportStubWithFastRead : makeWin32ImportStub;
      const image = loadPe(
        staging,
        exe,
        (bytes) => {
          const address = stubNext;
          stubNext = (stubNext + bytes + 15) & ~15;
          if (stubNext > STUB_LIMIT) throw new Error('import stub 区不足');
          return address;
        },
        // Native imports are bound to real exports before CPU entry; their ABI is not a host-shim identity.
        (dll, name) => isHostShimModule(dll) ? game.argBytes(dll, name) : 0,
        importStub,
      );
      // EXE TLS is not implemented by loadPe; reject it rather than silently skip native startup code.
      const exeView = new DataView(exe.buffer, exe.byteOffset, exe.byteLength);
      const exeOptional = exeView.getUint32(0x3c, true) + 24;
      if (exeView.getUint16(exeOptional - 4, true) >= 176 && exeView.getUint32(exeOptional + 92, true) > 9 &&
          (exeView.getUint32(exeOptional + 168, true) || exeView.getUint32(exeOptional + 172, true)))
        throw new Error('Main executable static TLS initialization is unsupported');
      const nativeRoots = [...new Set([
        ...image.iatRanges.filter((item) => !isHostShimModule(item.dll)).map((item) => normalizeGuestPath(item.dll)),
        ...preloadSpecs.filter((file) => file.linkBeforeEntry || (file.initializeBeforeEntry && preloadedFiles.has(file.path)))
          .map((file) => normalizeGuestPath(file.path)),
      ])];
      const nativeFiles = new Map([...preloadedFiles].map(([path, bytes]) => [normalizeGuestPath(path), bytes]));
      const visited = new Set<string>(), visiting = new Set<string>();
      const readNativeGraph = async (name: string): Promise<void> => {
        const normalized = normalizeGuestPath(name);
        if (visiting.has(normalized)) throw new Error(`Native DLL dependency cycle unsupported: ${normalized}`);
        if (visited.has(normalized)) return;
        if (visited.size + visiting.size >= 128) throw new Error('Native DLL dependency graph exceeds 128 modules');
        visiting.add(normalized);
        const bytes = nativeFiles.get(normalized) ?? await gameFiles.read(normalized);
        if (this.destroyed || this.terminal) throw new Error('VM session destroyed while reading native DLLs');
        if (!bytes?.length) throw new Error(`Required native DLL is missing or empty: ${normalized}`);
        nativeFiles.set(normalized, bytes);
        preloadedFiles.set(normalized, bytes);
        for (const dependency of guestDllDependencies(bytes, normalized)) await readNativeGraph(dependency);
        visiting.delete(normalized);
        visited.add(normalized);
      };
      for (const name of nativeRoots) await readNativeGraph(name);
      annotateWin32Modules(image.importList);
      this.image = image;
      this.status('loading', `PE 已解析：入口 0x${image.entry.toString(16)}，${image.importList.length} 个 Win32 导入`);

      const emulator = (this.platform.createEmulator ?? ((options) => new V86(options)))({
        wasm_path: this.platform.wasmUrl,
        memory_size: guestMemoryBytes,
        bios: { buffer: exactBuffer(bios) },
        autostart: false,
        // The UART IRQ handshake suspends the guest until the host releases it; JIT has passed prolonged battlefield-call stress tests.
        disable_jit: false,
        disable_keyboard: true,
        disable_mouse: true,
        disable_speaker: true,
      });
      this.emulator = emulator;
      this.emulatorReady = onceReady(emulator, this.initCancellation.signal);
      await this.emulatorReady;
      if (this.destroyed || this.terminal) throw new Error('VM session destroyed while creating emulator');
      emulator.add_listener('serial0-output-byte', this.hypercallListener);

      // Write only the two used regions instead of copying an entire empty 64MB image into WASM.
      emulator.write_memory(staging.subarray(HYPERCALL_STACK, stubNext), HYPERCALL_STACK);
      emulator.write_memory(staging.subarray(image.imageBase, image.imageBase + image.sizeOfImage), image.imageBase);
      this.runtimeHooks = game.runtimeHooks?.resolve?.(emulator, exe) ?? game.runtimeHooks;
      this.runtimeHooks?.prepareImage?.(emulator);
      if (this.runtimeHooks?.createControl) {
        this.control = this.runtimeHooks.createControl(emulator, (size) => {
          const address = stubNext;
          if (!Number.isInteger(size) || size <= 0 || address + size > STUB_LIMIT)
            throw new Error('Control stub space exhausted');
          stubNext = (address + size + 15) & ~15;
          return address;
        });
      }
      if (this.platform.startupPage) {
        const prepare = this.runtimeHooks?.prepareStartupPage;
        if (!prepare) throw new Error(`${game.id} 尚不支持启动页面直达`);
        prepare(emulator, this.platform.startupPage, (size) => {
          const address = stubNext;
          if (!Number.isInteger(size) || size <= 0 || address + size > STUB_LIMIT) throw new Error('启动导航桩区不足');
          stubNext = (address + size + 15) & ~15;
          return address;
        });
      }
      this.writeU32(HYPERCALL_ENTRY, image.entry);
      this.writeU32(HYPERCALL_CALLBACK_DEPTH, 0);
      this.writeU32(HYPERCALL_STACK_TOP, game.stackTop ?? 0x0070_0000);
      // Pinned v86 847e34d: wasm_patch exposes Rust jit_dirty_cache [start,end) and
      // jit_clear_cache_js as void functions. The fixed firmware uses flat RAM with no paging.
      // Keep internal access narrow, not in generated declarations.
      // rust_init precedes emulator-ready; destruction leaves CPU references alive, so fence every call.
      type CacheCpu = {
        jit_clear_cache?: () => void;
        jit_dirty_cache?: (start: number, end: number) => void;
      };
      const cacheHost = emulator as unknown as { v86?: { cpu?: CacheCpu } };
      const cacheCpu = cacheHost.v86?.cpu;
      const flushInstructionCache = typeof cacheCpu?.jit_clear_cache === 'function' &&
        typeof cacheCpu.jit_dirty_cache === 'function'
        ? (range: { start: number; end: number } | null): boolean => {
          if (this.destroyed || this.terminal || this.emulator !== emulator || emulator.initState !== 'ready' ||
              cacheHost.v86?.cpu !== cacheCpu || typeof cacheCpu.jit_clear_cache !== 'function' ||
              typeof cacheCpu.jit_dirty_cache !== 'function') return false;
          if (range !== null && (!Number.isInteger(range.start) || !Number.isInteger(range.end) ||
              range.start < 0 || range.start >= guestMemoryBytes || range.end < range.start ||
              range.end > guestMemoryBytes || range.end > 0xffff_ffff)) return false;
          // Rust requires start < end. Empty ranges use stronger real invalidation, not a fake success.
          if (range === null || range.start === range.end) cacheCpu.jit_clear_cache();
          else cacheCpu.jit_dirty_cache(range.start, range.end);
          return true; // Rust returns void; reaching here acknowledges its completed synchronous call.
        } : undefined;
      this.shim = this.platform.createShim(
        emulator,
        {
          processContext: this.processContext,
          guestMemoryBytes,
          flushInstructionCache,
          mainImageMemory: describeGuestImage(exe, image.imageBase, image.sizeOfImage),
          mainStackMemory: { base: (game.stackTop ?? 0x0070_0000) - 0x100000, size: 0x100000 },
          firstDynamicId: image.importList.length + 1,
          staticImports: image.importList,
          enableFastFileMirror: this.platform.fastFileRead,
          virtualTop: game.arenaTop ?? guestMemoryBytes - GUEST_MEMORY_MARGIN,
          virtualBase: game.heapBase,
          heapTop: game.arenaTop ?? guestMemoryBytes - GUEST_MEMORY_MARGIN,
          heapBase: game.heapBase ?? game.stackTop,
          importArgBytes: game.argBytes,
          dynamicImportStub: importStub,
          // Use configured bounds for an explicit image region; otherwise fall back to half the guest memory.
          fastFileMirrorLimit:
            game.fastFileMirrorBase !== undefined && game.fastFileMirrorTop !== undefined
              ? Math.max(0, Math.min(game.fastFileMirrorTop, guestMemoryBytes) - game.fastFileMirrorBase)
              : game.guestMemoryBytes
                ? Math.floor(game.guestMemoryBytes / 2)
                : undefined,
          fastFileMirrorBase: game.fastFileMirrorBase,
          // Configuration comes from the game profile but must never exceed this v86 instance's actual RAM;
          // otherwise large MIX mirrors trigger WASM unreachable in write_memory.
          fastFileMirrorTop:
            game.fastFileMirrorTop === undefined ? undefined : Math.min(game.fastFileMirrorTop, guestMemoryBytes),
          fastFileMirrorFiles: game.fastFileMirrorFiles,
          onFrame: (frame) => {
            const first = !this.hasPresentedFrame;
            this.hasPresentedFrame = true;
            // Startup file reads temporarily replace the running detail; once the game is visible, the last
            // "reading" message would otherwise remain as the status for the whole session.
            if (first && this.currentPhase === 'running' && this.runningDetail) {
              this.status('running', this.runningDetail);
            }
            this.callbacks.onFrame?.(frame);
          },
          onLogicFrame: () => this.callbacks.onLogicFrame?.(1),
          scheduleFrame: this.platform.scheduleFrame,
          deferFrameSnapshot: this.platform.deferFrameSnapshot,
          packedRgb565Frames: this.platform.packedRgb565Frames,
          takeFrameBuffer: this.platform.takeFrameBuffer,
          gameProfile: game.shimProfile,
          files: preloadedFiles,
          audio: this.platform.audio,
          moduleName: game.executable,
          // Shared by Workers and main-thread fallback; expose only the original campaign speed control without changing speed or the clock.
          commandLineArguments: game.commandLineArguments,
          onFileWrite: (path, bytes, generation) => this.queueFileWrite(path, bytes, generation),
          driveTypes: game.driveTypes,
        },
        this.runtimeHooks,
      );
      this.shim.setPresentationPaused(this.presentationPaused);
      let linkedEntry = image.entry;
      if (this.suspendedAtCreation) {
        // Windows reports the initial loader breakpoint after imported DLL initialization.
        // A native debugger may redirect execution from this point straight to the PE entry.
        if (stubNext + 16 > STUB_LIMIT) throw new Error('Debugger startup stub area exhausted');
        linkedEntry = stubNext;
        stubNext += 16;
        const gate = new Uint8Array([0xcc, 0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
        new DataView(gate.buffer).setUint32(2, image.entry, true);
        emulator.write_memory(gate, linkedEntry);
      }
      if (nativeRoots.length) linkedEntry = this.shim.linkStaticGuestDllsBeforeEntry(nativeRoots, linkedEntry, image.importList);
      for (const plan of (await game.runtimeHooks?.createGuestHooks?.(exe, preloadedFiles, emulator)) ?? []) {
        this.shim.installGuestHooks(plan.dll, plan.hooks);
      }
      if (this.destroyed || this.terminal || !this.shim) throw new Error('VM session ended during guest initialization');
      if (linkedEntry !== image.entry) this.writeU32(HYPERCALL_ENTRY, linkedEntry);
      this.shim.setGameClockRate(this.gameClockRate);
      this.status('ready', `游戏内存已就绪：${game.title}，目录：${gameFiles.label}`);

      // Port events are primary; 50ms polling is only a fallback for CPU exceptions and exceptional conditions.
      this.pollTimer = globalThis.setInterval(() => void this.poll(), 50);
      if (import.meta.env.DEV && import.meta.env.MODE !== 'test') {
        this.diagnosticsTimer = globalThis.setInterval(() => void this.logDiagnostics(), DIAGNOSTICS_INTERVAL_MS);
      }
      this.imageReady = true;
      await this.resumeCpu();
      if (this.destroyed || this.terminal) return;
      this.runningDetail = `${game.executable} 正在 v86 中执行（入口 0x${image.entry.toString(16)}）`;
      this.status('running', this.runningDetail);
    } catch (error) {
      this.status('error', error instanceof Error ? error.message : String(error));
      await this.destroy();
      throw error;
    }
  }

  async stop(): Promise<void> {
    this.terminal = true;
    this.shim?.setPresentationPaused(true);
    this.wakePresentationWaiters();
    this.gamePerformance.reset();
    this.clearPoll();
    if (this.emulator?.is_running()) await this.emulator.stop();
    this.platform.audio.stopAll();
    this.status('stopped', 'VM 已停止');
  }

  /**
   * Host-only hold, distinct from Win32/game manual pause. Pause fences new work immediately;
   * acknowledgement waits for v86 stop and audio suspension, never for unbounded provider IO.
   * Ordered transitions plus revision checks prevent a late resume from defeating a newer pause.
   */
  setPresentationPaused(paused: boolean): Promise<void> {
    if (this.destroyed || this.terminal) return Promise.reject(new Error('VM session has ended'));
    const revision = ++this.pauseRevision;
    if (paused) {
      this.presentationPaused = true;
      this.lifecycleClock.setPaused(true);
      this.shim?.setPresentationPaused(true);
      for (const wake of this.delayWakeups) wake();
    }
    const operation = this.presentationTransition.then(async () => {
      if (this.destroyed || this.terminal) throw new Error('VM session ended during presentation transition');
      if (paused) {
        await Promise.all([
          this.emulator?.stop(),
          this.launcherCore && !this.launcherCore.terminal && !this.launcherCore.destroyed
            ? this.launcherCore.setPresentationPaused(true) : undefined,
          this.platform.audio.setPresentationPaused
            ? this.platform.audio.setPresentationPaused(true)
            : Promise.reject(new Error('Audio sink cannot acknowledge presentation pause')),
        ]);
      } else {
        // A subsequent pause has already installed its synchronous fence.
        if (revision !== this.pauseRevision) return;
        if (!this.platform.audio.setPresentationPaused) throw new Error('Audio sink cannot resume presentation');
        await this.platform.audio.setPresentationPaused(false);
        if (this.destroyed || this.terminal || revision !== this.pauseRevision) return;
        if (this.launcherCore && !this.launcherCore.terminal && !this.launcherCore.destroyed)
          await this.launcherCore.setPresentationPaused(false);
        if (this.destroyed || this.terminal || revision !== this.pauseRevision) return;
        this.shim?.setPresentationPaused(false);
        this.lifecycleClock.setPaused(false);
        this.presentationPaused = false;
        this.nextHostYieldAt = performance.now() + HOST_SLICE_MS;
        this.wakePresentationWaiters();
        await this.resumeCpu();
        void this.poll();
      }
    });
    this.presentationTransition = operation.catch(() => {});
    return operation;
  }

  private async resumeCpu(): Promise<void> {
    if (this.destroyed || this.terminal || this.presentationPaused || this.debugPaused ||
        this.suspendedAtCreation || !this.imageReady || !this.emulator) return;
    // Serial release may have been withheld while host-paused. Sending an extra UART wake
    // does not clear an outstanding hypercall request: the firmware still waits on that word.
    this.emulator.serial0_send('\0');
    await this.emulator.run();
  }

  private wakePresentationWaiters(): void {
    for (const wake of this.delayWakeups) wake();
    for (const wake of this.presentationWaiters) wake();
    this.presentationWaiters.clear();
  }

  private waitThreadDelay(milliseconds: number): Promise<void> {
    return new Promise((resolve) => {
      const wake = () => {
        clearTimeout(timer);
        this.delayWakeups.delete(wake);
        resolve();
      };
      const timer = globalThis.setTimeout(wake, milliseconds);
      this.delayWakeups.add(wake);
    });
  }

  /** Callers recheck their hold/terminal conditions after await, closing the microtask gap. */
  private async awaitPresentation(): Promise<void> {
    while (this.presentationPaused && !this.destroyed && !this.terminal) {
      await new Promise<void>((resolve) => this.presentationWaiters.add(resolve));
    }
  }

  postMessage(message: number, wParam = 0, lParam = 0): void {
    if (!this.emulator || !this.shim) return;
    this.shim.postMessage(message, wParam, lParam);
  }

  setKeyState(virtualKey: number, down: boolean): void {
    this.shim?.setKeyState(virtualKey, down);
  }

  setCursorPosition(x: number, y: number): void {
    this.shim?.setCursorPosition(x, y);
  }

  setGameClockRate(rate: number): number {
    this.gameClockRate = normalizeGameClockRate(rate);
    this.shim?.setGameClockRate(this.gameClockRate);
    return this.gameClockRate;
  }

  /** Master volume: linear gain 0..1 after combining all guest audio. */
  setMasterVolume(linear: number): void {
    this.platform.audio.setMasterVolume(linear);
  }

  /** Game-independent final shim pointer state, used to verify actual clamping bounds in the Worker. */
  getPointerState(): VmPointerState | null {
    return this.shim?.inspectPointerState() ?? null;
  }

  async getGamePerformance(): Promise<GamePerformanceSample | null> {
    const emulator = this.emulator;
    const create = this.runtimeHooks?.createFrameReader;
    if (!emulator || !this.image || !create || this.currentPhase === 'loading') return null;
    // Detect once per VM on explicit sampling; both execution modes use the same injected game policy.
    this.frameReader ??= Promise.resolve().then(() =>
      this.emulator === emulator ? create(emulator, this.source.executableBytes) : null,
    );
    const reader = await this.frameReader;
    if (this.emulator !== emulator) return null;
    const counters = reader?.();
    if (!counters) {
      this.gamePerformance.reset();
      return null;
    }
    return this.gamePerformance.sample(
      counters,
      performance.now(),
      this.currentPhase === 'running' && this.shim?.inspectShellPageTitle() === '',
    );
  }

  async gameControl(method: string, params?: unknown): Promise<unknown> {
    if (method === 'ui.status') {
      const page = this.shim?.inspectShellPageTitle() ?? null;
      const battleResult = this.control?.battleResult?.() ?? null;
      let battlefield: { ready: boolean; reason?: string; sessionId?: string; frame?: number } = { ready: false };
      if (this.currentPhase === 'running' && this.control && page === '' && !battleResult) {
        try {
          const observation = (await this.control.request('observe', undefined)) as {
            sessionId: string;
            frame: number;
          };
          battlefield = { ready: true, sessionId: observation.sessionId, frame: observation.frame };
        } catch (error) {
          battlefield = { ready: false, reason: error instanceof Error ? error.message : String(error) };
        }
      }
      return {
        phase: this.currentPhase,
        page,
        controls: page ? (this.shim?.inspectVisibleControlContent() ?? []) : [],
        controlSupported: !!this.control,
        battlefield,
        battleResult,
      };
    }
    if (method === 'capabilities' && !this.control) return { supported: false, actions: [] };
    if (this.currentPhase !== 'running' || !this.control) throw new Error('Game control unavailable');
    if (
      method !== 'capabilities' &&
      method !== 'commandStatus' &&
      (this.shim?.inspectShellPageTitle() || this.control.battleResult?.())
    )
      throw new Error('Battlefield is not active');
    return this.control.request(method, params);
  }

  async getDiagnostics(action: VmDiagnosticAction): Promise<VmDiagnostics> {
    if (action === 'start') {
      this.gamePerformance.reset();
      this.platform.executionProbe?.start();
    } else if (action === 'stop') {
      this.platform.executionProbe?.stop();
    }
    try {
      const game = await this.getGamePerformance();
      return {
        sampledAtMs: performance.now(),
        phase: this.currentPhase,
        hypercalls: this.calls,
        clockRate: this.gameClockRate,
        execution: this.platform.executionProbe?.sample() ?? null,
        game,
      };
    } catch (error) {
      if (action === 'start') this.platform.executionProbe?.stop();
      throw error;
    }
  }

  /** Write the speed state explicitly supplied by the current game; return null if unavailable. */
  setGameSpeedFlag(value: number): number | null {
    const hooks = this.runtimeHooks;
    if (!this.emulator || !hooks?.writeGameSpeedFlag) return null;
    return hooks.writeGameSpeedFlag(this.emulator, value);
  }

  /** Memory-change recording: snapshot current guest RAM as the baseline and start periodic sampling counts. */
  startMemRecord(): boolean {
    if (!this.emulator) return false;
    // Starting again restarts recording: stop the old sampler first.
    if (this.memRecordTimer !== null) {
      globalThis.clearInterval(this.memRecordTimer);
      this.memRecordTimer = null;
    }
    // read_memory returns a view of guest memory, not a copy; copy the baseline immediately,
    // or it will change with the running game and the final diff will always be empty.
    const snapshot = this.emulator.read_memory(0, this.guestMemoryBytes).slice();
    this.memRecordBase = snapshot;
    this.memRecordPrev = snapshot;
    this.memRecordCounts.clear();
    this.memRecordSamples = 0;
    this.memRecordTruncated = false;
    this.memRecordTimer = globalThis.setInterval(() => this.sampleMemRecord(), MEM_RECORD_SAMPLE_MS);
    return true;
  }

  /** Finish recording with a final sample and baseline diff, then release all recording state; return null if not recording. */
  stopMemRecord(): GuestMemRecordResult | null {
    if (!this.emulator || !this.memRecordBase || !this.memRecordPrev) return null;
    if (this.memRecordTimer !== null) {
      globalThis.clearInterval(this.memRecordTimer);
      this.memRecordTimer = null;
    }
    const current = this.emulator.read_memory(0, this.guestMemoryBytes).slice();
    this.sampleMemRecordAgainst(current);
    this.memRecordSamples++;
    const diff = diffMemory(this.memRecordBase, current);
    const counts = [...this.memRecordCounts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0] - right[0])
      .slice(0, MEM_RECORD_MAX_REPORT)
      .map(([address, count]) => ({ address, count }));
    const result: GuestMemRecordResult = {
      totalBytes: diff.totalBytes,
      rangeCount: diff.ranges.length,
      samples: this.memRecordSamples,
      truncated: this.memRecordTruncated,
      counts,
    };
    this.memRecordBase = null;
    this.memRecordPrev = null;
    this.memRecordCounts.clear();
    return result;
  }

  /** Periodic sampling: diff against the previous snapshot and increment changed-word counts once; counts are approximate because v86 has no per-write hook. */
  private sampleMemRecord(): void {
    if (!this.emulator || !this.memRecordPrev) return;
    this.sampleMemRecordAgainst(this.emulator.read_memory(0, this.guestMemoryBytes).slice());
    this.memRecordSamples++;
  }

  private sampleMemRecordAgainst(current: Uint8Array): void {
    if (!this.memRecordPrev) return;
    if (accumulateChangedWords(this.memRecordPrev, current, this.memRecordCounts, MEM_RECORD_MAX_ADDRESSES)) {
      this.memRecordTruncated = true;
    }
    this.memRecordPrev = current;
  }

  /** Best-effort flush when unload cannot await; shared by pagehide and Worker flush messages. */
  async flushFiles(): Promise<void> {
    // Teardown drain only. Guest acknowledgements never use this aggregate.
    const records = [...this.writeReceipts.values()];
    await Promise.all(records.map(record => record.receipt.settled));
    let flushError: unknown;
    try { await this.source.files.flush(); } catch (error) { flushError = error; }
    const unobserved = records.find(record => !record.observed && record.outcome && !record.outcome.ok);
    if (flushError !== undefined) throw flushError;
    if (unobserved?.outcome && !unobserved.outcome.ok) throw unobserved.outcome.error;
  }

  destroy(): Promise<void> {
    if (!this.destruction) {
      // Publish the acknowledgement before synchronous binding callbacks can reenter.
      let resolve!: () => void;
      let reject!: (error: unknown) => void;
      this.destruction = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
      void this.destroyOnce().then(resolve, reject);
    }
    return this.destruction;
  }

  private async destroyOnce(): Promise<void> {
    this.destroyed = true;
    this.terminal = true;
    this.initCancellation.abort();
    this.shim?.setPresentationPaused(true);
    this.wakePresentationWaiters();
    this.cancelBootstrap?.(new Error('VM session destroyed'));
    const launcher = this.launcherCore;
    this.launcherCore = null;
    if (this.processContext) this.processContext.kernel.exit(this.processContext.pid, 1);
    this.platform.executionProbe?.stop();
    this.rangePrefetch.clear();
    this.fileSourceRevision++;
    this.mountedGuestFiles.clear();
    this.clearPoll();
    this.hostYieldPending = false;
    this.hostYieldChannel?.port1.close();
    this.hostYieldChannel?.port2.close();
    const emulator = this.emulator;
    const shim = this.shim;
    this.emulator = null;
    this.frameReader = null;
    this.runtimeHooks = undefined;
    this.control?.dispose();
    this.control = null;
    this.gamePerformance.reset();
    this.shim = null;
    this.image = null;
    if (this.memRecordTimer !== null) {
      globalThis.clearInterval(this.memRecordTimer);
      this.memRecordTimer = null;
    }
    this.memRecordBase = null;
    this.memRecordPrev = null;
    this.memRecordCounts.clear();
    shim?.dispose();
    const teardownReceipts = shim?.getTeardownWriteReceipts() ?? [];
    try {
      if (launcher) await launcher.destroy();
    } finally {
      try {
        if (emulator) {
          // The generated binding cancels pending initialization irreversibly and fences late
          // factories before creating G/CPU. Never await ready here: it may reject or never arrive.
          emulator.remove_listener('serial0-output-byte', this.hypercallListener);
          await emulator.destroy();
        }
      } finally {
        // A failed initialization/destructor must not strand platform files or audio.
        try {
          await this.flushFiles();
          const outcomes = await Promise.all(teardownReceipts.map(receipt => receipt.settled));
          const failure = outcomes.find(outcome => !outcome.ok);
          if (failure && !failure.ok) throw failure.error;
        } finally { await this.platform.audio.destroy(); }
      }
    }
  }

  private async poll(): Promise<void> {
    if (this.destroyed || this.terminal || this.presentationPaused || this.handling || this.debugPaused || !this.emulator || !this.image || !this.shim) return;
    const exception = this.readU32(HYPERCALL_EXCEPTION);
    if (exception !== 0 && this.debugSession) {
      this.debugPaused = true;
      if (this.emulator.is_running()) await this.emulator.stop();
      if (this.destroyed || !this.emulator || !this.shim) return;
      const vector = exception - 1;
      const eip = this.readU32(HYPERCALL_EXCEPTION_EIP);
      const code =
        vector === 3
          ? 0x80000003
          : vector === 1
            ? 0x80000004
            : vector === 6
              ? 0xc000001d
              : vector === 0
                ? 0xc0000094
                : 0xc0000005;

      this.debugSession.exception(
        this.processContext!.kernel.threadId(this.processContext!.pid, this.readU32(HYPERCALL_THREAD_CURRENT)),
        code,
        vector === 3 ? eip - 1 : eip,
      );
      return;
    }
    if (exception !== 0) {
      this.clearPoll();
      if (this.emulator.is_running()) await this.emulator.stop();
      if (this.destroyed || !this.emulator || !this.shim) return;
      const vector = exception - 1;
      const eip = this.readU32(HYPERCALL_EXCEPTION_EIP);
      const error = this.readU32(HYPERCALL_EXCEPTION_ERROR);
      const cs = this.readU32(HYPERCALL_EXCEPTION_CS);
      const esp = this.readU32(HYPERCALL_EXCEPTION_ESP);
      const eflags = this.readU32(HYPERCALL_EXCEPTION_EFLAGS);
      const registers = [
        ['EAX', HYPERCALL_EXCEPTION_EAX],
        ['ECX', HYPERCALL_EXCEPTION_ECX],
        ['EDX', HYPERCALL_EXCEPTION_EDX],
        ['EBX', HYPERCALL_EXCEPTION_EBX],
        ['EBP', HYPERCALL_EXCEPTION_EBP],
        ['ESI', HYPERCALL_EXCEPTION_ESI],
        ['EDI', HYPERCALL_EXCEPTION_EDI],
      ]
        .map(([name, address]) => `${name}=0x${this.readU32(address as number).toString(16)}`)
        .join(' ');
      const stack = [...this.emulator.read_memory(esp, 32)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
      const runtimeHooks = this.runtimeHooks;
      const heap = this.shim.inspectHeapState();
      const callback = this.shim.inspectCallbackState();
      const knownHint =
        runtimeHooks?.crashHint?.(vector, eip) ||
        (vector === 0 ? '；除零异常：游戏内除法以 0 为除数，通常伴随数据文件缺失或读取失败' : '');
      this.status(
        'error',
        `CPU 异常 #${vector}：CS:EIP=0x${cs.toString(16)}:0x${eip.toString(16)} ` +
          `ESP=0x${esp.toString(16)} EFLAGS=0x${eflags.toString(16)} error=0x${error.toString(16)}；` +
          `${registers} stack=${stack}；` +
          `堆=live:${heap.liveBytes}/free:${heap.freeBytes}/next:0x${heap.nextAddress.toString(16)}/` +
          `虚拟区:${heap.virtualRegions}×${heap.virtualBytes}/已释放:${heap.virtualFreeBytes}；` +
          `回调=${
            callback
              ? `hwnd=0x${callback.hwnd.toString(16)},msg=0x${callback.message.toString(16)},` +
                `proc=0x${callback.callback.toString(16)},stack=0x${callback.callStack.toString(16)},` +
                `ret=0x${callback.originalReturn.toString(16)},tramp=0x${callback.trampoline.toString(16)},depth=${callback.depth}`
              : '无'
          }；` +
          `最近栈=${
            this.lastCallStack
              ? `${this.lastCallStack.key}@0x${this.lastCallStack.stack.toString(16)}` +
                `→0x${this.lastCallStack.returnAddress.toString(16)}`
              : '无'
          }；` +
          `最近调用：${this.recentCalls.join(' → ') || '无'}；` +
          `打开失败=${this.shim.failedOpens.length ? this.shim.failedOpens.slice(-8).join(' → ') : '无'}${knownHint}`,
      );
      return;
    }
    // Firmware halt marker: treat a direct return from the PE entry point as game exit, even without ExitProcess,
    // rather than leaving the page unresponsive at FPS 0.
    if (this.readU32(HYPERCALL_HALTED) === 1) {
      this.clearPoll();
      if (this.emulator.is_running()) await this.emulator.stop();
      if (this.destroyed || !this.emulator || !this.shim) return;
      if (this.processContext) this.processContext.kernel.exit(this.processContext.pid, this.readU32(HYPERCALL_EAX));
      this.status('exited', `${this.source.game.executable} 已返回（固件停机，未走 ExitProcess）`);
      return;
    }
    const id = this.readU32(HYPERCALL_REQUEST);
    if (id === 0) return;
    this.handling = true;
    try {
      const imported: PeImport | undefined = this.image.importList[id - 1] ?? this.shim.resolveDynamicImport(id);
      if (!imported || imported.id !== id) throw new Error(`非法 hypercall id: ${id}`);
      const stack = this.readU32(HYPERCALL_STACK);
      const call: Win32Call = {
        imported,
        stack,
        args: readStackArgs(this.emulator, stack, imported.argBytes),
      };
      this.lastCallStack = { key: imported.key, stack, returnAddress: this.readU32(stack) };
      this.calls++;
      this.recentCalls.push(imported.key);
      if (this.recentCalls.length > 16) this.recentCalls.shift();
      this.callbacks.onCall?.(call, this.calls);
      // Win32 APIs are synchronous; the host can complete asynchronous browser fetches while the hypercall stub waits.
      if (imported.key === 'KERNEL32.DLL!FindFirstFileA' && call.args[0] && call.args[1]) {
        const pattern = this.readCString(call.args[0]);
        const results = await readGuestFileSearch(this.source.files, pattern);
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
        this.shim!.setFileSearchResults(pattern, results);
      }
      if (
        (imported.key === 'KERNEL32.DLL!CreateFileA' ||
          imported.key === 'KERNEL32.DLL!_lopen' ||
          imported.key === 'WINMM.DLL!mmioOpenA' ||
          imported.key === 'KERNEL32.DLL!LoadLibraryA') &&
        call.args[0]
      ) {
        const sync =
          imported.name === 'LoadLibraryA' ? this.syncGuestLibrary(call.args[0]) : this.syncGuestFile(call.args[0]);
        if (sync) await sync;
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
      }
      // Unicode opens need the same asynchronous provider read before synchronous guest dispatch.
      if (
        ['OLE32.DLL!StgOpenStorage', 'KERNEL32.DLL!CreateFileW', 'KERNEL32.DLL!LoadLibraryExW'].includes(
          imported.key,
        ) &&
        call.args[0]
      ) {
        const sync =
          imported.name === 'LoadLibraryExW'
            ? this.syncGuestLibrary(call.args[0], true)
            : this.syncGuestFile(call.args[0], true);
        if (sync) await sync;
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
      }

      // Keep only MOVIES*.MIX index prefixes resident. When the original game seeks to a BIK segment,
      // fetch actual bytes in 2MiB pages at the synchronous ReadFile boundary instead of downloading/copying the whole 300+MiB movie package.
      if (
        (imported.key === 'KERNEL32.DLL!ReadFile' || imported.key === 'KERNEL32.DLL!_lread') &&
        call.args[0] &&
        call.args[2]
      ) {
        const range = this.shim.inspectFileReadRequest(call.args[0], call.args[2]);
        if (range && this.source.files.readRange) {
          const provider = this.source.files;
          const revision = this.fileSourceRevision;
          const mountRevision = this.shim.getMountedFileRevision(range.path);
          let bytes: Uint8Array | null = null;
          try {
            bytes = await this.rangePrefetch.read(provider, range.path, range.offset, range.length, range.totalSize);
          } catch (error) {
            if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
            if (provider === this.source.files && revision === this.fileSourceRevision &&
                mountRevision === this.shim.getMountedFileRevision(range.path)) throw error;
          }
          // A short page is inconsistent with the mounted logical size. Leave it unmounted so the shim returns
          // a read failure without fabricating bytes, advancing the file position, or caching an incomplete response.
          while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
          if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
          if (provider === this.source.files && revision === this.fileSourceRevision &&
              mountRevision === this.shim.getMountedFileRevision(range.path) && bytes?.length === range.length) {
            this.shim.mountFileRange(range.path, range.offset, bytes);
          }
        }
      }

      while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
      if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
      const hostCallId = ++this.writeCallSequence;
      const callEpoch = this.lifecycleEpoch, callEmulator = this.emulator, callShim = this.shim;
      let result;
      this.activeWriteCallId = hostCallId;
      try { result = this.shim.dispatch(call); }
      finally { this.activeWriteCallId = null; }
      let observedReceipt: WriteReceiptRecord | undefined;
      if (result?.writeReceipt) {
        const pending = result.writeReceipt;
        const record = this.writeReceipts.get(pending.receipt);
        if (!record || record.callId !== hostCallId) throw new Error('Native write receipt does not belong to this hostcall');
        const outcome = await this.awaitWriteReceipt(pending.receipt);
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (!outcome || this.destroyed || this.terminal || callEpoch !== this.lifecycleEpoch ||
            this.emulator !== callEmulator || this.shim !== callShim) return;
        if (record.provider !== this.source.files || record.providerEpoch !== this.providerEpoch ||
            record.lifecycleEpoch !== this.lifecycleEpoch) throw new Error('Native write receipt epoch changed');
        result = pending.complete(outcome);
        observedReceipt = record;
      }
      if (result?.createProcess) {
        try {
          if (!this.platform.createGuestProcess)
            throw new GuestKernelError(50, 'Guest process creation is unavailable');
          const values = await this.platform.createGuestProcess(result.createProcess);
          while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
          if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
          this.shim.completeProcessCreation(result.createProcess.information, values);
          result.eax = 1;
        } catch (error) {
          while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
          if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
          if (!(error instanceof GuestKernelError)) throw error;
          this.shim.completeProcessCreation(result.createProcess.information, null, error.code);
          result.eax = 0;
        }
      }
      if (this.debugSession && imported.name === 'CreateThread' && result?.eax) {
        const created = this.shim.inspectGuestThreads().find((thread) => thread.handle === result.eax);
        if (!created) throw new Error('Created guest thread is missing from its process');
        const kernel = this.processContext!.kernel,
          pid = this.processContext!.pid;
        const tid = kernel.threadId(pid, created.id);
        if (call.args[5]) this.writeU32(call.args[5], tid);
        const handle = kernel.debugThreadHandle(this.debugSession.owner, pid, created.id);
        await this.debugSession.threadCreated(tid, handle, call.args[2]!);
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
      }
      if (this.debugSession && result?.threadExit) {
        const { kernel, pid } = this.processContext!;
        await this.debugSession.threadExited(kernel.threadId(pid, this.readU32(HYPERCALL_THREAD_CURRENT)), result.eax);
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
      }
      if (result?.debugWait) {
        const event = await this.processContext!.kernel.debuggerFor(this.processContext!.pid).wait(
          result.debugWait.timeout,
        );
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
        if (event) {
          const bytes = new Uint8Array(96),
            view = new DataView(bytes.buffer);
          [event.code, event.pid, event.tid, ...event.data].forEach((value, index) =>
            view.setUint32(index * 4, value, true),
          );
          this.emulator.write_memory(bytes, result.debugWait.address);
          result.eax = 1;
        } else {
          this.shim.completeProcessCreation(0, null, 121);
          result.eax = 0;
        }
      }
      const shellPageTitle = this.shim.inspectShellPageTitle();
      if (shellPageTitle !== this.lastShellPageTitle) {
        this.lastShellPageTitle = shellPageTitle;
        this.callbacks.onShellPage?.(shellPageTitle);
      }
      if (!result) {
        this.clearPoll();
        if (this.emulator.is_running()) await this.emulator.stop();
        if (this.destroyed || !this.emulator || !this.shim) return;
        const detail = this.shim.unimplementedDetail;
        this.shim.unimplementedDetail = null;
        this.status('blocked', `Win32 接口待实现：${imported.key}${detail ? `（${detail}）` : ''}`);
        this.callbacks.onBlocked?.(call);
        return;
      }

      let threadDelay = this.shim.prepareGuestThreadReturn(call, result);
      while (threadDelay) {
        await this.waitThreadDelay(threadDelay);
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
        if (this.processContext) this.shim.synchronizeProcessMemory();
        const completion = this.shim.completeGuestThreadDelay();
        if (completion.result !== undefined) result.eax = completion.result;
        threadDelay = completion.delayMs;
      }

      while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
      if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
      if (this.processContext) this.shim.synchronizeProcessMemory();
      // Write return registers first, then clear request; zeroing it is the release signal for guest execution.
      this.writeU32(HYPERCALL_EAX, result.eax);
      this.writeU32(HYPERCALL_EDX, result.edx ?? 0);
      this.writeU32(HYPERCALL_REQUEST, 0);
      if (observedReceipt) {
        observedReceipt.observed = true;
        this.writeReceipts.delete(observedReceipt.receipt);
      }
      this.emulator.serial0_send('\0');

      if (result.exit) {
        if (this.processContext) this.processContext.kernel.exit(this.processContext.pid, result.eax);
        this.clearPoll();
        if (this.emulator.is_running()) await this.emulator.stop();
        if (this.destroyed || !this.emulator || !this.shim) return;
        this.status('exited', `${this.source.game.executable} 已退出，code=${result.eax | 0}`);
      }
    } catch (error) {
      if (this.destroyed || this.terminal) return;
      this.clearPoll();
      if (this.emulator?.is_running()) await this.emulator.stop();
      const message = error instanceof Error ? error.message : String(error);
      const diagnostic = this.shim
        ? `；最近栈=${
            this.lastCallStack
              ? `${this.lastCallStack.key}@0x${this.lastCallStack.stack.toString(16)}→0x${this.lastCallStack.returnAddress.toString(16)}`
              : '无'
          }；最近调用：${this.recentCalls.join(' → ') || '无'}；` +
          `打开失败=${this.shim.failedOpens.length ? this.shim.failedOpens.slice(-8).join(' → ') : '无'}` +
          (error instanceof Error && error.stack
            ? `；宿主栈=${error.stack
                .split('\n')
                .slice(1, 21)
                .map((line) => line.trim())
                .join(' ← ')}`
            : '')
        : '';
      this.status('error', `${message}${diagnostic}`);
    } finally {
      this.handling = false;
    }
  }

  private yieldToHost(): void {
    if (this.destroyed || this.terminal || this.presentationPaused || this.hostYieldPending) return;
    this.hostYieldPending = true;
    if (this.hostYieldChannel) {
      this.hostYieldChannel.port2.postMessage(0);
    } else {
      globalThis.setTimeout(() => {
        this.hostYieldPending = false;
        this.nextHostYieldAt = performance.now() + HOST_SLICE_MS;
        void this.poll();
      }, 0);
    }
  }

  private readU32(address: number): number {
    const b = this.emulator!.read_memory(address, 4);
    return (b[0]! | (b[1]! << 8) | (b[2]! << 16) | (b[3]! << 24)) >>> 0;
  }

  private writeU32(address: number, value: number): void {
    this.emulator!.write_memory(
      [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff],
      address,
    );
  }

  /** Metadata only: no second host copy of a large Blob or its guest mirror. */
  private readonly mountedGuestFiles = new Map<string, { provider: GameFileProvider; mountRevision: number; immutable: boolean }>();
  /** Fences pending reads/ranges when sources, writes, or explicit mounts change. */
  private fileSourceRevision = 0;

  private syncGuestLibrary(pathPtr: number, wide = false): Promise<void> | null {
    const name = wide ? this.readWideString(pathPtr) : this.readCString(pathPtr);
    return this.shim!.hasLoadedGuestLibrary(name) ? null : this.syncGuestFile(pathPtr, wide);
  }

  /**
   * Reuse only a successful mount from this exact provider with an explicit immutable-path promise.
   * Mutable sources are reread on every open; a filename/game policy is not an immutability contract.
   */
  private syncGuestFile(pathPtr: number, wide = false): Promise<void> | null {
    const guestPath = wide ? this.readWideString(pathPtr) : this.readCString(pathPtr);
    const normalized = normalizeGuestPath(guestPath);
    if (!normalized) return null;
    const provider = this.source.files;
    const mounted = this.mountedGuestFiles.get(normalized);
    if (mounted?.immutable && mounted.provider === provider && provider.isSessionImmutable?.(guestPath) === true &&
        this.shim!.hasMountedFile(normalized) &&
        mounted.mountRevision === this.shim!.getMountedFileRevision(normalized)) return null;
    const sparsePrefix = Object.entries(this.source.game.sparseFilePrefixes ?? {}).find(([path]) => {
      const candidate = normalizeGuestPath(path);
      return normalized === candidate || normalized.endsWith(`/${candidate}`);
    })?.[1];
    return (async () => {
      // A hot mount/write may happen during I/O or presentation pause. Retry against the current
      // source rather than publishing old bytes (or an old miss) into the replacement file layer.
      while (!this.destroyed && !this.terminal && this.shim && this.emulator) {
        const current = this.source.files;
        const immutable = current.isSessionImmutable?.(guestPath) === true;
        const revision = this.fileSourceRevision;
        const mountRevision = this.shim.getMountedFileRevision(normalized);
        if (!this.hasPresentedFrame && ['loading', 'ready', 'running'].includes(this.currentPhase)) {
          this.status(this.currentPhase, `正在读取 ${guestPath}…`);
        }
        let sparse: { bytes: Uint8Array; totalSize: number } | null | undefined;
        let bytes: Uint8Array | null;
        try {
          sparse = sparsePrefix ? await current.readPrefix?.(guestPath, sparsePrefix) : null;
          bytes = sparse?.bytes ?? (await current.read(guestPath));
        } catch (error) {
          if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
          if (current !== this.source.files || revision !== this.fileSourceRevision ||
              mountRevision !== this.shim.getMountedFileRevision(normalized)) continue;
          throw error;
        }
        while (this.presentationPaused && !this.destroyed && !this.terminal) await this.awaitPresentation();
        if (this.destroyed || this.terminal || !this.shim || !this.emulator) return;
        if (current !== this.source.files || revision !== this.fileSourceRevision ||
            mountRevision !== this.shim.getMountedFileRevision(normalized)) continue;
        // A refreshed mount must not consume a speculative page from its previous contents.
        // Immutable reopens returned above, preserving both mounted sparse ranges and prefetch.
        if (this.mountedGuestFiles.has(normalized)) this.rangePrefetch.clear();
        if (!bytes) {
          // No negative cache: missing may become present even in a mutable provider of the same identity.
          // Also remove any old canonical bytes/mirror; null must remain an actual failed open.
          this.shim.invalidateMountedFile(normalized);
          this.mountedGuestFiles.delete(normalized);
          return;
        }
        // Transfer the read buffer; the cache above holds metadata, not another 282MiB JS snapshot.
        this.shim.mountFile(guestPath, bytes, true, sparse?.totalSize ?? bytes.length);
        if (sparse && sparse.totalSize > sparse.bytes.length && current.readRange) {
          this.shim.markFileRangeBacked(guestPath);
        }
        this.mountedGuestFiles.set(normalized, {
          provider: current, mountRevision: this.shim.getMountedFileRevision(normalized),
          immutable: immutable && current.isSessionImmutable?.(guestPath) === true,
        });
        return;
      }
    })();
  }

  private queueFileWrite(path: string, bytes: Uint8Array, generation = 0): GuestFileWriteReceipt {
    this.rangePrefetch.clear();
    this.fileSourceRevision++;
    const mounted = this.mountedGuestFiles.get(normalizeGuestPath(path));
    if (mounted) mounted.mountRevision = -1;
    const provider = this.source.files, owned = bytes.slice();
    let write: Promise<void>;
    try { write = provider.write(path, owned.slice()); }
    catch (error) { write = Promise.reject(error); }
    const settled = Promise.resolve(write).then<GuestFileWriteOutcome, GuestFileWriteOutcome>(
      () => ({ ok: true }), error => { const failure = normalizeNativeWriteError(error); return { ok: false, kind: failure.kind, error: failure }; });
    const receipt: GuestFileWriteReceipt = { token: {}, settled };
    const record: WriteReceiptRecord = { receipt, callId: this.activeWriteCallId, provider,
      providerEpoch: this.providerEpoch, lifecycleEpoch: this.lifecycleEpoch, path, generation, bytes: owned, observed: false };
    this.writeReceipts.set(receipt, record);
    void settled.then(outcome => {
      record.outcome = outcome;
      // Never invoke error callbacks, guest continuations or guest memory from a provider completion.
      if (!this.destroyed && provider === this.source.files && record.providerEpoch === this.providerEpoch) {
        this.fileSourceRevision++;
        this.rangePrefetch.clear();
        const current = this.mountedGuestFiles.get(normalizeGuestPath(path));
        if (current) current.mountRevision = -1;
      }
      if (outcome.ok && record.callId === null) this.writeReceipts.delete(receipt);
    });
    return receipt;
  }

  private async awaitWriteReceipt(receipt: GuestFileWriteReceipt): Promise<GuestFileWriteOutcome | null> {
    if (this.destroyed || this.terminal) return null;
    let cancel!: () => void;
    const cancelled = new Promise<null>(resolve => { cancel = () => resolve(null); });
    this.guestContinuationWaiters.add(cancel);
    try { return await Promise.race([receipt.settled, cancelled]); }
    finally { this.guestContinuationWaiters.delete(cancel); }
  }

  private readCString(address: number, max = 1024): string {
    const bytes = this.emulator!.read_memory(address, max);
    const nul = bytes.indexOf(0);
    const end = nul < 0 ? bytes.length : nul;
    return decodeGuestNarrow(bytes.subarray(0, end));
  }

  private readWideString(address: number, max = 1024): string {
    const bytes = this.emulator!.read_memory(address, max * 2);
    let end = 0;
    while (end + 1 < bytes.length && (bytes[end] !== 0 || bytes[end + 1] !== 0)) end += 2;
    return new TextDecoder('utf-16le').decode(bytes.subarray(0, end));
  }

  private clearPoll(): void {
    this.terminal = true;
    this.lifecycleEpoch++;
    for (const cancel of this.guestContinuationWaiters) cancel();
    this.guestContinuationWaiters.clear();
    this.shim?.setPresentationPaused(true);
    this.wakePresentationWaiters();
    if (this.pollTimer !== null) globalThis.clearInterval(this.pollTimer);
    this.pollTimer = null;
    if (this.diagnosticsTimer !== null) globalThis.clearInterval(this.diagnosticsTimer);
    this.diagnosticsTimer = null;
  }

  private async logDiagnostics(): Promise<void> {
    const shim = this.shim;
    if (!shim || this.currentPhase !== 'running') return;
    const performance = await this.getGamePerformance().catch(() => null);
    const heap = shim.inspectHeapState();
    const counts = shim.inspectResourceCounts();
    const mb = (bytes: number) => (bytes / 1_048_576).toFixed(1);
    console.info(
      `[VM诊断] 逻辑帧=${performance?.frame ?? '-'} 逻辑fps=${performance?.logicFps?.toFixed(1) ?? '-'} ` +
        `页面=${shim.inspectShellPageTitle() || '战场'} ` +
        `堆: 活动${heap.liveAllocations}个/${mb(heap.liveBytes)}MB 空闲${mb(heap.freeBytes)}MB(${heap.freeBlocks}块) ` +
        `顶端${mb(heap.nextAddress)}MB 虚拟${mb(heap.virtualBytes)}MB；` +
        `stub已用${(counts.dynamicStubBytes / 1024).toFixed(1)}KB 声音缓冲${counts.soundBuffers} 表面${counts.surfaces}`,
    );
  }

  private currentPhase: VmStatus['phase'] = 'loading';
  private hasPresentedFrame = false;
  private runningDetail = '';

  private status(phase: VmStatus['phase'], detail: string): void {
    this.currentPhase = phase;
    this.callbacks.onStatus?.({ phase, detail });
  }
}

function exactBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function onceReady(emulator: V86, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener('abort', cancelled);
      emulator.remove_listener('emulator-ready', ready);
      emulator.remove_listener('emulator-init-error', failed);
    };
    const ready = () => { cleanup(); resolve(); };
    const failed = (error: Error) => { cleanup(); reject(error); };
    const cancelled = () => failed(new Error('VM session destroyed during emulator initialization'));
    if (signal.aborted) { cancelled(); return; }
    signal.addEventListener('abort', cancelled, { once: true });
    // Production uses the generated binding's complete initialization promise. Event-only
    // injected test factories remain compatible, but still have error/cancellation cleanup.
    if (emulator.initPromise) void emulator.initPromise.then(ready, failed);
    else {
      emulator.add_listener('emulator-ready', ready);
      emulator.add_listener('emulator-init-error', failed);
    }
  });
}
