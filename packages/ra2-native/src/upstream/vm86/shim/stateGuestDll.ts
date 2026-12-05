// Modified 2026-11-01: real static native DLL dependency/TLS initialization; unsupported paths fail explicitly.
/**
 * Loading bundled guest DLLs: PE loading, static IAT linking, initialization, and dynamic imports. Apply after file state and before kernel32/win32 dispatch.
 */
import type { PeImport } from '../win32';
import { describeGuestImage } from '../../../guestVirtualMemory';
import { normalizeGuestPath } from '../paths';
import { makeImportStub, GUEST_THREAD_STATIC_TLS, GUEST_THREAD_DLL_STATE, GUEST_DLL_LOADER_OWNER, GUEST_THREAD_TLS_ABI, HYPERCALL_THREAD_CURRENT } from '../pe';
import type { Constructor, LoadedGuestDll } from './state';
import type { ShimFilesChain } from './stateFiles';
import { buildGuestHook, type GuestHook } from '../guestHooks';

export type ShimGuestDllChain = InstanceType<ReturnType<typeof withShimGuestDll>>;

export function withShimGuestDll<TBase extends Constructor<ShimFilesChain>>(Base: TBase) {
  return class extends Base {
    protected readonly dynamicImports = new Map<number, PeImport>();
    protected readonly vtables = new Map<string, number>();
    protected readonly loadedGuestDlls = new Map<string, LoadedGuestDll>();
    private crtIoData: number | undefined;

    /** LoadLibrary retains an already loaded image independently of later provider changes. */
    hasLoadedGuestLibrary(name: string): boolean {
      return this.loadedGuestDlls.has(normalizeGuestPath(name));
    }

    resolveDynamicImport(id: number): PeImport | undefined {
      return this.dynamicImports.get(id);
    }

    /** Caller verifies executable/DLL identity; this method verifies live bytes
     * and all exports before installing any image patches. No runtime injection.
     */
    installGuestHooks(name: string, hooks: readonly GuestHook[]): void {
      const module = this.loadedGuestDlls.get(normalizeGuestPath(name));
      if (!module) throw new Error(`Hook DLL is not loaded: ${name}`);
      let previousEnd = 0;
      const plans = [...hooks]
        .sort((a, b) => a.address - b.address)
        .map((hook) => {
          const length = Math.max(5, hook.displaced);
          if (
            !Number.isInteger(hook.address) ||
            !Number.isInteger(hook.displaced) ||
            hook.displaced < 0 ||
            hook.expected.length !== length ||
            hook.address < previousEnd
          )
            throw new Error('Invalid or overlapping guest hooks');
          previousEnd = hook.address + length;
          const current = this.memory.read_memory(hook.address, length);
          if (current.length !== length || !current.every((byte, index) => byte === hook.expected[index])) {
            throw new Error(`Hook signature mismatch at 0x${hook.address.toString(16)}`);
          }
          const targets = hook.exports.map((name) => {
            const target = module.exports.get(name);
            if (!target) throw new Error(`Missing hook export: ${name}`);
            return target;
          });
          return { hook, targets };
        });
      const patches = plans.map(({ hook, targets }) => {
        const size = buildGuestHook(0, hook, targets).length;
        const base = this.allocateDynamicCode(new Uint8Array(size));
        this.memory.write_memory(buildGuestHook(base, hook, targets), base);
        const bytes = new Uint8Array(hook.expected.length).fill(0x90);
        bytes[0] = 0xe9;
        new DataView(bytes.buffer).setInt32(1, base - hook.address - 5, true);
        return { address: hook.address, bytes };
      });
      for (const patch of patches) this.memory.write_memory(patch.bytes, patch.address);
    }

    private readonly loadingGuestDlls = new Set<string>();
    private staticTlsVector = 0;
    private staticTlsCount = 0;
    private preparingStaticDlls = false;
    private readonly dllInitializationOrder: LoadedGuestDll[] = [];
    private threadAttachCode = 0;
    private threadDetachCode = 0;
    private threadsCreated = false;

    /** Keep the firmware capability gate; pending initialization only permits a loader-owned queued start. */
    assertGuestDllThreadCreationSupported(): void {
      if (this.disposed) throw new Error('Native thread creation after disposal');
      if (this.loadedGuestDlls.size && this.readU32(GUEST_THREAD_TLS_ABI) !== 1)
        throw new Error('Native DLL static TLS: new-thread TLS/notifications require compatible firmware');
      const unscheduled = [...this.loadedGuestDlls.values()].filter((module) => !module.initializationScheduled);
      if (unscheduled.length)
        throw new Error(`Native thread notifications require scheduled guest initialization: ${unscheduled.map((module) =>
          `${module.name} (state ${this.readU32(module.initializationState)})`).join(', ')}`);
      for (const module of this.dllInitializationOrder) {
        const state = this.readU32(module.initializationState);
        // Creating a thread in DllMain is legal; its callouts wait for the loader owner.
        if (state === 3 || state === 4) throw new Error(`Native DLL initialization failed: ${module.name}`);
        if (state !== 2 && this.readU32(GUEST_DLL_LOADER_OWNER) !== this.readU32(HYPERCALL_THREAD_CURRENT) + 1)
          throw new Error(`Native DLL initialization incomplete: ${module.name}`);
      }
    }

    /** A fresh private block is initialized exclusively from immutable relocated PE templates. */
    protected prepareGuestThreadStaticTls(id: number, allocate: (bytes: number) => number): number {
      this.assertGuestDllThreadCreationSupported();
      const modules = [...this.loadedGuestDlls.values()].filter((module) => module.staticTls);
      let size = 64 * 4;
      for (const module of modules) {
        const tls = module.staticTls!;
        size += Math.max(1, tls.template.length + tls.zeroFill) + tls.alignment - 1;
      }
      const block = modules.length ? allocate(size) : 0;
      if (modules.length && !block) return -1;
      if (block) {
        this.zero(block, size);
        let cursor = block + 64 * 4;
        for (const module of modules) {
          const tls = module.staticTls!;
          cursor = Math.ceil(cursor / tls.alignment) * tls.alignment;
          this.memory.write_memory(tls.template, cursor);
          this.writeU32(block + tls.index * 4, cursor);
          cursor += Math.max(1, tls.template.length + tls.zeroFill);
        }
      }
      this.threadsCreated = true;
      this.writeU32(GUEST_THREAD_STATIC_TLS + id * 4, block);
      this.writeU32(GUEST_THREAD_DLL_STATE + id * 4, 1);
      return block;
    }

    /** Preserve the original start in EAX and the stdcall return/argument stack verbatim. */
    protected guestThreadAttachEntry(): number {
      if (!this.threadAttachCode) {
        const code: number[] = [0x60]; // pushad: keep original start and all nonvolatile registers.
        appendLoaderAcquire(code);
        for (const module of this.dllInitializationOrder) this.appendThreadNotification(code, module, 2);
        appendThreadDllState(code, 2);
        appendLoaderRelease(code);
        code.push(0x61, 0xff, 0xe0); // popad; jmp eax (original start).
        this.threadAttachCode = this.allocateDynamicCode(code);
      }
      return this.threadAttachCode;
    }

    protected beginGuestThreadDetach(stack: number, exitCode: number, exitStub: number): boolean {
      const id = this.readU32(HYPERCALL_THREAD_CURRENT), thread = this.guestThreads.get(id);
      if (!thread || thread.terminated || this.disposed) throw new Error('ExitThread on an inactive native thread');
      const state = this.readU32(GUEST_THREAD_DLL_STATE + id * 4);
      if (state === 4) return true;
      if (state !== 2 || this.readU32(GUEST_DLL_LOADER_OWNER) === id + 1)
        throw new Error('ExitThread during native DLL initialization/termination is unsupported');
      if (!this.threadDetachCode) {
        const code: number[] = [];
        appendLoaderAcquire(code);
        for (const module of [...this.dllInitializationOrder].reverse()) this.appendThreadNotification(code, module, 3);
        appendThreadDllState(code, 4);
        appendLoaderRelease(code);
        // Final ExitThread is recognized only after guest code has completed every detach.
        code.push(0x6a, 0, 0xb8); append32(code, exitStub); code.push(0xff, 0xd0, 0x0f, 0x0b);
        this.threadDetachCode = this.allocateDynamicCode(code);
      }
      thread.exitCode = exitCode >>> 0;
      this.writeU32(GUEST_THREAD_DLL_STATE + id * 4, 3);
      this.writeU32(stack, this.threadDetachCode);
      return false;
    }

    protected disableGuestThreadNotifications(handle: number): boolean {
      const module = this.guestDllByHandle(handle);
      if (!module || module.staticTls) { this.lastError = 126; return false; }
      this.writeU32(module.notificationsDisabled, 1);
      return true;
    }

    private appendThreadNotification(code: number[], module: LoadedGuestDll, reason: number): void {
      // Validate guest-written PROCESS_ATTACH completion before any original notification.
      code.push(0x83, 0x3d); append32(code, module.initializationState);
      code.push(2, 0x74, 2, 0x0f, 0x0b);
      code.push(0x83, 0x3d); append32(code, module.notificationsDisabled); code.push(0, 0x0f, 0x85);
      const skip = code.length; append32(code, 0);
      // Windows-compatible order: TLS callback array order, then DllMain, for both reasons.
      for (const callback of module.tlsCallbacks) appendDllCall(code, module, callback, reason, 0);
      if (module.entry) appendDllCall(code, module, module.entry, reason, 0);
      patch32(code, skip, code.length - skip - 4);
    }

    /** Load the complete graph before generating any initializer or entering guest code. */
    linkStaticGuestDllsBeforeEntry(names: readonly string[], entry: number, imports: PeImport[]): number {
      this.preparingStaticDlls = true;
      try {
        const modules = names.map((name) => {
          const module = this.loadGuestDll(name);
          if (!module) throw new Error(`Required native DLL is missing: ${name}`);
          return module;
        });
        for (const imported of imports) {
          if (isHostShimModule(imported.dll)) continue;
          const module = this.loadedGuestDlls.get(normalizeGuestPath(imported.dll));
          const target = module?.exports.get(imported.name);
          if (!target) throw new Error(`Missing native DLL export: ${imported.key}`);
          this.writeU32(imported.slot, target);
        }
        const ordered: LoadedGuestDll[] = [], visited = new Set<string>();
        const visit = (module: LoadedGuestDll) => {
          if (visited.has(module.name)) return;
          visited.add(module.name);
          for (const dependency of module.dependencies) visit(this.loadedGuestDlls.get(dependency)!);
          ordered.push(module);
        };
        modules.forEach(visit);
        // One topological plan: shared dependencies initialize once, before every dependent.
        for (const module of ordered) if (!this.dllInitializationOrder.includes(module)) this.dllInitializationOrder.push(module);
        const tail: number[] = []; appendLoaderRelease(tail);
        tail.push(0xb8); append32(tail, entry); tail.push(0xff, 0xe0);
        entry = this.allocateDynamicCode(tail);
        for (const module of [...ordered].reverse()) entry = this.initializeLoadedGuestDllBeforeEntry(module, entry);
        const head: number[] = []; appendLoaderAcquire(head);
        head.push(0xb8); append32(head, entry); head.push(0xff, 0xe0);
        return this.allocateDynamicCode(head);
      } finally { this.preparingStaticDlls = false; }
    }

    protected loadGuestDll(name: string): LoadedGuestDll | null {
      const normalized = normalizeGuestPath(name);
      if (this.loadingGuestDlls.has(normalized)) throw new Error(`Native DLL dependency cycle unsupported: ${normalized}`);
      const cached = this.loadedGuestDlls.get(normalized);
      if (cached) {
        if (cached.initializationScheduled && !this.preparingStaticDlls) {
          const state = this.readU32(cached.initializationState);
          if (state !== 2) throw new Error(`Native DLL initialization incomplete or failed: ${name} (state ${state})`);
        }
        return cached;
      }
      const file = this.files.get(normalized);
      if (!file) return null;
      if (this.threadsCreated) throw new Error('Dynamic native DLL loading after thread creation is unsupported');
      const pe = parseGuestDll(file, normalized);
      const dependencies = [...new Set(pe.dlls.filter((dll) => !isHostShimModule(dll)).map(normalizeGuestPath))];
      if (!this.preparingStaticDlls && (pe.directory(9)[0] || dependencies.length))
        throw new Error(`Dynamic native DLL TLS/dependency initialization unsupported: ${name}`);
      this.loadingGuestDlls.add(normalized);
      try {
        const size = pe.image.length;
        const memoryTop = this.options.guestMemoryBytes ?? 0x1_0000_0000;
        // Do not let image mappings overwrite firmware, the EXE/stack, either allocator, or file mirrors.
        const reserved = [{ base: 0, size: Math.max(this.heapTop, this.virtualTop) },
          ...[...this.loadedGuestDlls.values()].map(({ base, size }) => ({ base, size }))];
        if (this.options.fastFileMirrorBase !== undefined) reserved.push({ base: this.options.fastFileMirrorBase,
          size: (this.options.fastFileMirrorTop ?? memoryTop) - this.options.fastFileMirrorBase });
        let base = pe.preferredBase;
        if (base + size > memoryTop) base = align64k(Math.max(this.heapTop, this.virtualTop));
        for (;;) {
          const collision = reserved.find((region) => base < region.base + region.size && region.base < base + size);
          if (!collision) break;
          base = align64k(collision.base + collision.size);
        }
        if (base + size > memoryTop) throw new Error(`DLL image exceeds guest memory: ${name}`);
        relocateGuestDll(pe, base, name);
        const exports = guestDllExports(pe, base, name);
        const tls = guestDllTls(pe, base, name);
        // Reserve this address while recursively loading dependencies (which may share its preferred base).
        const initializationState = this.allocateDynamicCode(new Uint8Array(4));
        const isInitialized = () => this.readU32(initializationState) === 2;
        const module: LoadedGuestDll = { name: normalized, base, size, entry: pe.entryRva ? base + pe.entryRva : 0,
          get initialized() { return isInitialized(); }, exports, dependencies, tlsCallbacks: tls.callbacks,
          initializationState, initializationScheduled: false,
          notificationsDisabled: this.allocateDynamicCode(new Uint8Array(4)) };
        this.loadedGuestDlls.set(normalized, module);
        for (const dependency of dependencies) {
          if (!this.loadGuestDll(dependency)) throw new Error(`Required native DLL is missing: ${dependency} (imported by ${name})`);
        }
        for (const imported of pe.imports) {
          let target: number | undefined;
          if (!isHostShimModule(imported.dll)) target = this.loadedGuestDlls.get(normalizeGuestPath(imported.dll))?.exports.get(imported.name);
          else if (imported.dll === 'MSVCRT.DLL' && imported.name === '_iob') {
            this.crtIoData ??= this.allocateDynamicCode(new Uint8Array(32 * 20));
            target = this.crtIoData;
          } else {
            const argBytes = this.options.importArgBytes?.(imported.dll, imported.name);
            if (argBytes === undefined) throw new Error(`Missing host DLL ABI: ${imported.dll}!${imported.name}`);
            target = this.registerDynamicWin32Import(imported.dll, imported.name, argBytes);
          }
          if (!target) throw new Error(`Missing native DLL export: ${imported.dll}!${imported.name} (imported by ${name})`);
          putGuestDllU32(pe.image, imported.iat, target);
        }
        for (const patch of this.gameProfile.guestDllPatches?.[normalized] ?? []) {
          if (patch.expected.length !== patch.replacement.length || patch.rva < 0 || patch.rva + patch.expected.length > size ||
              !pe.image.subarray(patch.rva, patch.rva + patch.expected.length).every((value, index) => value === patch.expected[index]))
            throw new Error(`Guest DLL patch signature/range mismatch: ${name}`);
          pe.image.set(patch.replacement, patch.rva);
        }
        const imageMemory = describeGuestImage(pe.image, base, size);
        this.virtualMemory.validateImage(imageMemory); // Fail before touching another owner's bytes.
        this.memory.write_memory(pe.image, base);
        this.virtualMemory.registerImage(imageMemory);
        if (tls.indexAddress) {
          if (this.staticTlsCount >= 64) throw new Error('Native DLL static TLS slot limit exceeded');
          if (!this.staticTlsVector) {
            // Persistent loader-owned data shares the bounded dynamic region with import stubs/_iob,
            // not the higher-layer heap allocator. Exhaustion is a hard loader failure.
            this.staticTlsVector = this.allocateDynamicCode(new Uint8Array(64 * 4));
            // Distinct from dynamic TlsAlloc slots. Boot preserves FS:[0x2c].
            this.writeU32(0x7002c, this.staticTlsVector);
            this.writeU32(GUEST_THREAD_STATIC_TLS, this.staticTlsVector);
          }
          const data = this.allocateDynamicCode(new Uint8Array(Math.max(1, tls.template.length + tls.zeroFill) + tls.alignment - 1));
          const aligned = Math.ceil(data / tls.alignment) * tls.alignment;
          this.memory.write_memory(tls.template, aligned);
          module.staticTls = { index: this.staticTlsCount, template: tls.template.slice(), zeroFill: tls.zeroFill, alignment: tls.alignment };
          this.writeU32(tls.indexAddress, this.staticTlsCount);
          this.writeU32(this.staticTlsVector + this.staticTlsCount++ * 4, aligned);
        }
        return module;
      } catch (error) {
        this.loadedGuestDlls.delete(normalized);
        throw error;
      } finally { this.loadingGuestDlls.delete(normalized); }
    }

    protected guestDllByHandle(handle: number): LoadedGuestDll | undefined {
      const module = [...this.loadedGuestDlls.values()].find((module) => module.base === handle >>> 0);
      return module;
    }

    /** Pre-thread LoadLibrary of a non-TLS DLL with host-only imports. Completion is guest-authored,
     * including the no-entry case. Failed loads execute their real detach before a fatal quarantine;
     * image unmapping/refcount rollback and reentrant dynamic loads are not implemented. */
    protected initializeDynamicGuestDllBeforeReturn(module: LoadedGuestDll, originalReturn: number): number {
      if (module.initializationScheduled) {
        if (!module.initialized) throw new Error(`Native DLL initialization incomplete or failed: ${module.name} (state ${this.readU32(module.initializationState)})`);
        return originalReturn;
      }
      if (this.threadsCreated || module.staticTls || module.dependencies.length)
        throw new Error(`Dynamic native DLL TLS/dependency/thread initialization unsupported: ${module.name}`);
      if (this.readU32(GUEST_DLL_LOADER_OWNER))
        throw new Error(`Reentrant dynamic native DLL initialization unsupported: ${module.name}`);
      const code: number[] = [];
      const store = (value: number) => { code.push(0xc7, 0x05); append32(code, module.initializationState); append32(code, value); };
      appendLoaderAcquire(code);
      store(1);
      if (module.entry) {
        appendDllCall(code, module, module.entry, 1, 0);
        code.push(0x85, 0xc0, 0x0f, 0x85);
        const succeeded = code.length; append32(code, 0);
        store(3);
        appendDllCall(code, module, module.entry, 0, 0);
        appendLoaderRelease(code);
        code.push(0x0f, 0x0b, 0xf4); // Failure cannot return a module handle or pretend the image was unloaded.
        patch32(code, succeeded, code.length - succeeded - 4);
      }
      store(2);
      appendLoaderRelease(code);
      code.push(0xb8); append32(code, module.base);
      code.push(0xb9); append32(code, originalReturn); code.push(0xff, 0xe1);
      const entry = this.allocateDynamicCode(code);
      module.initializationScheduled = true;
      this.dllInitializationOrder.push(module);
      return entry;
    }

    /**
     * Initialize bundled DLLs before the main EXE entry and replace its static IAT with actual exports. Imported function addresses passed as callbacks must point to the same guest exports, not host import stubs.
     */
    linkGuestDllBeforeEntry(name: string, entry: number, imports: PeImport[]): number {
      return this.linkStaticGuestDllsBeforeEntry([name], entry,
        imports.filter((imported) => normalizeGuestPath(imported.dll) === normalizeGuestPath(name)));
    }

    /**
     * Perform guest DLL PROCESS_ATTACH before the main EXE entry without rewriting its IAT.
     */
    initializeGuestDllBeforeEntry(name: string, entry: number): number {
      return this.linkStaticGuestDllsBeforeEntry([name], entry, []);
    }

    private initializeLoadedGuestDllBeforeEntry(module: LoadedGuestDll, entry: number): number {
      if (module.initializationScheduled || module.initialized) return entry;
      module.initializationScheduled = true;
      const code: number[] = [];
      const emit32 = (value: number) => code.push(value & 255, (value >>> 8) & 255, (value >>> 16) & 255, value >>> 24);
      const store = (value: number) => { code.push(0xc7, 0x05); emit32(module.initializationState); emit32(value); };
      const invoke = (address: number) => {
        // Static PROCESS_ATTACH receives non-null lpReserved (the initial process load).
        for (const value of [1, 1, module.base]) { code.push(0x68); emit32(value); }
        code.push(0xb8); emit32(address); code.push(0xff, 0xd0);
      };
      store(1);
      for (const callback of module.tlsCallbacks) invoke(callback);
      if (module.entry) {
        invoke(module.entry);
        code.push(0x85, 0xc0, 0x0f, 0x85);
        const succeeded = code.length; emit32(0);
        store(3);
        // Failed static initialization is fatal, but original cleanup still runs before faulting.
        const previous = this.dllInitializationOrder.slice(0, this.dllInitializationOrder.indexOf(module)).reverse();
        for (const cleanup of [module, ...previous]) {
          for (const callback of cleanup.tlsCallbacks) appendDllCall(code, cleanup, callback, 0, 0);
          if (cleanup.entry) appendDllCall(code, cleanup, cleanup.entry, 0, 0);
          if (cleanup !== module) { code.push(0xc7, 0x05); emit32(cleanup.initializationState); emit32(4); }
        }
        appendLoaderRelease(code);
        code.push(0x0f, 0x0b, 0xf4); // Never enter dependents or main.
        patch32(code, succeeded, code.length - succeeded - 4);
      }
      store(2);
      code.push(0xb8); emit32(entry); code.push(0xff, 0xe0);
      return this.allocateDynamicCode(code);
    }

    protected registerDynamicWin32Import(dll: string, name: string, argBytes: number): number {
      const id = this.nextDynamicId++;
      const stubBytes = this.options.dynamicImportStub?.(dll, name, id, argBytes) ?? makeImportStub(id, argBytes);
      const stub = this.allocateDynamicCode(stubBytes);
      this.dynamicImports.set(id, {
        id,
        dll,
        name,
        key: `${dll}!${name}`,
        slot: 0,
        stub,
        argBytes,
      });
      return stub;
    }
  };
}

