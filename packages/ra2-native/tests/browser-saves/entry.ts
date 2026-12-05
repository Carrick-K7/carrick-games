// SPDX-License-Identifier: GPL-3.0-or-later
// SYNTHETIC bytes only. No original game runtime, installation or valid RA2 save is used here.
import { NativeFileProvider, NATIVE_FILE_LIMITS } from '../../src/files.js';
import { NATIVE_SAVE_DATABASE, openNativeSaveDatabase, type IndexedDBNativeSaves, type NativeSessionWriter } from '../../src/saves.js';
import { NATIVE_BACKUP_LIMITS, decodeNativeSaveBackup, nativeSaveSha256, type NativeSaveIdentity } from '../../src/saveBackup.js';
const identity: NativeSaveIdentity = { game: 'ra2', executable: { name: 'game.exe', sha256: '1'.repeat(64) }, runtime: { id: 'synthetic-browser-tests', version: 'fixture-1', sha256: '2'.repeat(64) }, mod: { id: 'none', sha256: null } };
const synthetic = new Uint8Array([0, 255, 128, 16, 83, 89, 78, 84, 72, 69, 84, 73, 67]);
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
function equal(actual: unknown, expected: unknown, message: string): void { assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}: ${JSON.stringify(actual)} !== ${JSON.stringify(expected)}`); }
async function rejects(operation: Promise<unknown>, text?: string): Promise<string> {
  try { await operation; } catch (error) { const message = String(error); if (text) assert(message.includes(text), `Expected ${text}, got ${message}`); return message; }
  throw new Error(`Expected rejection ${text ?? ''}`);
}
function trackAbortListeners(signal: AbortSignal): { count: () => number; restore: () => void } {
  const add = signal.addEventListener, remove = signal.removeEventListener;
  const listeners = new Set<EventListenerOrEventListenerObject>();
  signal.addEventListener = function (...args: Parameters<AbortSignal['addEventListener']>) { if (args[0] === 'abort') listeners.add(args[1]); add.apply(this, args); };
  signal.removeEventListener = function (...args: Parameters<AbortSignal['removeEventListener']>) { if (args[0] === 'abort') listeners.delete(args[1]); remove.apply(this, args); };
  return { count: () => listeners.size, restore: () => { signal.addEventListener = add; signal.removeEventListener = remove; } };
}
async function readWriterFence(): Promise<unknown> {
  const raw = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open(NATIVE_SAVE_DATABASE, 1); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  try {
    return await new Promise((resolve, reject) => {
      const tx = raw.transaction('control', 'readonly'), request = tx.objectStore('control').get('writer');
      tx.oncomplete = () => resolve(request.result); tx.onabort = () => reject(tx.error);
    });
  } finally { raw.close(); }
}
let db: IndexedDBNativeSaves, writer: NativeSessionWriter;
export async function seed(): Promise<{ sessionId: string; revision: number }> {
  db = await openNativeSaveDatabase();
  const session = await db.createSession(identity, 'SYNTHETIC cold browser persistence');
  writer = await db.adoptWriter(session.metadata.sessionId, 0);
  const original = new Uint8Array([222, 173, 190, 239, 19, 37]);
  const files = ['game.exe', 'ra2.mix', 'blowfish.dll', 'ra2.lcf', 'ra2.ini', 'original.sav'].map(path => ({ path, file: new Blob([original]) }));
  const provider = new NativeFileProvider('SYNTHETIC read-only installation', files, writer, session.files);
  await provider.read('game.exe'); await provider.read('original.sav');
  equal((await db.readSnapshot(session.metadata.sessionId))!.files.size, 0, 'Reading originals does not persist them');
  const pending = provider.write('Save/Synthetic.SAV', synthetic);
  assert(await provider.read('save/synthetic.sav') === null, 'Uncommitted file became visible');
  await pending; await provider.write('RA2.INI', new Uint8Array([91, 83, 121, 110, 93])); await provider.flush(); await writer.flush();
  equal([...provider.exportWrites().keys()].sort(), ['ra2.ini', 'save/synthetic.sav'], 'Original installation must not enter save overlay');
  for (const file of files) equal([...new Uint8Array(await file.file.arrayBuffer())], [...original], 'Installation Blob changed');
  const backup = await decodeNativeSaveBackup(await db.exportBackup(session.metadata.sessionId));
  equal(backup.files.map(file => file.path).sort(), ['ra2.ini', 'save/synthetic.sav'], 'Backup contained original files');
  assert(backup.files.every(file => !file.bytes.every((byte, index) => byte === original[index])), 'Backup copied installation bytes');
  equal((await indexedDB.databases()).map(item => item.name), [NATIVE_SAVE_DATABASE], 'Unexpected database access or migration');
  return { sessionId: session.metadata.sessionId, revision: writer.revision };
}
export async function coldRead(sessionId: string): Promise<{ sessionId: string; revision: number }> {
  db = await openNativeSaveDatabase();
  const snapshot = await db.readSnapshot(sessionId); assert(snapshot, 'Cold context lost session');
  equal([...snapshot.files.get('save/synthetic.sav')!], [...synthetic], 'Cold opaque bytes mismatch');
  equal(snapshot.metadata.identity, identity, 'Cold runtime/exe/mod identity mismatch');
  const savedBackup = await db.readBackup(sessionId); assert(savedBackup, 'Missing explicit backup');
  equal(savedBackup.metadata.revision, 1, 'Backup must be last successful revision');
  equal([...savedBackup.files.get('save/synthetic.sav')!], [...synthetic], 'Cold backup bytes mismatch');
  return { sessionId, revision: snapshot.metadata.revision };
}
export async function adopt(sessionId: string, revision: number): Promise<void> { db ??= await openNativeSaveDatabase(); writer = await db.adoptWriter(sessionId, revision); }
export async function raceCommit(value: number): Promise<{ ok: boolean; revision: number; error?: string }> {
  try { await writer.commit('race.sav', new Uint8Array([value])); await writer.flush(); return { ok: true, revision: writer.revision }; }
  catch (error) { return { ok: false, revision: writer.revision, error: String(error) }; }
}
export async function readOnlyPreflightDoesNotUnlock(sessionId: string): Promise<void> {
  const current = await db.readSnapshot(sessionId); assert(current, 'Session missing');
  const other = await db.createSession(identity, 'SYNTHETIC failed switch preflight');
  await db.readSnapshot(other.metadata.sessionId); await db.readBackup(sessionId);
  await rejects(db.adoptWriter(other.metadata.sessionId, 99), 'stale-writer');
  await writer.commit('after-preflight.sav', new Uint8Array([7])); await writer.flush();
  // The successful writer remains the owner despite read-only and failed-switch operations.
}
export async function raceSnapshot(sessionId: string): Promise<number[]> { return [...(await db.readSnapshot(sessionId))!.files.get('race.sav')!]; }
export async function testCases(): Promise<Array<{ name: string; passed: true }>> {
  db ??= await openNativeSaveDatabase();
  const results: Array<{ name: string; passed: true }> = [];
  async function test(name: string, action: () => Promise<void>): Promise<void> { await action(); results.push({ name, passed: true }); }
  async function fresh(label: string): Promise<{ sessionId: string; writer: NativeSessionWriter }> {
    const snapshot = await db.createSession(identity, `SYNTHETIC ${label}`);
    return { sessionId: snapshot.metadata.sessionId, writer: await db.adoptWriter(snapshot.metadata.sessionId, 0) };
  }
  await test('pre-aborted adoption performs no read or CAS and preserves the current writer', async () => {
    const old = await fresh('pre-aborted takeover'), before = await readWriterFence();
    const controller = new AbortController(), tracked = trackAbortListeners(controller.signal);
    const transaction = IDBDatabase.prototype.transaction; let transactions = 0;
    IDBDatabase.prototype.transaction = function (...args: Parameters<IDBDatabase['transaction']>) { transactions++; return transaction.apply(this, args); };
    try {
      controller.abort(); await rejects(db.adoptWriter(old.sessionId, 0, controller.signal), 'AbortError');
      equal(transactions, 0, 'Pre-aborted adoption opened a transaction'); equal(tracked.count(), 0, 'Pre-aborted adoption leaked a listener');
    } finally { IDBDatabase.prototype.transaction = transaction; tracked.restore(); }
    equal(await readWriterFence(), before, 'Pre-aborted adoption changed fence');
    await old.writer.commit('slot.sav', synthetic);
  });
  await test('cancelling at a real readonly request barrier prevents a late CAS takeover', async () => {
    const old = await fresh('readonly cancellation'), before = await readWriterFence();
    const controller = new AbortController(), tracked = trackAbortListeners(controller.signal);
    const get = IDBObjectStore.prototype.get, put = IDBObjectStore.prototype.put;
    let readSucceeded = false, fenceWrites = 0;
    IDBObjectStore.prototype.get = function (...args: Parameters<IDBObjectStore['get']>) {
      const request = get.apply(this, args);
      if (this.name === 'sessions' && this.transaction.mode === 'readonly') request.addEventListener('success', () => { readSucceeded = true; controller.abort(); });
      return request;
    };
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) { if (this.name === 'control') fenceWrites++; return put.apply(this, args); };
    try {
      await rejects(db.adoptWriter(old.sessionId, 0, controller.signal), 'AbortError');
      assert(readSucceeded, 'Readonly barrier was not exercised'); equal(fenceWrites, 0, 'Cancelled read advanced to a CAS write');
      equal(tracked.count(), 0, 'Readonly abort leaked a cancellation listener');
    } finally { IDBObjectStore.prototype.get = get; IDBObjectStore.prototype.put = put; tracked.restore(); }
    equal(await readWriterFence(), before, 'Readonly cancellation changed fence'); await old.writer.commit('slot.sav', synthetic);
  });
  await test('cancelling while a genuine SHA-256 result is held cannot take over after hash completion', async () => {
    const target = await fresh('hash-held target'); await target.writer.commit('slot.sav', synthetic);
    const old = await fresh('hash-held live writer'), before = await readWriterFence();
    const controller = new AbortController(), tracked = trackAbortListeners(controller.signal);
    let enter!: () => void, release!: () => void, fenceWrites = 0;
    const entered = new Promise<void>(resolve => { enter = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
    const digest = SubtleCrypto.prototype.digest, put = IDBObjectStore.prototype.put;
    SubtleCrypto.prototype.digest = async function (...args: Parameters<SubtleCrypto['digest']>) { const result = await digest.apply(this, args); enter(); await held; return result; };
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) { if (this.name === 'control') fenceWrites++; return put.apply(this, args); };
    try {
      const rejection = rejects(db.adoptWriter(target.sessionId, 1, controller.signal), 'AbortError');
      await entered; equal(tracked.count(), 0, 'Completed readonly transaction retained its listener');
      controller.abort(); release(); await rejection;
      equal(fenceWrites, 0, 'Cancelled hash validation was followed by a CAS write'); equal(tracked.count(), 0, 'Held hash cancellation leaked a listener');
    } finally { release(); SubtleCrypto.prototype.digest = digest; IDBObjectStore.prototype.put = put; tracked.restore(); }
    equal(await readWriterFence(), before, 'Hash cancellation replaced the active world fence');
    equal((await db.readSnapshot(target.sessionId))!.metadata.revision, 1, 'Hash cancellation changed target revision');
    await old.writer.commit('still-live.sav', synthetic);
  });
  await test('signal abort after CAS put success but before commit rolls back fence and returns no writer', async () => {
    const old = await fresh('CAS cancellation'), before = await readWriterFence();
    const controller = new AbortController(), tracked = trackAbortListeners(controller.signal);
    const put = IDBObjectStore.prototype.put; let putSucceeded = false, returned = false;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
      const request = put.apply(this, args);
      if (this.name === 'control') request.addEventListener('success', () => { putSucceeded = true; controller.abort(); });
      return request;
    };
    try {
      await rejects(db.adoptWriter(old.sessionId, 0, controller.signal).then(next => { returned = true; return next; }), 'AbortError');
      assert(putSucceeded, 'CAS put success barrier not reached'); assert(!returned, 'Aborted adoption returned a writer');
      equal(tracked.count(), 0, 'CAS abort leaked a listener');
    } finally { IDBObjectStore.prototype.put = put; tracked.restore(); }
    equal(await readWriterFence(), before, 'Aborted CAS changed the stored fence');
    await old.writer.commit('still-live.sav', synthetic);
  });
  await test('abort at the committed CAS complete event reports actual adoption, never fictional rollback', async () => {
    const old = await fresh('completion boundary cancellation');
    const controller = new AbortController(), tracked = trackAbortListeners(controller.signal);
    const transaction = IDBDatabase.prototype.transaction; let completed = false; let next!: NativeSessionWriter;
    IDBDatabase.prototype.transaction = function (...args: Parameters<IDBDatabase['transaction']>) {
      const tx = transaction.apply(this, args);
      if (this.name === NATIVE_SAVE_DATABASE && args[1] === 'readwrite') tx.addEventListener('complete', () => { completed = true; controller.abort(); });
      return tx;
    };
    try {
      next = await db.adoptWriter(old.sessionId, 0, controller.signal);
      assert(completed && controller.signal.aborted, 'Post-commit/pre-continuation abort was not exercised');
      equal(tracked.count(), 0, 'Successful adoption leaked a listener');
    } finally { IDBDatabase.prototype.transaction = transaction; tracked.restore(); }
    await rejects(old.writer.commit('old.sav', synthetic), 'stale-writer');
    await next.commit('new.sav', synthetic); await next.flush();
  });
  await test('aborting after successful adoption does not undo or regrant any writer fence', async () => {
    const old = await fresh('post-adoption cancellation');
    const controller = new AbortController(), tracked = trackAbortListeners(controller.signal);
    try {
      const next = await db.adoptWriter(old.sessionId, 0, controller.signal), committed = await readWriterFence();
      equal(tracked.count(), 0, 'Settled adoption retained a listener'); controller.abort();
      equal(await readWriterFence(), committed, 'Late abort modified a committed fence');
      await rejects(old.writer.commit('old.sav', synthetic), 'stale-writer');
      await next.commit('new.sav', synthetic); await next.flush();
      await rejects(old.writer.commit('retry.sav', synthetic), 'stale-writer');
    } finally { tracked.restore(); }
  });
  await test('commit resolves after transaction complete; provider exposes only committed bytes', async () => {
    const { sessionId, writer: local } = await fresh('completion ordering');
    let complete = false;
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: Parameters<IDBDatabase['transaction']>) {
      const tx = original.apply(this, args);
      if (this.name === NATIVE_SAVE_DATABASE && args[1] === 'readwrite') tx.addEventListener('complete', () => { complete = true; });
      return tx;
    };
    try {
      const provider = new NativeFileProvider('SYNTHETIC', [], local);
      const pending = provider.write('slot.sav', synthetic); assert(await provider.read('slot.sav') === null, 'Premature overlay');
      await pending; assert(complete, 'Commit resolved before transaction complete');
      await provider.flush(); equal([...((await db.readSnapshot(sessionId))!.files.get('slot.sav')!)], [...synthetic], 'Committed bytes');
    } finally { IDBDatabase.prototype.transaction = original; }
  });
  await test('abort after put request success rejects, preserves snapshot and prior backup', async () => {
    const { sessionId, writer: local } = await fresh('transaction abort');
    await local.commit('slot.sav', new Uint8Array([1])); await local.commit('slot.sav', new Uint8Array([2]));
    const snapshot = (await db.readSnapshot(sessionId))!;
    const provider = new NativeFileProvider('SYNTHETIC', [], local, snapshot.files);
    const put = IDBObjectStore.prototype.put; let requestSucceeded = false;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
      const request = put.apply(this, args);
      if (this.name === 'sessions') request.addEventListener('success', () => { requestSucceeded = true; this.transaction.abort(); });
      return request;
    };
    try { await rejects(provider.write('slot.sav', new Uint8Array([3]))); } finally { IDBObjectStore.prototype.put = put; }
    assert(requestSucceeded, 'Did not abort after actual request success');
    await rejects(local.flush()); await rejects(provider.flush());
    equal([...(await provider.read('slot.sav'))!], [2], 'Abort altered overlay');
    equal([...(await db.readSnapshot(sessionId))!.files.get('slot.sav')!], [2], 'Abort altered database');
    equal([...(await db.readBackup(sessionId))!.files.get('slot.sav')!], [1], 'Abort altered backup');
    equal(local.revision, 2, 'Abort advanced captured revision');
    await provider.write('slot.sav', new Uint8Array([4])); await provider.flush(); await local.flush();
  });
  await test('injected backend/quota errors reject and never claim a successful flush', async () => {
    const { sessionId, writer: local } = await fresh('backend failure');
    await local.commit('slot.sav', new Uint8Array([5]));
    for (const name of ['QuotaExceededError', 'UnknownError']) {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) { if (this.name === 'sessions') throw new DOMException('Synthetic backend failure', name); return put.apply(this, args); };
      try { await rejects(local.commit('slot.sav', new Uint8Array([6])), name); await rejects(local.flush(), name); }
      finally { IDBObjectStore.prototype.put = put; }
      equal((await db.readSnapshot(sessionId))!.metadata.revision, 1, 'Backend error advanced revision');
      equal([...(await db.readSnapshot(sessionId))!.files.get('slot.sav')!], [5], 'Backend error replaced valid snapshot');
    }
    await local.commit('slot.sav', new Uint8Array([7])); await local.flush();
    db.close(); await rejects(local.commit('slot.sav', new Uint8Array([8])), 'InvalidStateError');
    db = await openNativeSaveDatabase(); equal([...(await db.readSnapshot(sessionId))!.files.get('slot.sav')!], [7], 'Closed backend lost prior state');
  });
  await test('failed-path bookkeeping is bounded even when every backend write fails', async () => {
    const { sessionId, writer: local } = await fresh('failure budget');
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) { if (this.name === 'sessions') throw new DOMException('Synthetic full backend', 'QuotaExceededError'); return put.apply(this, args); };
    try {
      for (let index = 0; index < 129; index++) await rejects(local.commit(`${index}.sav`, synthetic), 'QuotaExceededError');
      await rejects(local.flush(), 'failure-budget');
    } finally { IDBObjectStore.prototype.put = put; }
    equal((await db.readSnapshot(sessionId))!.files.size, 0, 'Failed backend created files');
  });
  await test('snapshot reading cannot resurrect a fenced writer after switching sessions', async () => {
    const a = await fresh('first world'); await a.writer.commit('slot.sav', new Uint8Array([1]));
    const b = await fresh('second world'); await db.readSnapshot(a.sessionId);
    await rejects(a.writer.commit('slot.sav', new Uint8Array([9])), 'stale-writer');
    await rejects(a.writer.commit('slot.sav', new Uint8Array([10])), 'stale-writer');
    equal(a.writer.revision, 1, 'Stale writer silently refreshed revision');
    await b.writer.commit('slot.sav', new Uint8Array([2]));
  });
  await test('import and explicit backup recovery create new sessions, never overwrite or take writer fence', async () => {
    const { sessionId, writer: local } = await fresh('backup import');
    await local.commit('slot.sav', new Uint8Array([1])); await local.commit('slot.sav', new Uint8Array([2]));
    const encoded = await db.exportBackup(sessionId);
    const imported = await db.importBackup(encoded), restored = await db.restoreBackup(sessionId);
    assert(imported.metadata.sessionId !== sessionId && restored.metadata.sessionId !== sessionId && imported.metadata.sessionId !== restored.metadata.sessionId, 'Recovery overwrote existing session');
    equal([...imported.files.get('slot.sav')!], [2], 'Imported bytes'); equal([...restored.files.get('slot.sav')!], [1], 'Restored bytes');
    equal(imported.metadata.parent, { sessionId, revision: 2 }, 'Import provenance'); equal(restored.metadata.parent, { sessionId, revision: 1 }, 'Recovery provenance');
    await local.commit('slot.sav', new Uint8Array([3]));
    const count = (await db.listSessions()).length;
    const corrupt = encoded.slice(); corrupt[corrupt.length - 33] ^= 1;
    await rejects(db.importBackup(corrupt), 'checksum');
    await rejects(db.importBackup(new TextEncoder().encode('{"city":{"old":true},"format":"legacy-city-0.1"}')));
    class Oversize extends Blob { override get size(): number { return NATIVE_BACKUP_LIMITS.bytes + 1; } override async arrayBuffer(): Promise<ArrayBuffer> { throw new Error('must-not-read-oversize'); } }
    await rejects(db.importBackup(new Oversize()), 'backup-size');
    const metadata = (await decodeNativeSaveBackup(encoded)).metadata;
    const empty = { path: 'slot.sav', size: 0, sha256: await nativeSaveSha256(new Uint8Array()) };
    // Authentically hashed but invalid manifests must not reach a database write either.
    for (const files of [[{ ...empty, path: 'game.exe' }], [empty, empty], [{ ...empty, size: NATIVE_FILE_LIMITS.writeBytes + 1 }], Array.from({ length: 129 }, (_, index) => ({ ...empty, path: `${index}.sav` }))]) {
      const manifest = new TextEncoder().encode(JSON.stringify({ metadata, files }));
      const forged = new Uint8Array(12 + manifest.length + 32); forged.set(new TextEncoder().encode('CGRANV1\n'));
      new DataView(forged.buffer).setUint32(8, manifest.length, true); forged.set(manifest, 12);
      forged.set(new Uint8Array(await crypto.subtle.digest('SHA-256', forged.subarray(0, -32))), forged.length - 32);
      await rejects(db.importBackup(forged));
    }
    equal((await db.listSessions()).length, count, 'Invalid import created session');
    // Abort a genuine import add after request success; neither source nor a partial target survives.
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
      const request = add.apply(this, args); if (this.name === 'sessions') request.addEventListener('success', () => this.transaction.abort()); return request;
    };
    try { await rejects(db.importBackup(encoded)); } finally { IDBObjectStore.prototype.add = add; }
    equal((await db.listSessions()).length, count, 'Aborted import left a partial session');
    equal([...(await db.readSnapshot(sessionId))!.files.get('slot.sav')!], [3], 'Aborted import changed source session');
  });
  await test('corrupt current snapshot requires explicit backup; restored backup survives independently', async () => {
    const { sessionId, writer: local } = await fresh('stored corruption');
    await local.commit('slot.sav', new Uint8Array([1])); await local.commit('slot.sav', new Uint8Array([2]));
    const raw = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open(NATIVE_SAVE_DATABASE, 1); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = raw.transaction('sessions', 'readwrite'), store = tx.objectStore('sessions'), get = store.get(sessionId);
        get.onsuccess = () => { const row = get.result; row.current.files[0].bytes[0] = 88; store.put(row); };
        tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error);
      });
      await rejects(db.readSnapshot(sessionId), 'checksum');
      await rejects(local.commit('other.sav', new Uint8Array([3])), 'stale-writer');
      equal([...(await db.readBackup(sessionId))!.files.get('slot.sav')!], [1], 'Corruption damaged independent backup');
      const recovered = await db.restoreBackup(sessionId); equal([...recovered.files.get('slot.sav')!], [1], 'Explicit recovery failed');
      await rejects(db.readSnapshot(sessionId), 'checksum');
    } finally { raw.close(); }
  });
  await test('64MiB pending/transaction totals and 32MiB per-file bounds use real IDB', async () => {
    const { sessionId, writer: local } = await fresh('byte budgets');
    const large = new Uint8Array(NATIVE_FILE_LIMITS.writeBytes); large[0] = 0x53;
    const first = local.commit('a.sav', large), second = local.commit('b.sav', large);
    await rejects(local.commit('c.sav', new Uint8Array([1])), 'pending-budget'); await Promise.all([first, second]);
    equal((await db.readSnapshot(sessionId))!.files.size, 2, 'Boundary transactions failed');
    await rejects(local.commit('c.sav', new Uint8Array([1])), 'budget');
    await rejects(local.commit('large.sav', new Uint8Array(NATIVE_FILE_LIMITS.writeBytes + 1)), 'size');
    equal((await db.readSnapshot(sessionId))!.metadata.revision, 2, 'Over-budget transaction advanced revision');
    await local.commit('a.sav', new Uint8Array([1])); await local.commit('c.sav', new Uint8Array([1]));
    equal((await db.readSnapshot(sessionId))!.metadata.revision, 4, 'Replacement did not reclaim byte budget');
    await rejects(local.flush(), 'size'); // Admission errors cannot be silently forgotten.
  });
  await test('128-file budgets including queued writes and protected-name allowlist enforcement', async () => {
    const { sessionId, writer: local } = await fresh('count budgets');
    const pending = Array.from({ length: 128 }, (_, index) => local.commit(`${index}.sav`, new Uint8Array()));
    await rejects(local.commit('overflow.sav', new Uint8Array()), 'pending-budget'); await Promise.all(pending);
    await rejects(local.commit('overflow.sav', new Uint8Array()), 'budget');
    for (const path of ['game.exe', 'blowfish.dll', 'ra2.mix', 'ra2.lcf', 'license.sav', '../bad.sav']) await rejects(local.commit(path, synthetic), 'path');
    await local.commit('0.sav', synthetic); equal((await db.readSnapshot(sessionId))!.files.size, 128, 'File count changed');
  });
  return results;
}
export async function quotaSeed(): Promise<string> {
  db ??= await openNativeSaveDatabase(); const snapshot = await db.createSession(identity, 'SYNTHETIC actual Chromium quota');
  writer = await db.adoptWriter(snapshot.metadata.sessionId, 0); await writer.commit('slot.sav', new Uint8Array([41])); return snapshot.metadata.sessionId;
}
export async function quotaWrite(sessionId: string): Promise<string> {
  const payload = new Uint8Array(8 * 1024 * 1024);
  // Noncompressible payload prevents backing-store compression hiding actual quota accounting.
  for (let offset = 0; offset < payload.length; offset += 65536) crypto.getRandomValues(payload.subarray(offset, offset + 65536));
  payload[0] = 0;
  const error = await rejects(writer.commit('slot.sav', payload), 'QuotaExceededError');
  await rejects(writer.flush(), 'QuotaExceededError');
  equal(writer.revision, 1, 'Quota advanced writer revision');
  equal([...(await db.readSnapshot(sessionId))!.files.get('slot.sav')!], [41], 'Quota destroyed prior snapshot'); return error;
}
