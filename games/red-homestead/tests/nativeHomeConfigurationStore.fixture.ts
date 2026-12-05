// SPDX-License-Identifier: GPL-3.0-or-later
// Browser-only synthetic metadata fixtures. Fault injection labels are NOT physical disk-full evidence.
import { createNativeModPlan } from '@carrick/ra2-native';
import type { NativeSaveIdentity } from '@carrick/ra2-native';
import { createNativeHomeConfiguration, encodeNativeHomeConfiguration, nativeHomeConfigurationIdentityKey, type NativeHomeConfigurationCandidate } from '../src/nativeHomeConfiguration.js';
import { openNativeHomeConfigurationStore, NATIVE_HOME_CONFIGURATION_DATABASE as DATABASE, NATIVE_HOME_CONFIGURATION_STORE_LIMITS as LIMITS,
  type NativeHomeConfigurationStore } from '../src/nativeHomeConfigurationStore.js';
const encoder = new TextEncoder(), STORE = 'configurations';
interface Row { key: string; bytes: Uint8Array }
export async function runConfigurationStoreCase(name: string): Promise<{ name: string; assertions: number; evidence: string[] }> {
  let assertions = 0;
  const evidence: string[] = [], stores: NativeHomeConfigurationStore[] = [], databases: IDBDatabase[] = [];
  const check = (value: unknown, reason: string): void => { assertions++; if (!value) throw new Error(reason); };
  const rejected = async (promise: Promise<unknown>, reason: string): Promise<void> => {
    try { await promise; } catch (failure) { check(String(failure).includes(reason), `Unexpected failure: ${failure}`); return; }
    throw new Error(`Missing rejection: ${reason}`);
  };
  const open = async () => { const store = await openNativeHomeConfigurationStore(); stores.push(store); return store; };
  const raw = (version = 1, wrongSchema = false): Promise<IDBDatabase> => new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, version);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.length) request.result.createObjectStore(wrongSchema ? 'wrong' : STORE, { keyPath: 'key' }); };
    request.onerror = () => reject(request.error); request.onblocked = () => reject(new Error('Fixture raw open blocked'));
    request.onsuccess = () => { databases.push(request.result); resolve(request.result); };
  });
  const seed = (db: IDBDatabase, rows: Row[]): Promise<void> => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite'); tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error);
    for (const row of rows) tx.objectStore(STORE).put(row);
  });
  const rows = (db: IDBDatabase): Promise<Row[]> => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly'), request = tx.objectStore(STORE).getAll();
    tx.oncomplete = () => resolve(request.result as Row[]); tx.onabort = () => reject(tx.error);
  });
  const config = async (large = false): Promise<NativeHomeConfigurationCandidate> => {
    const plan = await createNativeModPlan([{ path: 'game.exe', file: new Blob(['synthetic fixture, not a PE']) }], {
      recipe: { id: 'synthetic-store', version: '1', implementationSha256: '1'.repeat(64),
        options: large ? Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['option' + i, '中'.repeat(512)])) : { variant: 'synthetic' } },
      sourceDigests: [], overlays: [{ path: 'all01t.map', bytes: encoder.encode('synthetic map; never stored') }],
    });
    return createNativeHomeConfiguration(plan, { game: 'ra2', executable: { name: 'game.exe', sha256: 'e'.repeat(64) },
      runtime: { id: 'synthetic-store-runtime', version: '1', sha256: 'a'.repeat(64) }, mod: { ...plan.binding } });
  };
  const variant = (base: NativeHomeConfigurationCandidate, id: string): NativeHomeConfigurationCandidate => ({ ...base,
    identity: { ...base.identity, runtime: { ...base.identity.runtime, id } } });
  const key = (candidate: NativeHomeConfigurationCandidate) => nativeHomeConfigurationIdentityKey(candidate.identity).key;
  try {
    if (name === 'open-schema-error') {
      await raw(1, true); await rejected(open(), 'database-schema'); evidence.push('Actual wrong IDB schema rejected');
    } else if (name === 'open-version-error') {
      await raw(2); await rejected(open(), 'VersionError'); evidence.push('Actual IDB VersionError request, no substitute database');
    } else {
      const base = await config(), store = await open();
      if (name === 'roundtrip-reopen') {
        check(await store.get(base.identity) === null, 'Only missing data is null'); await store.put(base);
        check(JSON.stringify(await store.get(base.identity)) === JSON.stringify(base), 'Roundtrip');
        const db = await raw(), saved = await rows(db); check(saved.length === 1, 'Exactly one record');
        check(saved[0]!.bytes instanceof Uint8Array && saved[0]!.bytes.length <= LIMITS.recordBytes, 'Only bounded bytes');
        check(Object.keys(saved[0]!).sort().join('|') === 'bytes|key', 'No UUID/resource row fields');
        store.close(); await rejected(store.get(base.identity), 'closed'); const reopened = await open();
        check(JSON.stringify(await reopened.get(base.identity)) === JSON.stringify(base), 'Close/reopen persistence');
        check((await indexedDB.databases()).every(entry => entry.name === DATABASE), 'Never opened world/save database');
        evidence.push('Real Chromium IDB commit and connection close/reopen; no native world DB');
      } else if (name === 'import-uuid-full-identity') {
        await store.put(base);
        const original = { sessionId: 'old-synthetic-uuid', identity: base.identity }, imported = { sessionId: 'new-synthetic-uuid', identity: structuredClone(base.identity) };
        check(original.sessionId !== imported.sessionId && !!await store.get(imported.identity), 'Import UUID has no effect');
        for (const field of ['exe', 'runtime-id', 'runtime-version', 'runtime-hash', 'mod']) {
          const identity: NativeSaveIdentity = structuredClone(base.identity);
          if (field === 'exe') identity.executable.name = 'GAME.EXE';
          if (field === 'runtime-id') identity.runtime.id += '-other';
          if (field === 'runtime-version') identity.runtime.version = '2';
          if (field === 'runtime-hash') identity.runtime.sha256 = 'b'.repeat(64);
          if (field === 'mod') identity.mod.sha256 = 'b'.repeat(64);
          check(await store.get(identity) === null, `Distinct full identity: ${field}`);
        }
        const legacy: NativeSaveIdentity = { ...base.identity, mod: { id: 'selected-installation-chunk-chain-v1', sha256: base.installation.sha256 } };
        await rejected(store.get(legacy), 'unsupported-legacy-identity'); await rejected(store.remove(legacy), 'unsupported-legacy-identity');
        evidence.push('UUID-independent key; exact EXE/R/mod identities; explicit legacy refusal');
      } else if (name === 'caller-snapshots') {
        const mutable: any = structuredClone(base), pending = store.put(mutable);
        mutable.identity.runtime.id = 'caller-changed'; (mutable.manifest.recipe.options as any).variant = 'changed';
        await pending; check(!!await store.get(base.identity), 'Put key from canonical owned bytes'); check(await store.get(mutable.identity) === null, 'No changed-key write');
        const query: NativeSaveIdentity = structuredClone(base.identity); const getting = store.get(query); query.runtime.sha256 = 'b'.repeat(64);
        check(JSON.stringify(await getting) === JSON.stringify(base), 'Get identity snapshot across awaits');
        evidence.push('Put and get caller mutation cannot replace awaited identity');
      } else if (name === 'concurrent-idempotence') {
        const other = await open(), add = IDBObjectStore.prototype.add; let added = 0;
        IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) { if (this.name === STORE) added++; return add.apply(this, args); };
        try { await Promise.all([store.put(base), other.put(structuredClone(base))]); await store.put(base); }
        finally { IDBObjectStore.prototype.add = add; }
        check(added === 1, 'Same canonical identity/bytes inserts only once'); check((await rows(await raw())).length === 1, 'Only one persisted record');
        evidence.push('Two real connections serialize same-key idempotent admission');
      } else if (name === 'concurrent-count-capacity-remove') {
        const other = await open();
        await Promise.all(Array.from({ length: 63 }, (_, i) => store.put(variant(base, 'fixture-' + i))));
        const result = await Promise.allSettled([store.put(variant(base, 'last-a')), other.put(variant(base, 'last-b'))]);
        check(result.filter(item => item.status === 'fulfilled').length === 1, 'Exactly one concurrent final slot');
        check(result.some(item => item.status === 'rejected' && String(item.reason).includes('store-quota')), 'Other final slot rejects quota');
        const db = await raw(); check((await rows(db)).length === 64, 'Transaction count cap held');
        await store.put(variant(base, 'fixture-0')); check((await rows(db)).length === 64, 'Idempotence allowed at capacity');
        const canceled = new AbortController(); canceled.abort();
        await rejected(store.remove(variant(base, 'fixture-0').identity, canceled.signal), 'AbortError');
        check(!!await store.get(variant(base, 'fixture-0').identity), 'Canceled explicit removal keeps data');
        await store.remove(variant(base, 'fixture-0').identity); check(await store.get(variant(base, 'fixture-0').identity) === null, 'Explicit removal');
        check(!!await store.get(variant(base, 'fixture-1').identity), 'No automatic GC of another key');
        await other.put(variant(base, 'after-explicit-remove')); check((await rows(db)).length === 64, 'Explicit deletion frees one slot');
        evidence.push('63 real codec records, two-connection 64th-slot contention; no GC or silent eviction');
      } else if (name === 'defensive-total-byte-budget') {
        const db = await raw(), large = await config(true), body = await encodeNativeHomeConfiguration(large);
        // Out-of-band malformed payload rows exercise the defensive byte counter independently of
        // the normal 32KiB manifest/64-record ceiling. This is NOT physical IDB disk exhaustion.
        const injected = Array.from({ length: 63 }, (_, i) => {
          const item = variant(base, `fixture-${i}-` + 'x'.repeat(100));
          return { key: key({ ...item, identity: { ...item.identity, runtime: { ...item.identity.runtime, version: 'v'.repeat(120) } } }), bytes: new Uint8Array(LIMITS.recordBytes) };
        });
        const total = injected.reduce((sum, row) => sum + encoder.encode(row.key).length + row.bytes.length, 0);
        check(total < LIMITS.totalBytes && total + encoder.encode(key(large)).length + body.length > LIMITS.totalBytes, 'Fixture crosses only total-byte admission limit');
        await seed(db, injected); await rejected(store.put(large), 'store-quota'); check((await rows(db)).length === 63, 'No over-budget insert');
        evidence.push('Defensive logical 4MiB key+payload budget on injected malformed rows; NOT disk-full evidence');
      } else if (name === 'conflict-tampered-identity') {
        await store.put(base); const db = await raw();
        const different = variant(base, 'tampered-runtime'); await seed(db, [{ key: key(base), bytes: await encodeNativeHomeConfiguration(different) }]);
        await rejected(store.get(base.identity), 'identity-mismatch'); await rejected(store.put(base), 'store-conflict');
        check(new TextDecoder().decode((await rows(db))[0]!.bytes).includes('tampered-runtime'), 'Conflict did not overwrite existing data');
        evidence.push('Out-of-band valid metadata under wrong identity key: fail closed, no overwrite');
      } else if (name === 'corrupt-noncanonical-no-fallback') {
        await store.put(base); const db = await raw();
        await seed(db, [{ key: key(base), bytes: encoder.encode('{}') }]); await rejected(store.get(base.identity), 'schema');
        await seed(db, [{ key: key(base), bytes: encoder.encode(JSON.stringify(base, null, 2)) }]); await rejected(store.get(base.identity), 'noncanonical');
        await rejected(store.put(base), 'store-conflict');
        await seed(db, [{ key: key(base), bytes: 'wrong type' as any }]); await rejected(store.get(base.identity), 'corrupt-bytes');
        await seed(db, [{ key: key(base), bytes: new Uint8Array(LIMITS.recordBytes + 1) }]); await rejected(store.get(base.identity), 'corrupt-bytes');
        const legacy = { ...base, identity: { ...base.identity, mod: { id: 'selected-installation-chunk-chain-v1', sha256: base.installation.sha256 } } };
        await seed(db, [{ key: key(base), bytes: encoder.encode(JSON.stringify(legacy)) }]); await rejected(store.get(base.identity), 'unsupported-legacy-identity');
        evidence.push('Corrupt, legacy and noncanonical stored data rejects; never null/fallback');
      } else if (name === 'corrupt-stored-key-bounds') {
        const db = await raw(); await seed(db, [{ key: 'k'.repeat(LIMITS.keyBytes + 1), bytes: new Uint8Array([1]) }]);
        await rejected(store.put(base), 'corrupt-key'); check((await rows(db)).length === 1, 'Oversized corrupt key cannot escape scan budget');
        evidence.push('Explicit stored key byte bound and schema validation');
      } else if (name === 'corrupt-stored-key-schema' || name === 'corrupt-stored-key-type') {
        const db = await raw(), parsed = JSON.parse(key(base)); parsed[0] = 'wrong-key-domain';
        await seed(db, [{ key: name === 'corrupt-stored-key-type' ? 17 as any : JSON.stringify(parsed), bytes: new Uint8Array([1]) }]);
        await rejected(store.put(base), 'corrupt-key'); check((await rows(db)).length === 1, 'Corrupt key was neither ignored nor overwritten');
        evidence.push('Stored key type/domain/schema checked, not merely its length');
      } else if (name === 'request-success-before-ack') {
        const add = IDBObjectStore.prototype.add, transact = IDBDatabase.prototype.transaction, events: string[] = []; let acknowledged = false;
        IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
          const request = add.apply(this, args);
          if (this.name === STORE) request.addEventListener('success', () => { events.push('request'); void Promise.resolve().then(() => events.push(acknowledged ? 'EARLY' : 'pending')); });
          return request;
        };
        IDBDatabase.prototype.transaction = function (...args: Parameters<IDBDatabase['transaction']>) {
          const tx = transact.apply(this, args); if (this.name === DATABASE && args[1] === 'readwrite') tx.addEventListener('complete', () => events.push('complete')); return tx;
        };
        try { await store.put(base).then(() => { acknowledged = true; events.push('ack'); }); }
        finally { IDBObjectStore.prototype.add = add; IDBDatabase.prototype.transaction = transact; }
        check(events.join('|') === 'request|pending|complete|ack', 'Success must come only after complete: ' + events.join('|'));
        evidence.push('Actual add request success/microtask observed pending; complete precedes acknowledgement');
      } else if (name === 'abort-preflight-no-transaction') {
        const controller = new AbortController(), originalDigest = crypto.subtle.digest, digest = originalDigest.bind(crypto.subtle), transact = IDBDatabase.prototype.transaction;
        let release!: () => void, writes = 0, first = true;
        crypto.subtle.digest = (algorithm, input) => first ? (first = false, new Promise((resolve, reject) => { release = () => { void digest(algorithm, input).then(resolve, reject); }; })) : digest(algorithm, input);
        IDBDatabase.prototype.transaction = function (...args: Parameters<IDBDatabase['transaction']>) { if (this.name === DATABASE && args[1] === 'readwrite') writes++; return transact.apply(this, args); };
        try { const pending = store.put(base, controller.signal); controller.abort(); await rejected(pending, 'AbortError'); check(writes === 0, 'No write transaction during canceled hash'); release(); }
        finally { crypto.subtle.digest = originalDigest; IDBDatabase.prototype.transaction = transact; }
        check(await store.get(base.identity) === null, 'No canceled preflight data'); evidence.push('Held metadata hash cancellation before any write transaction');
      } else if (name === 'abort-precommit') {
        const controller = new AbortController(), add = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
          const request = add.apply(this, args); if (this.name === STORE) request.addEventListener('success', () => controller.abort()); return request;
        };
        try { await rejected(store.put(base, controller.signal), 'AbortError'); } finally { IDBObjectStore.prototype.add = add; }
        check(await store.get(base.identity) === null, 'Active transaction aborted before commit'); evidence.push('Real request success followed by active transaction abort; no committed data');
      } else if (name === 'abort-after-commit') {
        const controller = new AbortController(), transact = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function (...args: Parameters<IDBDatabase['transaction']>) {
          const tx = transact.apply(this, args);
          // Registered before the store's oncomplete; abort() is now too late, not a rollback.
          if (this.name === DATABASE && args[1] === 'readwrite') tx.addEventListener('complete', () => controller.abort()); return tx;
        };
        try { await store.put(base, controller.signal); } finally { IDBDatabase.prototype.transaction = transact; }
        check(controller.signal.aborted && !!await store.get(base.identity), 'Committed success survives late signal'); evidence.push('Actual complete event then abort signal; no fake rollback/compensating deletion');
      } else if (name === 'readonly-transaction-error') {
        const transact = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function (names, mode, options) { return transact.call(this, names, this.name === DATABASE && mode === 'readwrite' ? 'readonly' : mode, options); };
        try { await rejected(store.put(base), 'ReadOnlyError'); } finally { IDBDatabase.prototype.transaction = transact; }
        check(await store.get(base.identity) === null, 'ReadOnlyError is not success'); evidence.push('Injected readonly mode, actual Chromium ReadOnlyError/abort');
      } else if (name === 'request-constraint-error') {
        const add = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
          const request = add.apply(this, args); if (this.name === STORE) add.apply(this, args); return request;
        };
        try { await rejected(store.put(base), 'ConstraintError'); } finally { IDBObjectStore.prototype.add = add; }
        check(await store.get(base.identity) === null, 'Request error rolled back transaction'); evidence.push('Injected duplicate add produces actual IDB ConstraintError; no false success');
      } else if (name === 'injected-quota-error') {
        const add = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
          if (this.name === STORE) throw new DOMException('Synthetic quota fault', 'QuotaExceededError'); return add.apply(this, args);
        };
        try { await rejected(store.put(base), 'QuotaExceededError'); } finally { IDBObjectStore.prototype.add = add; }
        check(await store.get(base.identity) === null, 'Quota fault is not success'); evidence.push('Injected QuotaExceededError at add boundary; NOT actual physical storage exhaustion');
      } else if (name === 'close-inflight-is-not-rollback') {
        const add = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
          const request = add.apply(this, args); if (this.name === STORE) request.addEventListener('success', () => store.close()); return request;
        };
        try { await store.put(base); } finally { IDBObjectStore.prototype.add = add; }
        await rejected(store.get(base.identity), 'closed'); await rejected(store.put(base), 'closed');
        check(!!await (await open()).get(base.identity), 'Close allowed already-started commit to finish'); evidence.push('Connection close is not an in-flight transaction rollback claim');
      } else throw new Error('Unknown fixture case: ' + name);
    }
    return { name, assertions, evidence };
  } finally { for (const store of stores) store.close(); for (const db of databases) db.close(); }
}
