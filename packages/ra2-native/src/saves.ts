// SPDX-License-Identifier: GPL-3.0-or-later
import { NATIVE_FILE_LIMITS, type NativeWriteStore } from './files.js';
import { NativeWriteError } from './nativeWriteError.js';
import {
  NATIVE_BACKUP_LIMITS, NATIVE_SAVE_FORMAT, canonicalNativeSavePath, decodeNativeSaveBackup, encodeNativeSaveBackup,
  nativeRecordSnapshot, nativeSaveSha256, validateNativeIdentity, validateNativeMetadata, validateNativeRecord,
  validateNativeRecordShape, validateNativeRevision, validateNativeSaveBytes, validateNativeSessionId,
  type NativeSaveIdentity, type NativeSaveMetadata, type NativeSaveRecord, type NativeSaveSnapshot,
} from './saveBackup.js';

/** Deliberately unrelated to the 0.1 city database. No migration, probe, import or fallback to it. */
export const NATIVE_SAVE_DATABASE = 'cg-red-homestead-native-v1';
interface SessionRow { sessionId: string; current: NativeSaveRecord; backup: NativeSaveRecord | null }
interface WriterFence { sessionId: string; revision: number; token: string }
export interface NativeSessionWriter extends NativeWriteStore {
  readonly sessionId: string;
  readonly revision: number;
  flush(): Promise<void>;
}
const stale = () => new NativeWriteError('stale','native-save-stale-writer');
function sameRevision(record: NativeSaveRecord, sessionId: string, revision: number): boolean {
  return record.metadata.sessionId === sessionId && record.metadata.revision === revision;
}
/** Compare validated records without hashing inside an IDB callback (which would let the tx auto-commit).
 * Revision equality alone must not bless same-revision corruption of stored bytes/metadata.
 */
function sameRecord(actual: NativeSaveRecord, expected: NativeSaveRecord): boolean {
  validateNativeRecordShape(actual);
  if (JSON.stringify(actual.metadata) !== JSON.stringify(expected.metadata) || actual.files.length !== expected.files.length) return false;
  return actual.files.every((file, index) => {
    const other = expected.files[index]!;
    return file.path === other.path && file.sha256 === other.sha256 && file.bytes.byteLength === other.bytes.byteLength && file.bytes.every((byte, offset) => byte === other.bytes[offset]);
  });
}
function checkAbort(signal?: AbortSignal): void { if (signal?.aborted) throw signal.reason ?? new DOMException('Native writer adoption cancelled', 'AbortError'); }
/** Every success resolves from oncomplete, never from an individual request's onsuccess.
 * Cancellation can abort only a still-abortable transaction. If IDB has already begun/finished
 * committing and abort() rejects, its actual complete/abort event remains authoritative.
 */
function transaction<T>(db: IDBDatabase, stores: string[], mode: IDBTransactionMode, run: (tx: IDBTransaction, result: (value: T) => void, guard: (operation: () => void) => void) => void, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try { checkAbort(signal); tx = db.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined); } catch (error) { reject(error); return; }
    let value: T, failure: unknown, hasResult = false;
    const cancel = () => {
      try {
        tx.abort();
        failure = signal?.reason ?? new DOMException('Native writer adoption cancelled', 'AbortError');
      } catch { /* Too late to abort: never claim rollback; await the actual IDB outcome. */ }
    };
    const cleanup = () => signal?.removeEventListener('abort', cancel);
    tx.oncomplete = () => { cleanup(); hasResult ? resolve(value) : reject(new Error('native-save-transaction-without-result')); };
    tx.onabort = () => { cleanup(); reject(failure ?? tx.error ?? new Error('native-save-transaction-aborted')); };
    tx.onerror = () => { failure ??= tx.error; };
    const guard = (operation: () => void) => {
      try { operation(); } catch (error) { failure = error; try { tx.abort(); } catch { cleanup(); reject(error); } }
    };
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) { cancel(); return; }
    guard(() => run(tx, next => { value = next; hasResult = true; }, guard));
  });
}

