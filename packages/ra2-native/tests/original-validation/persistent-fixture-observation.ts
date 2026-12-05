// SPDX-License-Identifier: GPL-3.0-or-later
// Serialized private instrumentation. Only the explicitly armed host writer is delayed.
// Guest bytes, callback dispatch, HRESULT/BOOL, IDB requests and transaction outcomes are unchanged.
export async function installPersistentObservation({srcRoot, browserGeneration}: {srcRoot: string; browserGeneration: number}) {
  const [{IndexedDBNativeSaves}, {NativeFileProvider}, {VmCore}, {NativeSession}, abi, {readSaveFileLastWriteTime}] = await Promise.all([
    import(/* @vite-ignore */ `/@fs${srcRoot}/saves.ts`),
    import(/* @vite-ignore */ `/@fs${srcRoot}/files.ts`),
    import(/* @vite-ignore */ `/@fs${srcRoot}/upstream/adapter/vmCore.ts`),
    import(/* @vite-ignore */ `/@fs${srcRoot}/session.ts`),
    import(/* @vite-ignore */ `/@fs${srcRoot}/upstream/vm86/pe.ts`),
    import(/* @vite-ignore */ `/@fs${srcRoot}/upstream/adapter/saveTransfer.ts`),
  ]);
  const global = globalThis as any, g = global.__sessionTrace;
  const p: any = {browserGeneration, events: [], next: 0, writer: null, store: null, activeCommit: null, hold: null, monitor: false, missionSavedVisible: false};
  global.__persistent = p;
  const event = (type: string, detail: any = {}) => { const value = {seq: ++p.next, at: performance.now(), wall: Date.now(), browserGeneration, type, ...detail}; p.events.push(value); return value; };
  const errorData = (e: any) => ({name: e?.name, message: String(e?.message ?? e), kind: e?.kind});
  const hash = async (bytes: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const filetime = (value: bigint | null) => value === null ? null : {ticks: value.toString(), iso: new Date(Number(value / 10000n - 11644473600000n)).toISOString()};
  const summaries = async (files: Iterable<[string, Uint8Array]>) => Promise.all([...files].map(async ([path, bytes]) => ({path, bytes: bytes.length, sha256: await hash(bytes), lastSaveTime: /\.sav$/i.test(path) ? filetime(readSaveFileLastWriteTime(bytes)) : null})));

  const txIds = new WeakMap<IDBTransaction, number>();
  const transaction = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function(...args: any[]) {
    const tx: IDBTransaction = (transaction as any).apply(this, args);
    if (this.name === 'cg-red-homestead-native-v1') {
      const opened = event('idb-transaction-open', {mode: tx.mode, stores: Array.from(tx.objectStoreNames), commit: p.activeCommit});
      txIds.set(tx, opened.seq);
      tx.addEventListener('complete', () => event('idb-transaction-complete', {tx: opened.seq, mode: tx.mode, commit: opened.commit}));
      tx.addEventListener('abort', () => event('idb-transaction-abort', {tx: opened.seq, error: errorData(tx.error), commit: opened.commit}));
      tx.addEventListener('error', () => event('idb-transaction-error', {tx: opened.seq, error: errorData(tx.error), commit: opened.commit}));
    }
    return tx;
  } as any;
  for (const method of ['put', 'add'] as const) {
    const original = IDBObjectStore.prototype[method];
    IDBObjectStore.prototype[method] = function(...args: any[]) {
      const request: IDBRequest = (original as any).apply(this, args), tx = txIds.get(this.transaction);
      if (tx !== undefined) {
        const row = args[0];
        const started = event('idb-request', {tx, store: this.name, method, revision: row?.current?.metadata?.revision ?? row?.revision, sessionId: row?.sessionId});
        request.addEventListener('success', () => event('idb-request-success', {tx, request: started.seq}));
        request.addEventListener('error', () => event('idb-request-error', {tx, request: started.seq, error: errorData(request.error)}));
      }
      return request;
    } as any;
  }

  const adopt = IndexedDBNativeSaves.prototype.adoptWriter;
  IndexedDBNativeSaves.prototype.adoptWriter = async function(...args: any[]) {
    const writer = await adopt.apply(this, args); p.store = this; p.writer = writer;
    event('writer-adopted', {sessionId: writer.sessionId, revision: writer.revision});
    const commit = writer.commit;
    writer.commit = async function(path: string, bytes: Uint8Array) {
      const requested = event('store-commit-request', {path, bytes: bytes.length, sessionId: writer.sessionId, revision: writer.revision, nativeCall: g.tail.at(-1) ? {...g.tail.at(-1)} : null});
      const hold = p.hold;
      if (hold?.state === 'armed' && /^save[^/]*\.sav$/i.test(path)) {
        hold.state = 'held'; hold.commit = requested.seq; hold.path = path;
        event('controlled-host-hold-enter', {commit: requested.seq, path, semantics: 'Delay real NativeWriteStore.commit invocation; no transaction has yet been sent'});
        await hold.promise;
      }
      p.activeCommit = requested.seq;
      event('store-commit-invoke', {commit: requested.seq, path});
      try { const result = await commit.call(this, path, bytes); event('store-commit-resolved', {commit: requested.seq, path, revision: writer.revision}); return result; }
      catch (error) { event('store-commit-rejected', {commit: requested.seq, path, error: errorData(error)}); throw error; }
      finally { p.activeCommit = null; }
    };
    return writer;
  };
  const providerWrite = NativeFileProvider.prototype.write;
  NativeFileProvider.prototype.write = function(path: string, bytes: Uint8Array) {
    const operation = providerWrite.call(this, path, bytes);
    if (/\.sav$|(?:^|[/\\])ra2\.ini$/i.test(path)) {
      const requested = event('provider-write-request', {path, bytes: bytes.length});
      void operation.then(() => event('provider-write-resolved', {request: requested.seq, path}), (error: unknown) => event('provider-write-rejected', {request: requested.seq, path, error: errorData(error)}));
    }
    return operation;
  };

  const start = VmCore.prototype.start;
  VmCore.prototype.start = function(...args: any[]) {
    const factory = this.platform.createShim;
    this.platform.createShim = (...factoryArgs: any[]) => {
      const shim = factory(...factoryArgs), emulator = factoryArgs[0];
      const read32 = (address: number) => new DataView(emulator.read_memory(address, 4).slice().buffer).getUint32(0, true);
      const string = (address: number, wide = false, count = 260) => {
        const bytes = emulator.read_memory(address, count * (wide ? 2 : 1)); let value = '';
        for (let i = 0; i < bytes.length; i += wide ? 2 : 1) { const c = wide ? bytes[i] | bytes[i + 1] << 8 : bytes[i]; if (!c) break; value += String.fromCharCode(c); } return value;
      };
      const tracked = (key: string) => /OLE32\.DLL!I(?:Storage|Stream|PropertyStorage)\.Commit$|KERNEL32\.DLL!(?:FlushFileBuffers|CloseHandle)$/.test(key);
      let prepared: any = null; const findPatterns = new Map<number, string>();
      const prepare = shim.prepareGuestThreadReturn;
      shim.prepareGuestThreadReturn = function(call: any, result: any) {
        const returned = prepare.call(this, call, result);
        if (tracked(call.imported.key)) {
          prepared = event('native-return-prepared', {key: call.imported.key, args: [...call.args], eax: result.eax >>> 0, stack: call.stack, returnAddress: read32(call.stack), thread: read32(abi.HYPERCALL_THREAD_CURRENT)});
        } else prepared = null;
        if (/KERNEL32\.DLL!Find(?:FirstFile(?:Ex)?|NextFile)[AW]$/.test(call.imported.key)) {
          const first = call.imported.key.includes('FindFirst'), success = first ? (result.eax >>> 0) !== 0xffffffff : result.eax !== 0;
          if (success) {
            const wide = call.imported.key.endsWith('W'), pointer = call.args[call.imported.key.includes('FileEx') ? 2 : 1];
            const pattern = first ? string(call.args[0], wide) : findPatterns.get(call.args[0]); if (first) findPatterns.set(result.eax >>> 0, pattern);
            const name = string(pointer + 44, wide), time = BigInt(read32(pointer + 20)) | BigInt(read32(pointer + 24)) << 32n;
            if (/\.sav$/i.test(name)) event('find-save-return', {key: call.imported.key, name, pattern, eax: result.eax >>> 0, bytes: read32(pointer + 32), lastWriteTime: filetime(time)});
          }
        }
        return returned;
      };
      const signal = emulator.serial0_send;
      emulator.serial0_send = function(...signalArgs: any[]) {
        const released = prepared && read32(abi.HYPERCALL_REQUEST) === 0 ? {prepared: prepared.seq, key: prepared.key, eax: read32(abi.HYPERCALL_EAX), lastError: read32(abi.HYPERCALL_LAST_ERROR), request: 0, thread: read32(abi.HYPERCALL_THREAD_CURRENT)} : null;
        const value = signal.apply(this, signalArgs);
        if (released) { event('native-return-release', {...released, meaning: 'Original serial0_send completed after native return slots were published; not an instruction-consumption probe'}); prepared = null; }
        return value;
      };
      return shim;
    };
    return start.apply(this, args);
  };
  const draw = NativeSession.prototype.draw;
  NativeSession.prototype.draw = function(...args: any[]) {
    const result = draw.apply(this, args);
    if (p.monitor && g.core?.shim) {
      const controls = g.core.shim.inspectVisibleControlContent();
      const visible = controls.some((c: any) => c.displayText === 'Mission Saved');
      if (visible !== p.missionSavedVisible) { p.missionSavedVisible = visible; event('mission-saved-visible', {visible, presentedFrames: this.presentedFrames, controls}); }
    }
    return result;
  };
  global.__persistentArmHold = () => {
    if (g.session?.shellPage !== 'GUI:SaveMissionMenu' || g.core.shim.inspectVisibleControlContent().some((c: any) => c.displayText === 'Mission Saved')) throw new Error('Arm only in original manual Save dialog before Save click');
    if (p.hold && p.hold.state !== 'released') throw new Error('A hold is already active');
    let release!: () => void; const promise = new Promise<void>(yes => { release = yes; });
    p.hold = {state: 'armed', promise, release}; p.monitor = true; event('controlled-host-hold-armed');
  };
  global.__persistentReleaseHold = () => {
    if (!p.hold || !['armed', 'held'].includes(p.hold.state)) return false;
    event('controlled-host-hold-release', {commit: p.hold.commit, path: p.hold.path}); p.hold.state = 'released'; p.hold.release(); return true;
  };
  global.__persistentReadDurable = async (includeBytes = false) => {
    if (!p.store || !p.writer) return null;
    const saved = await p.store.readSnapshot(p.writer.sessionId); if (!saved) throw new Error('Durable session missing');
    const files = await summaries(saved.files);
    if (includeBytes) for (const file of files as any[]) {
      const bytes = saved.files.get(file.path); let binary = ''; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); file.base64 = btoa(binary);
    }
    return {metadata: saved.metadata, files};
  };
  global.__persistentSnapshot = async (label: string) => {
    const result = await global.__playSnapshot(label);
    result.persistence = {browserGeneration, sessionId: p.writer?.sessionId, revision: p.writer?.revision, hold: p.hold ? {state: p.hold.state, commit: p.hold.commit, path: p.hold.path} : null, missionSavedVisible: p.missionSavedVisible, events: [...p.events]};
    result.committedFiles = g.session ? await summaries(g.session.files.exportWrites()) : [];
    return result;
  };
  event('observer-installed');
}