/** Explicit host module identities, not ABI-key heuristics or prefix matches. */
const HOST_SHIM_MODULES = new Set([
  'KERNEL32.DLL', 'USER32.DLL', 'GDI32.DLL', 'WINMM.DLL', 'ADVAPI32.DLL', 'MSVFW32.DLL',
  'DDRAW.DLL', 'DSOUND.DLL', 'OLE32.DLL', 'OLEAUT32.DLL', 'DPLAYX.DLL', 'WSOCK32.DLL', 'WS2_32.DLL',
  'MSVCRT.DLL', 'COMCTL32.DLL', 'IMM32.DLL',
  // Real offline WinINet session/error handling and explicit external-execution denial.
  // Other exports in these modules remain unsupported; this is not a success fallback.
  'WININET.DLL', 'SHELL32.DLL',
  // OS version-resource module, not an application-supplied native DLL. Declared
  // imports still block at dispatch until their real APIs are implemented.
  'VERSION.DLL',
]);
export function isHostShimModule(name: string): boolean { return HOST_SHIM_MODULES.has(name.toUpperCase()); }
const align64k = (value: number) => Math.ceil(value / 0x10000) * 0x10000;
interface GuestDllImport { dll: string; name: string; iat: number }
interface GuestDllPe {
  image: Uint8Array; view: DataView; preferredBase: number; entryRva: number; imports: GuestDllImport[]; dlls: string[];
  directory(index: number): [number, number];
  range(rva: number, size: number, label: string): void;
  executable(rva: number): boolean;
}