export class IndexedDBNativeSaves {
  constructor(private readonly db: IDBDatabase) {
    if (db.name !== NATIVE_SAVE_DATABASE || db.version !== 1) throw new Error('native-save-database-identity');
  }
  close(): void { this.db.close(); }
  private async readRecord(sessionId: string, kind: 'current' | 'backup', signal?: AbortSignal): Promise<NativeSaveRecord | null> {
    checkAbort(signal);
    validateNativeSessionId(sessionId);
    const value = await transaction<NativeSaveRecord | null>(this.db, ['sessions'], 'readonly', (tx, result, guard) => {
      const request = tx.objectStore('sessions').get(sessionId);
      request.onsuccess = () => guard(() => {
        const row = request.result as SessionRow | undefined;
        if (!row) { result(null); return; }
        if (row.sessionId !== sessionId) throw new Error('native-save-session-id');
        result(row[kind]);
      });
    }, signal);
    checkAbort(signal);
    if (value === null) return null;
    const checked = await validateNativeRecord(value);
    checkAbort(signal);
    if (checked.metadata.sessionId !== sessionId) throw new Error('native-save-session-id');
    return checked;
  }
  /** Read-only preflight: does NOT release, acquire or replace any writer fence. */
  async readSnapshot(sessionId: string): Promise<NativeSaveSnapshot | null> {
    const record = await this.readRecord(sessionId, 'current'); return record ? nativeRecordSnapshot(record) : null;
  }
  /** Explicit previous successful revision; corruption never triggers a silent rollback. */
  async readBackup(sessionId: string): Promise<NativeSaveSnapshot | null> {
    const record = await this.readRecord(sessionId, 'backup'); return record ? nativeRecordSnapshot(record) : null;
  }
  async listSessions(): Promise<NativeSaveMetadata[]> {
    return transaction(this.db, ['sessions'], 'readonly', (tx, result, guard) => {
      const metadata: NativeSaveMetadata[] = [];
      const request = tx.objectStore('sessions').openCursor();
      request.onsuccess = () => guard(() => {
        const cursor = request.result;
        if (!cursor) { result(metadata); return; }
        const row = cursor.value as SessionRow;
        // Only metadata enumeration, not a content-integrity claim. Use readSnapshot before adopt.
        validateNativeMetadata(row.current?.metadata);
        if (row.sessionId !== row.current.metadata.sessionId) throw new Error('native-save-session-id');
        metadata.push(structuredClone(row.current.metadata)); cursor.continue();
      });
    });
  }
  async createSession(identity: NativeSaveIdentity, label = 'Native session'): Promise<NativeSaveSnapshot> {
    validateNativeIdentity(identity);
    return this.createRecord({ identity: structuredClone(identity), label, parent: null }, []);
  }
  private async createRecord(source: Pick<NativeSaveMetadata, 'identity' | 'label' | 'parent'>, files: NativeSaveRecord['files']): Promise<NativeSaveSnapshot> {
    const now = Date.now();
    const current = await validateNativeRecord({ metadata: { ...source, format: NATIVE_SAVE_FORMAT, sessionId: crypto.randomUUID(), revision: 0, createdAt: now, updatedAt: now }, files });
    await transaction<void>(this.db, ['sessions'], 'readwrite', (tx, result) => {
      // add, not put: even an impossible UUID collision cannot replace an existing session.
      tx.objectStore('sessions').add({ sessionId: current.metadata.sessionId, current, backup: null } satisfies SessionRow);
      result(undefined);
    });
    return nativeRecordSnapshot(current);
  }
  /** Explicit activation AFTER host preflight. Each returned writer owns its own captured token/revision.
   * Repeated calls are explicit takeovers; callers must not automatically adopt on a stale-write error.
   * Session creation/import/restore does not call this and cannot unlock an older tab.
   * An optional signal cancels preflight or aborts an abortable CAS transaction. Once the CAS
   * commits, adoption succeeds even if cancellation arrives before this promise's continuation:
   * the returned writer owns the committed fence. Later abort never releases/reverts that fence
   * and never restores an older writer. No revision refresh, automatic retry or compensating write.
   */
  async adoptWriter(sessionId: string, expectedRevision: number, signal?: AbortSignal): Promise<NativeSessionWriter> {
    checkAbort(signal);
    validateNativeRevision(expectedRevision);
    const initial = await this.readRecord(sessionId, 'current', signal);
    checkAbort(signal);
    if (!initial || !sameRevision(initial, sessionId, expectedRevision)) throw stale();
    const token = crypto.randomUUID();
    checkAbort(signal);
    await transaction<void>(this.db, ['sessions', 'control'], 'readwrite', (tx, result, guard) => {
      const request = tx.objectStore('sessions').get(sessionId);
      request.onsuccess = () => guard(() => {
        const row = request.result as SessionRow | undefined;
        if (!row || !sameRecord(row.current, initial)) throw stale();
        tx.objectStore('control').put({ sessionId, revision: expectedRevision, token } satisfies WriterFence, 'writer');
        result(undefined);
      });
    }, signal);
    // Do not check signal here: oncomplete is a real committed takeover, not a cancellable promise.
    return new BoundWriter(this.db, initial, token);
  }
  async exportBackup(sessionId: string, source: 'current' | 'backup' = 'current'): Promise<Uint8Array> {
    if (source !== 'current' && source !== 'backup') throw new Error('native-save-backup-source');
    const record = await this.readRecord(sessionId, source);
    if (!record) throw new Error('native-save-not-found');
    return encodeNativeSaveBackup(record);
  }
  /** Never imports old city JSON or writes through to an existing native session. */
  async importBackup(bytes: Uint8Array | Blob): Promise<NativeSaveSnapshot> {
    if (bytes instanceof Blob) {
      if (bytes.size > NATIVE_BACKUP_LIMITS.bytes) throw new Error('native-save-backup-size');
      bytes = new Uint8Array(await bytes.arrayBuffer());
    }
    const record = await decodeNativeSaveBackup(bytes);
    return this.createRecord({ identity: record.metadata.identity, label: record.metadata.label, parent: { sessionId: record.metadata.sessionId, revision: record.metadata.revision } }, record.files);
  }
  async restoreBackup(sessionId: string): Promise<NativeSaveSnapshot> {
    const record = await this.readRecord(sessionId, 'backup');
    if (!record) throw new Error('native-save-backup-not-found');
    return this.createRecord({ identity: record.metadata.identity, label: record.metadata.label, parent: { sessionId, revision: record.metadata.revision } }, record.files);
  }
}

