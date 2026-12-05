// SPDX-License-Identifier: GPL-3.0-or-later
import type { GameHost } from '@carrick/game-sdk/game';
import { hasGameLifecycle } from '@carrick/lifecycle';
import { openNativeSaveDatabase, decodeNativeSaveBackup, NATIVE_BACKUP_LIMITS,
  type IndexedDBNativeSaves, type NativeSaveIdentity, type NativeSaveSnapshot, type NativeSessionWriter } from '@carrick/ra2-native';
import { createNativeHomeConfiguration, decodeNativeHomeConfiguration, encodeNativeHomeConfiguration, matchNativeHomeConfiguration,
  NATIVE_HOME_CONFIGURATION_LIMITS, type NativeHomeConfigurationCandidate } from './nativeHomeConfiguration.js';
import { openNativeHomeConfigurationStore, type NativeHomeConfigurationStore } from './nativeHomeConfigurationStore.js';
import { checkNativeIntent, isNativeHomeProfile, requireApprovedNativeConfiguration, requireApprovedNativeManifest, type NativeProfile, type PreparedNativeResources } from './nativeResources.js';
import type { NativeSessionConfiguration, NativeSessionOwner } from './nativeSessionOwner.js';

export interface NativeHomeSelection {
  readonly snapshot: NativeSaveSnapshot;
  readonly configuration: NativeHomeConfigurationCandidate | null;
  /** Only an approved sidecar chooses a recipe; missing metadata never authorizes a Run. */
  readonly profile: Exclude<NativeProfile, 'original'> | null;
  /** null resumes the explicitly selected existing row; bytes import an exact new UUID copy. */
  readonly importBytes: Uint8Array | null;
}
interface LaunchReceipt { writer: NativeSessionWriter | null; identity: NativeSaveIdentity | null; stopped: boolean; stoppedRevision: number | null }
function sameIdentity(a: NativeSaveIdentity, b: NativeSaveIdentity): boolean {
  return a.game === b.game && a.executable.name === b.executable.name && a.executable.sha256 === b.executable.sha256
    && a.runtime.id === b.runtime.id && a.runtime.version === b.runtime.version && a.runtime.sha256 === b.runtime.sha256
    && a.mod.id === b.mod.id && a.mod.sha256 === b.mod.sha256;
}
function checkSav(snapshot: NativeSaveSnapshot): void {
  if (![...snapshot.files].some(([path, bytes]) => path.endsWith('.sav') && bytes.length > 0)) throw new Error('native-home-no-committed-sav');
}
/** Coordinates metadata and real native stores only. No old-city DB, Save synthesis, deletion or CAS retry. */
export class NativeHomes {
  private nativeOpening: Promise<IndexedDBNativeSaves> | null = null;
  private configurationOpening: Promise<NativeHomeConfigurationStore> | null = null;
  private readonly operations = new Set<Promise<unknown>>();
  private closed = false;
  private closing: Promise<void> | null = null;
  private launch: LaunchReceipt | null = null;
  constructor(host: GameHost) {
    if (!hasGameLifecycle(host)) throw new Error('native-home-lifecycle-required');
  }
  private requireOpen(signal?: AbortSignal): void {
    checkNativeIntent(signal); if (this.closed) throw new Error('native-homes-closed');
  }
  private track<T>(operation: Promise<T>): Promise<T> {
    this.operations.add(operation);
    void operation.then(() => this.operations.delete(operation), () => this.operations.delete(operation));
    return operation;
  }
  private native(): Promise<IndexedDBNativeSaves> {
    this.requireOpen();
    return this.nativeOpening ??= this.track(openNativeSaveDatabase().then(store => {
      if (this.closed) { store.close(); throw new Error('native-homes-closed'); } return store;
    }));
  }
  private configurations(): Promise<NativeHomeConfigurationStore> {
    this.requireOpen();
    return this.configurationOpening ??= this.track(openNativeHomeConfigurationStore().then(store => {
      if (this.closed) { store.close(); throw new Error('native-homes-closed'); } return store;
    }));
  }
  list() { return this.track((async () => { const store = await this.native(); this.requireOpen(); return store.listSessions(); })()); }
  select(sessionId: string): Promise<NativeHomeSelection> {
    return this.track((async () => {
      const snapshot = await (await this.native()).readSnapshot(sessionId); this.requireOpen();
      if (!snapshot) throw new Error('native-home-not-found'); checkSav(snapshot);
      return this.selection(snapshot, null);
    })());
  }
  /** Capture the exact previous revision now; do not re-read a rotated backup during activation. */
  selectPrevious(sessionId: string): Promise<NativeHomeSelection> {
    return this.track((async () => this.importCandidate(await (await this.native()).exportBackup(sessionId, 'backup')))());
  }
  importCandidate(input: Blob | Uint8Array): Promise<NativeHomeSelection> {
    return this.track((async () => {
      this.requireOpen();
      if ((input instanceof Blob ? input.size : input.byteLength) > NATIVE_BACKUP_LIMITS.bytes) throw new Error('native-home-backup-size');
      const bytes = input instanceof Blob ? new Uint8Array(await input.arrayBuffer()) : new Uint8Array(input);
      const record = await decodeNativeSaveBackup(bytes); this.requireOpen();
      const snapshot = { metadata: record.metadata, files: new Map(record.files.map(file => [file.path, new Uint8Array(file.bytes)])) };
      checkSav(snapshot); return this.selection(snapshot, bytes);
    })());
  }
  private async selection(snapshot: NativeSaveSnapshot, importBytes: Uint8Array | null): Promise<NativeHomeSelection> {
    const configuration = await (await this.configurations()).get(snapshot.metadata.identity); this.requireOpen();
    const profile = configuration ? requireApprovedNativeConfiguration(configuration) : null;
    return Object.freeze({ snapshot, configuration, profile, importBytes });
  }
  attachConfiguration(selection: NativeHomeSelection, file: Blob): Promise<NativeHomeSelection> {
    return this.track((async () => {
      this.requireOpen();
      const captured = structuredClone(selection);
      if (file.size > NATIVE_HOME_CONFIGURATION_LIMITS.bytes) throw new Error('native-home-configuration-size');
      const configuration = await decodeNativeHomeConfiguration(new Uint8Array(await file.arrayBuffer())); this.requireOpen();
      const profile = requireApprovedNativeConfiguration(configuration);
      if (!await matchNativeHomeConfiguration(configuration, captured.snapshot.metadata.identity)) throw new Error('native-home-configuration-mismatch');
      this.requireOpen(); return Object.freeze({ ...captured, configuration, profile });
    })());
  }
  /** Synchronous configuration creation preserves the trusted Run stack. All writes occur ONLY in
   * activateWrites, which NativeSession invokes after its actual R/I/M/EXE preflight and owner drains.
   */
  configure(resources: PreparedNativeResources, runtimeIdentity: NativeSaveIdentity['runtime'], mode: 'temporary' | 'persistent',
    label: string, selected: NativeHomeSelection | null = null): NativeSessionConfiguration {
    this.requireOpen();
    if (resources.profile !== 'original' && !isNativeHomeProfile(resources.profile)) throw new Error('native-profile-not-approved');
    if (mode === 'persistent' && (resources.profile === 'original' || !resources.modPlan)) throw new Error('native-original-persistent-not-supported');
    if (resources.modPlan) requireApprovedNativeManifest(resources.modPlan.manifest, resources.modPlan.installation, resources.profile);
    else if (resources.profile !== 'original') throw new Error('native-recipe-not-approved');
    const selection = selected ? structuredClone(selected) : null;
    if (selection) {
      if (!selection.configuration || !resources.modPlan) throw new Error('native-home-matching-configuration-required');
      requireApprovedNativeConfiguration(selection.configuration);
      const expected = selection.snapshot.metadata.identity;
      if (expected.runtime.id !== runtimeIdentity.id || expected.runtime.version !== runtimeIdentity.version || expected.runtime.sha256 !== runtimeIdentity.sha256
        || expected.mod.id !== resources.modPlan.binding.id || expected.mod.sha256 !== resources.modPlan.binding.sha256) throw new Error('native-home-prepared-binding-mismatch');
    }
    const plan = resources.modPlan ? structuredClone(resources.modPlan) : undefined;
    const receipt: LaunchReceipt = { writer: null, identity: null, stopped: false, stoppedRevision: null }; this.launch = receipt;
    return { label, files: resources.files, modPlan: plan, mode, runtimeIdentity: structuredClone(runtimeIdentity),
      restore: selection ? { identity: selection.snapshot.metadata.identity, files: selection.snapshot.files } : undefined,
      activateWrites: mode === 'temporary' ? undefined : (identity, signal) => this.track((async () => {
        const requireCurrent = () => {
          this.requireOpen(signal);
          if (this.launch !== receipt) throw new DOMException('Native home intent replaced', 'AbortError');
        };
        requireCurrent();
        const configuration = await createNativeHomeConfiguration(plan!, identity);
        requireApprovedNativeConfiguration(configuration);
        if (selection && (!sameIdentity(selection.snapshot.metadata.identity, identity)
          || !await matchNativeHomeConfiguration(selection.configuration!, identity))) throw new Error('native-home-configuration-mismatch');
        requireCurrent();
        const configurations = await this.configurations(); requireCurrent();
        await configurations.put(configuration, signal); // Real configuration transaction completion first.
        requireCurrent();
        const saves = await this.native(); requireCurrent();
        const snapshot = selection ? selection.importBytes ? await saves.importBackup(selection.importBytes) : selection.snapshot
          : await saves.createSession(identity, label);
        // create/import have no AbortSignal API. A late cancellation may leave a committed unclaimed row.
        // Do not pretend rollback, delete it or proceed to adoption after cancellation.
        requireCurrent();
        if (!sameIdentity(snapshot.metadata.identity, identity)) throw new Error('native-home-created-identity-mismatch');
        const writer = await saves.adoptWriter(snapshot.metadata.sessionId, snapshot.metadata.revision, signal);
        // No post-commit cancellation check: preserve the real adoption result/fence, never compensate.
        receipt.identity = structuredClone(identity); receipt.writer = writer;
        return writer;
      })()),
    };
  }
  async stop(owner: NativeSessionOwner): Promise<void> {
    const receipt = this.launch; if (receipt) { receipt.stopped = false; receipt.stoppedRevision = null; }
    await owner.stop();
    if (receipt && this.launch === receipt) { receipt.stoppedRevision = receipt.writer?.revision ?? null; receipt.stopped = true; }
  }
  /** Stop/flush is NOT Save and cannot prove a complete multi-Commit world. User must first use
   * the original Save menu and observe its success. Export only the actual committed native files.
   */
  exportStopped(): Promise<{ backup: Uint8Array; configuration: Uint8Array; sessionId: string }> {
    return this.track((async () => {
      this.requireOpen(); const receipt = this.launch;
      if (!receipt?.stopped || !receipt.writer || !receipt.identity || receipt.stoppedRevision === null) throw new Error('native-home-stop-before-export');
      const revision = receipt.stoppedRevision, sessionId = receipt.writer.sessionId;
      await receipt.writer.flush(); this.requireOpen();
      if (receipt.writer.revision !== revision) throw new Error('native-home-export-revision-changed');
      const bytes = await (await this.native()).exportBackup(sessionId);
      const record = await decodeNativeSaveBackup(bytes);
      // A different tab may have committed a newer head under the same identity after our Stop.
      // Export this session's acknowledged revision only; never refresh/retry under a stale UI label.
      if (record.metadata.sessionId !== sessionId || record.metadata.revision !== revision) throw new Error('native-home-export-revision-changed');
      if (!sameIdentity(record.metadata.identity, receipt.identity)) throw new Error('native-home-export-identity-mismatch');
      checkSav({ metadata: record.metadata, files: new Map(record.files.map(file => [file.path, file.bytes])) });
      const candidate = await (await this.configurations()).get(receipt.identity);
      if (!candidate) throw new Error('native-home-matching-configuration-required');
      requireApprovedNativeConfiguration(candidate);
      const configuration = await encodeNativeHomeConfiguration(candidate); this.requireOpen();
      if (this.launch !== receipt || !receipt.stopped) throw new Error('native-home-export-intent-changed');
      return { backup: bytes, configuration, sessionId: receipt.writer.sessionId };
    })());
  }
  /** Call after owner.destroy has drained activation. Late DB opens are closed without adopting. */
  close(): Promise<void> {
    if (this.closing) return this.closing;
    this.closed = true;
    this.closing = (async () => {
      await Promise.allSettled([...this.operations]);
      const stores = await Promise.allSettled([this.nativeOpening, this.configurationOpening]);
      for (const store of stores) if (store.status === 'fulfilled') store.value?.close();
    })();
    return this.closing;
  }
}