/** Checked PE32/i386 parser shared with the provider-side static graph walk. */
export function guestDllDependencies(file: Uint8Array, name: string): string[] {
  return [...new Set(parseGuestDll(file, name).dlls.filter((dll) => !isHostShimModule(dll)))];
}
function parseGuestDll(file: Uint8Array, name: string): GuestDllPe {
  const need = (offset: number, length: number, total: number, label: string) => {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > total)
      throw new Error(`Invalid DLL ${label}: ${name}`);
  };
  const raw = new DataView(file.buffer, file.byteOffset, file.byteLength);
  need(0, 64, file.length, 'DOS header');
  if (raw.getUint16(0, true) !== 0x5a4d) throw new Error(`Invalid DLL MZ signature: ${name}`);
  const pe = raw.getUint32(0x3c, true); need(pe, 24, file.length, 'PE header');
  if (raw.getUint32(pe, true) !== 0x4550 || raw.getUint16(pe + 4, true) !== 0x14c || !(raw.getUint16(pe + 22, true) & 0x2000))
    throw new Error(`Expected i386 PE DLL: ${name}`);
  const opt = pe + 24, optionalSize = raw.getUint16(pe + 20, true), sections = raw.getUint16(pe + 6, true);
  need(opt, optionalSize, file.length, 'optional header');
  if (optionalSize < 96 || raw.getUint16(opt, true) !== 0x10b) throw new Error(`Expected PE32 DLL: ${name}`);
  const directories = raw.getUint32(opt + 92, true);
  if (directories > 16 || 96 + directories * 8 > optionalSize) throw new Error(`Invalid DLL directory table: ${name}`);
  const size = raw.getUint32(opt + 56, true), headers = raw.getUint32(opt + 60, true);
  if (!size || size > 128 * 1024 * 1024 || !sections || sections > 96) throw new Error(`Invalid DLL image size/sections: ${name}`);
  need(0, headers, file.length, 'headers'); need(0, headers, size, 'mapped headers');
  const image = new Uint8Array(size), view = new DataView(image.buffer);
  image.set(file.subarray(0, headers));
  const ranges: Array<{ start: number; end: number; executable: boolean }> = [];
  const table = opt + optionalSize; need(table, sections * 40, headers, 'section table');
  for (let i = 0; i < sections; i++) {
    const section = table + i * 40, start = raw.getUint32(section + 12, true), rawSize = raw.getUint32(section + 16, true);
    const length = Math.max(rawSize, raw.getUint32(section + 8, true)), offset = raw.getUint32(section + 20, true);
    need(start, length, size, 'section mapping'); need(offset, rawSize, file.length, 'section bytes');
    if (start < headers || ranges.some((range) => start < range.end && range.start < start + length)) throw new Error(`Overlapping DLL sections: ${name}`);
    image.set(file.subarray(offset, offset + rawSize), start);
    ranges.push({ start, end: start + length, executable: !!(raw.getUint32(section + 36, true) & 0x20000000) });
  }
  const range = (rva: number, length: number, label: string) => {
    need(rva, length, size, label);
    if (!(rva + length <= headers || ranges.some((item) => rva >= item.start && rva + length <= item.end)))
      throw new Error(`Unmapped DLL ${label}: ${name}`);
  };
  const directory = (index: number): [number, number] => {
    if (index >= directories) return [0, 0];
    const rva = raw.getUint32(opt + 96 + index * 8, true), length = raw.getUint32(opt + 100 + index * 8, true);
    if (!!rva !== !!length) throw new Error(`Incomplete DLL directory ${index}: ${name}`);
    if (rva && index !== 4) range(rva, length, `directory ${index}`);
    return [rva, length];
  };
  for (const unsupported of [11, 13, 14]) {
    // Bound imports can be re-resolved from ILT, but without ILT their original names are unavailable.
    if (unsupported !== 11 && directory(unsupported)[0]) throw new Error(`Unsupported DLL directory ${unsupported}: ${name}`);
  }
  const executable = (rva: number) => ranges.some((item) => item.executable && rva >= item.start && rva < item.end);
  const entryRva = raw.getUint32(opt + 16, true);
  if (entryRva && !executable(entryRva)) throw new Error(`Invalid DLL entry point: ${name}`);
  const imports: GuestDllImport[] = [], dlls: string[] = [], [importRva, importSize] = directory(1);
  if (importRva) {
    let terminated = false;
    for (let descriptor = importRva; descriptor + 20 <= importRva + importSize; descriptor += 20) {
      const original = view.getUint32(descriptor, true), dllRva = view.getUint32(descriptor + 12, true), iat = view.getUint32(descriptor + 16, true);
      if (!original && !dllRva && !iat) { terminated = true; break; }
      if (!dllRva || !iat) throw new Error(`Incomplete DLL import descriptor: ${name}`);
      const dll = readGuestDllCString(image, dllRva, range).toUpperCase();
      if (!/^[A-Z0-9_.-]+\.DLL$/.test(dll)) throw new Error(`Unsupported DLL dependency path: ${dll}`);
      dlls.push(dll);
      let ended = false;
      for (let i = 0; i < 4096; i++) {
        range((original || iat) + i * 4, 4, 'import thunk'); range(iat + i * 4, 4, 'IAT');
        const thunk = view.getUint32((original || iat) + i * 4, true);
        if (!thunk) { ended = true; break; }
        const imported = (thunk & 0x80000000) ? `ord${thunk & 0xffff}` : readGuestDllCString(image, thunk + 2, range);
        imports.push({ dll, name: imported, iat: iat + i * 4 });
      }
      if (!ended) throw new Error(`Unterminated DLL import thunks: ${name}`);
    }
    if (!terminated) throw new Error(`Unterminated DLL import directory: ${name}`);
  }
  return { image, view, preferredBase: raw.getUint32(opt + 28, true), entryRva, imports, dlls, directory, range, executable };
}
function relocateGuestDll(pe: GuestDllPe, base: number, name: string): void {
  if (base === pe.preferredBase) return;
  const [rva, size] = pe.directory(5);
  if (!rva) throw new Error(`DLL address conflict without valid relocations: ${name}`);
  for (let block = rva; block < rva + size;) {
    if (block + 8 > rva + size) throw new Error(`Truncated DLL relocation: ${name}`);
    const page = pe.view.getUint32(block, true), bytes = pe.view.getUint32(block + 4, true);
    if (bytes < 8 || bytes % 2 || block + bytes > rva + size) throw new Error(`Invalid DLL relocation block: ${name}`);
    for (let record = block + 8; record < block + bytes; record += 2) {
      const item = pe.view.getUint16(record, true), type = item >>> 12, target = page + (item & 4095);
      if (!type) continue;
      if (type !== 3) throw new Error(`Unsupported DLL relocation type ${type}: ${name}`);
      pe.range(target, 4, 'relocation target');
      pe.view.setUint32(target, pe.view.getUint32(target, true) + base - pe.preferredBase, true);
    }
    block += bytes;
  }
}
function guestDllExports(pe: GuestDllPe, base: number, name: string): Map<string, number> {
  const exports = new Map<string, number>(), [rva, size] = pe.directory(0);
  if (!rva) return exports;
  if (size < 40) throw new Error(`Invalid DLL export directory: ${name}`);
  const v = pe.view, ordinalBase = v.getUint32(rva + 16, true), count = v.getUint32(rva + 20, true), names = v.getUint32(rva + 24, true);
  const functions = v.getUint32(rva + 28, true), nameTable = v.getUint32(rva + 32, true), ordinals = v.getUint32(rva + 36, true);
  pe.range(functions, count * 4, 'export functions');
  if (names) { pe.range(nameTable, names * 4, 'export names'); pe.range(ordinals, names * 2, 'export ordinals'); }
  const addresses: number[] = [];
  for (let i = 0; i < count; i++) {
    const target = v.getUint32(functions + i * 4, true);
    if (target >= rva && target < rva + size) throw new Error(`Forwarded native DLL export unsupported: ${name}!ord${ordinalBase + i}`);
    if (target) { pe.range(target, 1, 'export target'); exports.set(`ord${ordinalBase + i}`, base + target); }
    addresses.push(target ? base + target : 0);
  }
  for (let i = 0; i < names; i++) {
    const ordinal = v.getUint16(ordinals + i * 2, true);
    if (ordinal >= count) throw new Error(`Invalid DLL export ordinal: ${name}`);
    const exportedName = readGuestDllCString(pe.image, v.getUint32(nameTable + i * 4, true), pe.range);
    if (addresses[ordinal]) exports.set(exportedName, addresses[ordinal]!);
  }
  return exports;
}
function guestDllTls(pe: GuestDllPe, base: number, name: string) {
  const [rva, size] = pe.directory(9);
  const result = { indexAddress: 0, template: new Uint8Array(0), zeroFill: 0, callbacks: [] as number[], alignment: 1 };
  if (!rva) return result;
  if (size < 24) throw new Error(`Invalid native DLL TLS directory: ${name}`);
  const v = pe.view, start = v.getUint32(rva, true), end = v.getUint32(rva + 4, true), index = v.getUint32(rva + 8, true);
  const callbacks = v.getUint32(rva + 12, true), zeroFill = v.getUint32(rva + 16, true), characteristics = v.getUint32(rva + 20, true);
  if (!index || end < start || !!start !== !!end || end - start + zeroFill > 16 * 1024 * 1024 ||
      (characteristics & ~0x00f00000) || ((characteristics >>> 20) & 15) === 15)
    throw new Error(`Unsupported or invalid native DLL TLS layout: ${name}`);
  pe.range(index - base, 4, 'TLS index');
  if (start) pe.range(start - base, end - start, 'TLS template');
  result.indexAddress = index; result.template = start ? pe.image.slice(start - base, end - base) : new Uint8Array(0);
  result.zeroFill = zeroFill;
  const alignment = (characteristics >>> 20) & 15; result.alignment = alignment ? 2 ** (alignment - 1) : 1;
  if (callbacks) {
    let ended = false;
    for (let i = 0; i < 1024; i++) {
      pe.range(callbacks - base + i * 4, 4, 'TLS callbacks');
      const address = v.getUint32(callbacks - base + i * 4, true);
      if (!address) { ended = true; break; }
      if (!pe.executable(address - base)) throw new Error(`Invalid native DLL TLS callback: ${name}`);
      result.callbacks.push(address);
    }
    if (!ended) throw new Error(`Unterminated native DLL TLS callbacks: ${name}`);
  }
  return result;
}
function readGuestDllCString(bytes: Uint8Array, offset: number, range: GuestDllPe['range']): string {
  let result = '';
  for (let i = 0; i < 4096; i++) {
    range(offset + i, 1, 'string');
    if (!bytes[offset + i]) return result;
    result += String.fromCharCode(bytes[offset + i]!);
  }
  throw new Error('Unterminated native DLL string');
}
function putGuestDllU32(bytes: Uint8Array, offset: number, value: number): void {
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint32(offset, value, true);
}

