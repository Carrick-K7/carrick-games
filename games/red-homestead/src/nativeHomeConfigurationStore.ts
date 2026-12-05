// SPDX-License-Identifier: GPL-3.0-or-later
import type { NativeSaveIdentity } from '@carrick/ra2-native';
import { decodeNativeHomeConfiguration, encodeNativeHomeConfiguration, matchNativeHomeConfiguration,
  nativeHomeConfigurationIdentityKey, NATIVE_HOME_CONFIGURATION_LIMITS, type NativeHomeConfigurationCandidate } from './nativeHomeConfiguration.js';

/** Game-owned metadata database only. Never opens/upgrades the native world/save database. */
export const NATIVE_HOME_CONFIGURATION_DATABASE = 'cg-red-homestead-native-home-configurations-v1';
/** Logical admission budgets, NOT the browser's physical disk/IDB quota. Key UTF-8 bytes count too. */
export const NATIVE_HOME_CONFIGURATION_STORE_LIMITS = Object.freeze({
  recordBytes: NATIVE_HOME_CONFIGURATION_LIMITS.bytes, keyBytes: 2048, totalBytes: 4 * 1024 ** 2, records: 64,
});
export interface NativeHomeConfigurationStore {
  put(candidate: NativeHomeConfigurationCandidate, signal?: AbortSignal): Promise<void>;
  /** Only a genuinely absent key returns null. Corruption/identity mismatch/errors reject. */
  get(identity: NativeSaveIdentity): Promise<NativeHomeConfigurationCandidate | null>;
  /** Explicit deletion of this exact full-identity key only; no automatic GC or other-store writes. */
  remove(identity: NativeSaveIdentity, signal?: AbortSignal): Promise<void>;
  /** Close this connection. Already-started transactions still settle from their actual events. */
  close(): void;
}
interface Row { key: string; bytes: Uint8Array }
const STORE = 'configurations', encoder = new TextEncoder(), limits = NATIVE_HOME_CONFIGURATION_STORE_LIMITS;
function error(reason: string): Error { return new Error(`native-home-configuration-store-${reason}`); }
function fail(reason: string): never { throw error(reason); }
function checkAbort(signal?: AbortSignal): void {
  if (signal !== undefined && !(signal instanceof AbortSignal)) fail('signal');
  if (signal?.aborted) throw signal.reason ?? new DOMException('Configuration storage canceled', 'AbortError');
}
function keySize(key: unknown): number {
  if (typeof key !== 'string' || !key.length || key.length > limits.keyBytes) fail('corrupt-key');
  const length = encoder.encode(key).length; if (length > limits.keyBytes) fail('corrupt-key'); return length;
}
function validKey(key: string): number {
  const length = keySize(key); let parsed: unknown;
  try { parsed = JSON.parse(key); } catch { fail('corrupt-key'); }
  if (!Array.isArray(parsed) || parsed.length !== 2 || nativeHomeConfigurationIdentityKey(parsed[1] as NativeSaveIdentity).key !== key) fail('corrupt-key');
  return length;
}
function snapshotRow(value: unknown): Row {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('corrupt-row');
  const keys = Reflect.ownKeys(value);
  if (keys.length !== 2 || keys.some(key => key !== 'key' && key !== 'bytes')) fail('corrupt-row');
  for (const key of keys) if (!('value' in Object.getOwnPropertyDescriptor(value, key)!)) fail('corrupt-row');
  const row = value as Row; validKey(row.key);
  if (!(row.bytes instanceof Uint8Array)) fail('corrupt-bytes');
  const prototype = Object.getPrototypeOf(Uint8Array.prototype);
  const buffer = Object.getOwnPropertyDescriptor(prototype, 'buffer')!.get!.call(row.bytes) as ArrayBufferLike;
  const length = Object.getOwnPropertyDescriptor(prototype, 'byteLength')!.get!.call(row.bytes) as number;
  if ((typeof SharedArrayBuffer !== 'undefined' && buffer instanceof SharedArrayBuffer) || !length || length > limits.recordBytes) fail('corrupt-bytes');
  return { key: row.key, bytes: new Uint8Array(row.bytes) };
}
function equalBytes(a: Uint8Array, b: Uint8Array): boolean { return a.length === b.length && a.every((value, index) => value === b[index]); }
async function preflight<T>(operation: Promise<T>, signal?: AbortSignal): Promise<T> {
  let cancel: () => void = () => {};
  try {
    return await new Promise<T>((resolve, reject) => {
      cancel = () => reject(signal?.reason ?? new DOMException('Configuration storage canceled', 'AbortError'));
      signal?.addEventListener('abort', cancel, { once: true }); operation.then(resolve, reject); if (signal?.aborted) cancel();
    });
  } finally { signal?.removeEventListener('abort', cancel); }
}
/** No crypto await inside a transaction. Only complete confirms success; request success is provisional.
 * Once committing/committed, abort() may throw: preserve the actual complete event, never compensate.
 */