class BoundWriter implements NativeSessionWriter {
  readonly durability = 'persistent' as const;
  private tail: Promise<void> = Promise.resolve();
  private pendingBytes = 0;
  private pendingFiles = 0;
  private failures = new Map<string, unknown>();
  private admissionFailure: unknown;
  constructor(private readonly db: IDBDatabase, private current: NativeSaveRecord, private readonly token: string) {}
  get sessionId(): string { return this.current.metadata.sessionId; }
  get revision(): number { return this.current.metadata.revision; }
  commit(path: string, bytes: Uint8Array): Promise<void> {
    let key: string;
    try {
      key = canonicalNativeSavePath(path); validateNativeSaveBytes(bytes);
      if (this.pendingBytes + bytes.byteLength > NATIVE_FILE_LIMITS.savedBytes || this.pendingFiles >= NATIVE_FILE_LIMITS.savedFiles) throw new NativeWriteError('quota','native-save-pending-budget');
    } catch (error) { this.admissionFailure = error; return Promise.reject(error); }
    const copy = new Uint8Array(bytes); this.pendingBytes += copy.byteLength; this.pendingFiles++;
    const operation = this.tail.then(async () => {
      try {
        const previous = this.current;
        const next: NativeSaveRecord = { metadata: { ...previous.metadata, revision: previous.metadata.revision + 1, updatedAt: Math.max(Date.now(), previous.metadata.updatedAt) }, files: previous.files.filter(file => file.path !== key).concat({ path: key, bytes: copy, sha256: await nativeSaveSha256(copy) }).sort((a, b) => a.path.localeCompare(b.path)) };
        validateNativeRecordShape(next);
        await transaction<void>(this.db, ['sessions', 'control'], 'readwrite', (tx, result, guard) => {
          const sessions = tx.objectStore('sessions');
          const fenceRequest = tx.objectStore('control').get('writer');
          const rowRequest = sessions.get(this.sessionId);
          let fenceReady = false, rowReady = false;
          const apply = () => guard(() => {
            if (!fenceReady || !rowReady) return;
            const fence = fenceRequest.result as WriterFence | undefined, row = rowRequest.result as SessionRow | undefined;
            if (!fence || fence.sessionId !== this.sessionId || fence.token !== this.token || fence.revision !== previous.metadata.revision || !row || !sameRecord(row.current, previous)) throw stale();
            // Budget checked AGAIN inside the same transaction as fence+revision read and the write.
            validateNativeRecordShape(next);
            sessions.put({ sessionId: this.sessionId, current: next, backup: previous } satisfies SessionRow);
            tx.objectStore('control').put({ sessionId: this.sessionId, revision: next.metadata.revision, token: this.token } satisfies WriterFence, 'writer');
            result(undefined);
          });
          fenceRequest.onsuccess = () => { fenceReady = true; apply(); };
          rowRequest.onsuccess = () => { rowReady = true; apply(); };
        });
        this.current = next; this.failures.delete(key);
      } catch (error) {
        if (this.failures.has(key) || this.failures.size < NATIVE_FILE_LIMITS.savedFiles) this.failures.set(key, error);
        else this.admissionFailure = new NativeWriteError('quota','native-save-failure-budget');
        throw error;
      }
      finally { this.pendingBytes -= copy.byteLength; this.pendingFiles--; }
    });
    this.tail = operation.catch(() => {}); return operation;
  }
  async flush(): Promise<void> {
    await this.tail;
    if (this.admissionFailure) throw this.admissionFailure;
    if (this.failures.size) throw this.failures.values().next().value;
  }
}

export function openNativeSaveDatabase(): Promise<IndexedDBNativeSaves> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest, settled = false;
    try { request = indexedDB.open(NATIVE_SAVE_DATABASE, 1); } catch (error) { reject(error); return; }
    request.onupgradeneeded = () => {
      request.result.createObjectStore('sessions', { keyPath: 'sessionId' });
      request.result.createObjectStore('control');
    };
    request.onerror = () => { settled = true; reject(request.error ?? new Error('native-save-open-failed')); };
    request.onblocked = () => { settled = true; reject(new Error('native-save-open-blocked')); };
    request.onsuccess = () => {
      if (settled) { request.result.close(); return; }
      settled = true; request.result.onversionchange = () => request.result.close(); resolve(new IndexedDBNativeSaves(request.result));
    };
  });
}
