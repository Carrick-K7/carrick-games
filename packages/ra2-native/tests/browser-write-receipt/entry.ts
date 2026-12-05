// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetic PE on actual pinned CPU, real NativeFileProvider/IndexedDB store. NOT original RA2.
import { V86 } from '../../src/vendor/v86-browser.mjs';
import { VmCore, type VmAudioSink } from '../../src/upstream/adapter/vmCore';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import { NativeFileProvider } from '../../src/files';
import { NativeWriteError } from '../../src/nativeWriteError';
import { openNativeSaveDatabase } from '../../src/saves';
import { nativeSaveSha256, type NativeSaveIdentity } from '../../src/saveBackup';
import { encodeCompoundStorage } from '../../src/compoundStorage';
import { HYPERCALL_EAX, HYPERCALL_REQUEST } from '../../src/upstream/vm86/pe';
import type { SupportedGame } from '../../src/upstream/games/catalog';
import { ABI, DATA, program, type Boundary } from './program';
function check(value: unknown, reason: string): asserts value { if (!value) throw new Error(reason); }
const delay = (ms: number) => new Promise<void>(yes => setTimeout(yes, ms));
function deferred() { let resolve!: () => void; const promise = new Promise<void>(yes => { resolve = yes; }); return { promise, resolve }; }
async function until(condition: () => boolean, reason: string) {
  const deadline = performance.now() + 12000;
  while (!condition()) { if (performance.now() >= deadline) throw new Error(`Timeout: ${reason}`); await delay(5); }
}
const identity: NativeSaveIdentity = { game: 'ra2', executable: { name: 'receipt.exe', sha256: '1'.repeat(64) }, runtime: { id: 'synthetic-write-receipt', version: '1', sha256: '2'.repeat(64) }, mod: { id: 'none', sha256: null } };
export interface Case { boundary: Boundary; fault?: 'success' | 'quota' | 'stale' | 'io' | 'readonly'; lifecycle?: 'normal' | 'pause' | 'destroy'; cleanMode?: number }
export async function runReceiptCase(options: Case) {
  check(typeof window === 'object' && typeof process === 'undefined', 'Must execute in an actual browser realm');
  const fault = options.fault ?? 'success', lifecycle = options.lifecycle ?? 'normal';
  const db = await openNativeSaveDatabase(), session = await db.createSession(identity, 'SYNTHETIC durable receipt');
  const writer = await db.adoptWriter(session.metadata.sessionId, 0), hold = deferred(), entered = deferred();
  let submissions = 0, providerSettled = false, committed = false, destroyed = false, writesAfterFree = 0, audioPaused = false;
  let emulator!: V86;
  const statuses: string[] = [];
  const initial = options.cleanMode === undefined ? undefined : encodeCompoundStorage({ kind: 'storage', name: 'Root Entry', children: [{ kind: 'stream', name: 'Data', data: Uint8Array.of(7, 8, 9) }] });
  const files = new NativeFileProvider('Synthetic native persistence', [], { durability: 'persistent', async commit(path, bytes) {
    submissions++; entered.resolve(); await hold.promise;
    try {
      if (fault === 'quota') throw new DOMException('Injected quota at actual guest boundary', 'QuotaExceededError');
      if (fault === 'io') throw new Error('Injected provider I/O failure');
      if (fault === 'readonly') throw new NativeWriteError('readonly', 'Injected readonly volume');
      await writer.commit(path, bytes); committed = true;
    } finally { providerSettled = true; }
  } }, initial ? new Map([['receipt.sav', initial]]) : undefined);
  const unexpectedAudio = (): never => { throw new Error('Audio PCM is outside this synthetic PE fixture'); };
  const audio: VmAudioSink = { setMasterVolume() {}, stopAll() {}, async setPresentationPaused(paused: boolean) { audioPaused = paused; }, async destroy() {},
    createBuffer: unexpectedAudio, duplicateBuffer: unexpectedAudio, setFormat: unexpectedAudio, writeBuffer: unexpectedAudio,
    play: unexpectedAudio, stop: unexpectedAudio, setCurrentPosition: unexpectedAudio, setVolume: unexpectedAudio,
    setPan: unexpectedAudio, setFrequency: unexpectedAudio, getState: unexpectedAudio, releaseBuffer: unexpectedAudio };
  const game: SupportedGame = { id: 'ra2', title: 'Synthetic receipt PE — NOT RA2', folder: 'synthetic', executable: 'receipt.exe',
    argBytes(dll, name) { return ABI[`${dll.toUpperCase()}!${name}`]; }, abi: ABI,
    shimProfile: {}, preloadFiles: [], guestMemoryBytes: 32 * 1024 ** 2, stackTop: 0x700000, heapBase: 0x700000, arenaTop: 0xe00000 };
  const platform = createRa2VmPlatform({ audio, wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', fastFileRead: false,
    async fetchBytes(url) { const response = await fetch(url); check(response.ok, 'firmware fetch'); return new Uint8Array(await response.arrayBuffer()); }, scheduleFrame(emit) { emit(); },
    createEmulator(config) {
      emulator = new V86(config);
      const write = emulator.write_memory.bind(emulator), destroy = emulator.destroy.bind(emulator);
      emulator.write_memory = (bytes, address) => { if (destroyed) writesAfterFree++; return write(bytes, address); };
      emulator.destroy = async () => { await destroy(); destroyed = true; };
      return emulator;
    },
  });
  const core = new VmCore({ onStatus(status) { if (['error', 'blocked'].includes(status.phase)) statuses.push(`${status.phase}: ${status.detail}`); } }, { game, files, executableBytes: program(options.boundary, options.cleanMode) }, platform);
  const u32 = (at: number) => new DataView(emulator.read_memory(at, 4).slice().buffer).getUint32(0, true);
  let closing: Promise<void> | undefined, closeError = '', marker = 0, result = 0, lastError = 0, heldRequest = 0, coldSha256: string | null = null;
  try {
    await core.start();
    if (options.cleanMode !== undefined) {
      await until(() => u32(DATA) === 1 || statuses.length > 0, 'clean guest Commit');
      check(statuses.length === 0, statuses.join('\n')); marker = u32(DATA); result = u32(DATA + 28);
      check(marker === 1 && result === 0 && submissions === 0, 'Clean read/Commit must not submit a write');
      check((await db.readSnapshot(session.metadata.sessionId))!.metadata.revision === 0, 'Clean load changed IDB revision');
    } else {
      await until(() => submissions > 0 || statuses.length > 0, 'write entered');
      check(statuses.length === 0, statuses.join('\n'));
      check(submissions === 1, 'Exactly one provider transaction'); check(u32(DATA + 40) === 0x1111, 'Guest reached true Commit boundary');
      heldRequest = u32(HYPERCALL_REQUEST); const heldEax = u32(HYPERCALL_EAX);
      check(heldRequest !== 0 && u32(DATA) === 0, 'Held commit cannot return to guest marker');
      await delay(50); check(u32(DATA) === 0 && u32(HYPERCALL_REQUEST) === heldRequest, 'Guest executed after an uncommitted receipt');
      check(files.exportWrites().size === 0 && await files.read('receipt.sav') === null, 'Uncommitted provider snapshot became public');
      if (fault === 'stale') await db.adoptWriter(session.metadata.sessionId, 0); // real CAS rejection, no auto-adopt by old writer
      const replacement = new NativeFileProvider('replacement', []);
      let rejectedReplacement = false; try { core.setFileProvider(replacement); } catch { rejectedReplacement = true; }
      check(rejectedReplacement, 'Pending receipt permitted provider ABA replacement');
      if (lifecycle === 'pause') {
        await core.setPresentationPaused(true); check(!emulator.is_running() && audioPaused, 'Pause failed to stop CPU/audio without I/O');
        const instructions = emulator.get_instruction_counter(); hold.resolve(); await until(() => providerSettled, 'provider settles while paused'); await delay(40);
        check(u32(DATA) === 0 && u32(HYPERCALL_REQUEST) === heldRequest && u32(HYPERCALL_EAX) === heldEax, 'Paused completion wrote guest return memory');
        check(emulator.get_instruction_counter() === instructions, 'CPU advanced while paused');
        await core.setPresentationPaused(false);
      } else if (lifecycle === 'destroy') {
        closing = core.destroy(); void closing.catch(() => {}); await until(() => destroyed, 'destroy releases actual CPU before held IO');
        const inner = core as unknown as { handling: boolean };
        await until(() => !inner.handling, 'destroy releases guest continuation waiter'); hold.resolve();
        try { await closing; } catch (error) { closeError = String(error); }
        check(writesAfterFree === 0, 'Late provider completion wrote released guest memory');
        check(fault === 'success' ? closeError === '' : closeError !== '', 'Destroy must propagate unobserved transaction failure');
      } else hold.resolve();
      if (lifecycle !== 'destroy') {
        await until(() => u32(DATA) === 1 || statuses.length > 0, 'actual guest return marker'); check(statuses.length === 0, statuses.join('\n'));
        marker = u32(DATA); result = u32(DATA + 28); lastError = u32(DATA + 32);
        const com = options.boundary.includes('.'), legacy = options.boundary === '_lclose';
        const codes = { quota: [0x80030070, 112], stale: [0x80030101, 33], io: [0x8003001d, 29], readonly: [0x80030005, 5] } as const;
        const expected = fault === 'success' ? (com || legacy ? 0 : 1) : com ? codes[fault][0] : legacy ? 0xffffffff : 0;
        check(result === expected, `Guest return ${result.toString(16)} != ${expected.toString(16)}`);
        if (!com) check(lastError === (fault === 'success' ? 0 : codes[fault][1]), 'Guest GetLastError mismatch');
      }
      const snapshot = await db.readSnapshot(session.metadata.sessionId); check(snapshot, 'Session missing');
      check(snapshot.metadata.revision === (fault === 'success' ? 1 : 0), 'Real transaction revision did not match guest outcome');
      check(files.exportWrites().size === (fault === 'success' ? 1 : 0), 'Failed snapshot leaked through exportWrites');
      if (fault === 'success') { check(committed, 'Success preceded actual writer commit'); coldSha256 = await nativeSaveSha256(snapshot.files.get('receipt.sav')!); }
      check(submissions === 1, 'Duplicate provider commit');
    }
  } finally {
    hold.resolve();
    if (!closing) { closing = core.destroy(); try { await closing; } catch (error) { closeError = String(error); } }
    db.close();
  }
  check(destroyed && writesAfterFree === 0, 'CPU cleanup failed'); check(statuses.length === 0, statuses.join('\n'));
  if (fault === 'success') check(closeError === '', `Successful close failed: ${closeError}`);
  return { ...options, fault, lifecycle, passed: true, marker, result, lastError, heldRequest, submissions, committed, closeError,
    destroyed, writesAfterFree, sessionId: session.metadata.sessionId, coldSha256 };
}
export async function coldRead(expected: { sessionId: string; coldSha256: string }[]) {
  const db = await openNativeSaveDatabase();
  try {
    for (const item of expected) {
      const snapshot = await db.readSnapshot(item.sessionId); check(snapshot, 'Fresh browser lost native committed session');
      check(snapshot.metadata.revision === 1 && await nativeSaveSha256(snapshot.files.get('receipt.sav')!) === item.coldSha256, 'Fresh browser committed bytes/revision mismatch');
    }
    return { passed: true, sessions: expected.length };
  } finally { db.close(); }
}