// Authored loader thunks. All calls execute in the current real guest context, never on the host.
function append32(code: number[], value: number): void { code.push(value & 255, value >>> 8 & 255, value >>> 16 & 255, value >>> 24); }
function patch32(code: number[], at: number, value: number): void { for (let i = 0; i < 4; i++) code[at + i] = value >>> (8 * i) & 255; }
function appendLoaderAcquire(code: number[]): void {
  const retry = code.length;
  code.push(0xfa, 0x83, 0x3d); append32(code, GUEST_DLL_LOADER_OWNER); code.push(0, 0x74, 8);
  code.push(0xfb, 0xcd, 0x30, 0xe9); append32(code, retry - (code.length + 4));
  code.push(0xa1); append32(code, HYPERCALL_THREAD_CURRENT); code.push(0x40, 0xa3); append32(code, GUEST_DLL_LOADER_OWNER);
  code.push(0xfb);
}
function appendLoaderRelease(code: number[]): void {
  code.push(0xfa, 0xc7, 0x05); append32(code, GUEST_DLL_LOADER_OWNER); append32(code, 0); code.push(0xfb);
}
function appendThreadDllState(code: number[], state: number): void {
  code.push(0xa1); append32(code, HYPERCALL_THREAD_CURRENT);
  code.push(0xc7, 0x04, 0x85); append32(code, GUEST_THREAD_DLL_STATE); append32(code, state);
}
function appendDllCall(code: number[], module: LoadedGuestDll, address: number, reason: number, reserved: number): void {
  for (const value of [reserved, reason, module.base]) { code.push(0x68); append32(code, value); }
  code.push(0xb8); append32(code, address); code.push(0xff, 0xd0);
}