function transaction<T>(db: IDBDatabase, mode: IDBTransactionMode,
  run: (store: IDBObjectStore, result: (value: T) => void, guard: (operation: () => void) => void) => void, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try { checkAbort(signal); tx = db.transaction(STORE, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined); } catch (failure) { reject(failure); return; }
    let value: T, ready = false, failure: unknown;
    const cleanup = () => signal?.removeEventListener('abort', cancel);
    const cancel = () => {
      try { tx.abort(); failure = signal?.reason ?? new DOMException('Configuration storage canceled', 'AbortError'); }
      catch { /* Too late to abort; the real transaction event remains authoritative. */ }
    };
    tx.oncomplete = () => { cleanup(); if (failure) reject(failure); else if (ready) resolve(value); else reject(error('transaction-without-result')); };
    tx.onabort = () => { cleanup(); reject(failure ?? tx.error ?? error('transaction-aborted')); };
    tx.onerror = event => { failure ??= (event.target as IDBRequest | null)?.error ?? tx.error ?? error('transaction-error'); };
    const guard = (operation: () => void) => {
      try { operation(); } catch (cause) { failure = cause; try { tx.abort(); } catch { cleanup(); reject(cause); } }
    };
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) { cancel(); return; }
    guard(() => run(tx.objectStore(STORE), next => { value = next; ready = true; }, guard));
  });
}
class ConfigurationStore implements NativeHomeConfigurationStore {
  private closed = false;
  constructor(private readonly db: IDBDatabase) {
    if (db.name !== NATIVE_HOME_CONFIGURATION_DATABASE || db.version !== 1 || db.objectStoreNames.length !== 1 || !db.objectStoreNames.contains(STORE)) fail('database-schema');
    const store = db.transaction(STORE, 'readonly').objectStore(STORE);
    if (store.keyPath !== 'key' || store.autoIncrement || store.indexNames.length) fail('database-schema');
    db.onversionchange = () => this.close();
  }
  private requireOpen(): void { if (this.closed) fail('closed'); }
  close(): void { if (!this.closed) { this.closed = true; this.db.close(); } }
  async put(input: NativeHomeConfigurationCandidate, signal?: AbortSignal): Promise<void> {
    this.requireOpen(); checkAbort(signal);
    // Codec snapshots input before its first await. Derive the key from its owned canonical result,
    // never from caller identity after hashing (which could already have changed).
    const bytes = await preflight(encodeNativeHomeConfiguration(input), signal); checkAbort(signal);
    const candidate = await preflight(decodeNativeHomeConfiguration(bytes), signal); checkAbort(signal);
    const { key } = nativeHomeConfigurationIdentityKey(candidate.identity); const incoming = keySize(key) + bytes.length;
    this.requireOpen();
    await transaction<void>(this.db, 'readwrite', (store, result, guard) => {
      let total = 0, count = 0, existing: Row | null = null;
      const request = store.openCursor();
      request.onsuccess = () => guard(() => {
        const cursor = request.result;
        if (cursor) {
          const row = snapshotRow(cursor.value);
          if (cursor.primaryKey !== row.key) fail('corrupt-key');
          total += keySize(row.key) + row.bytes.length; count++;
          if (total > limits.totalBytes || count > limits.records) fail('corrupt-capacity');
          if (row.key === key) existing = row;
          cursor.continue(); return;
        }
        if (existing) { if (!equalBytes(existing.bytes, bytes)) fail('conflict'); }
        else {
          if (count >= limits.records || total + incoming > limits.totalBytes) fail('quota');
          store.add({ key, bytes: new Uint8Array(bytes) } satisfies Row);
        }
        result(undefined);
      });
    }, signal);
    // No signal check after oncomplete: a committed record is not an aborted/rolled-back write.
  }
  async get(identity: NativeSaveIdentity): Promise<NativeHomeConfigurationCandidate | null> {
    this.requireOpen(); const expected = nativeHomeConfigurationIdentityKey(identity); keySize(expected.key);
    const value = await transaction<unknown>(this.db, 'readonly', (store, result, guard) => {
      const request = store.get(expected.key); request.onsuccess = () => guard(() => result(request.result));
    });
    if (value === undefined) return null;
    const row = snapshotRow(value); if (row.key !== expected.key) fail('identity-mismatch');
    const candidate = await decodeNativeHomeConfiguration(row.bytes);
    if (!equalBytes(row.bytes, await encodeNativeHomeConfiguration(candidate))) fail('noncanonical');
    if (!await matchNativeHomeConfiguration(candidate, expected.identity)) fail('identity-mismatch');
    return candidate;
  }
  async remove(identity: NativeSaveIdentity, signal?: AbortSignal): Promise<void> {
    this.requireOpen(); checkAbort(signal); const { key } = nativeHomeConfigurationIdentityKey(identity); keySize(key);
    await transaction<void>(this.db, 'readwrite', (store, result) => { store.delete(key); result(undefined); }, signal);
  }
}
/** Explicit open only. The caller must fail closed on missing host lifecycle capability BEFORE this
 * or any other DB call. For a future persistent home, await configuration put before world creation/
 * writer adoption. This store itself has no GameHost capability, world writer or automatic activation.
 */
export function openNativeHomeConfigurationStore(): Promise<NativeHomeConfigurationStore> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest, settled = false, upgradeFailure: unknown;
    try { request = indexedDB.open(NATIVE_HOME_CONFIGURATION_DATABASE, 1); } catch (failure) { reject(failure); return; }
    request.onupgradeneeded = () => {
      try { request.result.createObjectStore(STORE, { keyPath: 'key' }); }
      catch (failure) { upgradeFailure = failure; request.transaction?.abort(); }
    };
    request.onerror = () => { settled = true; reject(upgradeFailure ?? request.error ?? error('open')); };
    request.onblocked = () => { settled = true; reject(error('blocked')); };
    request.onsuccess = () => {
      if (settled) { request.result.close(); return; }
      settled = true;
      try { resolve(new ConfigurationStore(request.result)); } catch (failure) { request.result.close(); reject(failure); }
    };
  });
}
