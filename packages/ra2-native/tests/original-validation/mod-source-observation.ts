// SPDX-License-Identifier: GPL-3.0-or-later
// Read-only pass-through observations. No holds, guest writes, synthesized saves,
// altered native callbacks, API results or persistence transaction outcomes.
export async function installModSourceObservation({ srcRoot, browserGeneration }: { srcRoot: string; browserGeneration: number }) {
  const api = await import(/* @vite-ignore */ `/@fs${srcRoot}/index.ts`);
  const host = await import(/* @vite-ignore */ '/entry.ts');
  const g = (globalThis as any).__sessionTrace;
  const p: any = { browserGeneration, events: [], mapReads: [], adoptCalls: 0, coreStarts: 0, writer: null, store: null, sequence: 0, missionSaved: false };
  const hashes: Promise<unknown>[] = [];
  (globalThis as any).__modObservation = p;
  const event = (type: string, data: any = {}) => { const row = { sequence: ++p.sequence, at: performance.now(), wall: Date.now(), browserGeneration, type, ...data }; p.events.push(row); return row; };
  const sha = async (bytes: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const error = (value: any) => ({ name: value?.name, message: String(value?.message ?? value), kind: value?.kind });
  const tx = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (...args: any[]) {
    const transaction: IDBTransaction = (tx as any).apply(this, args);
    if (this.name === api.NATIVE_SAVE_DATABASE) {
      const row = event('idb-transaction-open', { mode: transaction.mode, stores: [...transaction.objectStoreNames] });
      transaction.addEventListener('complete', () => event('idb-transaction-complete', { transaction: row.sequence, mode: transaction.mode }));
      transaction.addEventListener('abort', () => event('idb-transaction-abort', { transaction: row.sequence, error: error(transaction.error) }));
    }
    return transaction;
  } as any;
  const adopt = api.IndexedDBNativeSaves.prototype.adoptWriter;
  api.IndexedDBNativeSaves.prototype.adoptWriter = function (...args: any[]) {
    p.adoptCalls++; event('writer-adopt-request', { sessionId: args[0], revision: args[1] });
    return adopt.apply(this, args).then((writer: any) => {
      p.store = this; p.writer = writer; event('writer-adopt-complete', { sessionId: writer.sessionId, revision: writer.revision });
      const commit = writer.commit;
      writer.commit = function (path: string, bytes: Uint8Array) {
        const row = event('store-commit-request', { path, bytes: bytes.length, revision: writer.revision });
        const promise = commit.call(this, path, bytes);
        void promise.then(() => event('store-commit-complete', { request: row.sequence, path, revision: writer.revision }), (value: unknown) => event('store-commit-error', { request: row.sequence, error: error(value) }));
        return promise;
      };
      return writer;
    });
  };
  const start = api.VmCore.prototype.start;
  api.VmCore.prototype.start = function (...args: any[]) {
    p.coreStarts++;
    const provider = (this as any).source.files;
    for (const method of ['read', 'readPrefix', 'readRange'] as const) {
      const original = provider[method]; if (!original) continue;
      provider[method] = function (...readArgs: any[]) {
        const promise = original.apply(this, readArgs);
        if (/(?:^|[/\\])all01t\.map$/i.test(readArgs[0])) {
          const row = event('core-map-read-request', { method, path: readArgs[0], offset: method === 'readRange' ? readArgs[1] : 0, requested: method === 'readRange' ? readArgs[2] : method === 'readPrefix' ? readArgs[1] : null });
          p.mapReads.push(row);
          hashes.push(promise.then(async (value: any) => {
            const bytes = method === 'readPrefix' ? value?.bytes : value;
            row.bytes = bytes?.length ?? null; row.sha256 = bytes ? await sha(bytes) : null; row.totalSize = method === 'readPrefix' ? value?.totalSize : null;
          }, (value: unknown) => { row.error = error(value); }));
        }
        return promise;
      };
    }
    event('core-start', { originalEntries: g.session?.entries?.length, originalHasDerived: g.session?.files.hasKnownFile('all01t.map'), guestProviderDistinct: provider !== g.session?.files, guestHasDerived: provider.hasKnownFile('all01t.map') });
    return start.apply(this, args);
  };
  const draw = api.NativeSession.prototype.draw;
  api.NativeSession.prototype.draw = function (...args: any[]) {
    const value = draw.apply(this, args), visible = !!g.core?.shim?.inspectVisibleControlContent().some((c: any) => c.displayText === 'Mission Saved');
    if (visible !== p.missionSaved) { p.missionSaved = visible; event('mission-saved-visible', { visible }); }
    return value;
  };
  (globalThis as any).__modReadDurable = async (includeBytes = false) => {
    if (!p.store || !p.writer) return null;
    const saved = await p.store.readSnapshot(p.writer.sessionId); if (!saved) throw new Error('Missing durable native session');
    const files = [];
    for (const [path, bytes] of saved.files as Map<string, Uint8Array>) {
      const file: any = { path, bytes: bytes.length, sha256: await sha(bytes) };
      if (includeBytes) { let binary = ''; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192)); file.base64 = btoa(binary); }
      files.push(file);
    }
    return { metadata: saved.metadata, files };
  };
  (globalThis as any).__modSnapshot = async (label: string) => {
    await Promise.all(hashes);
    const snapshot = await (globalThis as any).__playSnapshot(label), plan = g.session?.options?.modPlan;
    snapshot.host = host.nativeValidationSnapshot();
    snapshot.mod = { browserGeneration, coreStarts: p.coreStarts, adoptCalls: p.adoptCalls, events: [...p.events], mapReads: [...p.mapReads], missionSaved: p.missionSaved,
      originalEntries: g.session?.entries?.length ?? null, selectedFileCount: document.querySelector<HTMLInputElement>('#installation')?.files?.length,
      originalProviderHasDerivedMap: g.session ? g.session.files.hasKnownFile('all01t.map') : null,
      guestProviderDistinct: g.session ? g.session.guestFiles !== g.session.files : null,
      guestProviderHasDerivedMap: g.session ? g.session.guestFiles.hasKnownFile('all01t.map') : null,
      plan: plan ? { installation: plan.installation, manifest: plan.manifest, manifestSha256: plan.manifestSha256, binding: plan.binding } : null,
      sessionId: p.writer?.sessionId ?? null, revision: p.writer?.revision ?? null,
    };
    snapshot.durable = await (globalThis as any).__modReadDurable(false); return snapshot;
  };
  event('observer-installed');
}

/** Separate pre-VM negative preflights using an ACTUAL saved snapshot and public
 * NativeSession/ModPlan. No altered plan is ever allowed into an original Core. */
export async function runModSourceNegativePreflights({ srcRoot, sessionId, runtime }: { srcRoot: string; sessionId: string; runtime: any }) {
  const api = await import(/* @vite-ignore */ `/@fs${srcRoot}/index.ts`);
  const helper = await import(/* @vite-ignore */ '/scenario-profile.ts');
  const p = (globalThis as any).__modObservation;
  const files = api.directoryInstallation(document.querySelector<HTMLInputElement>('#installation')!.files!);
  const prepared = await helper.prepareValidationScenario(files, 'experimental-isle-single-house');
  const plan = prepared.modPlan!, store = await api.openNativeSaveDatabase();
  const snapshots = async (saved: any) => ({ metadata: saved.metadata, files: await Promise.all([...saved.files].map(async ([path, bytes]: any) => ({ path, bytes: bytes.length,
    sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))].map(b => b.toString(16).padStart(2, '0')).join(''),
  }))) });
  try {
    const saved = await store.readSnapshot(sessionId); if (!saved) throw new Error('Actual restore snapshot required for negative preflight');
    const before = await snapshots(saved), output = [];
    for (const variant of ['changed-byte', 'changed-recipe', 'wrong-binding']) {
      const overlays = plan.overlays.map((o: any) => ({ path: o.path, bytes: new Uint8Array(o.bytes) }));
      if (variant === 'changed-byte') overlays[0]!.bytes[0] ^= 1;
      const candidate = variant === 'wrong-binding' ? { ...plan, binding: { ...plan.binding, sha256: '0'.repeat(64) } }
        : await api.createNativeModPlan(files, { expectedInstallationSha256: plan.installation.sha256,
          recipe: variant === 'changed-recipe' ? { ...plan.manifest.recipe, options: { ...plan.manifest.recipe.options, negative: true } } : plan.manifest.recipe,
          sourceDigests: plan.manifest.sourceDigests, overlays });
      const starts = p.coreStarts, adopts = p.adoptCalls; let activationCalls = 0, failure: string | null = null;
      const session = new api.NativeSession({ label: 'Negative mod restore preflight only', files, modPlan: candidate, mode: 'persistent', runtimeIdentity: runtime,
        restore: { identity: saved.metadata.identity, files: saved.files }, assetUrl: (path: string) => new URL('/' + path, location.origin).href,
        activateWrites: async () => { activationCalls++; throw new Error('Unexpected negative writer activation'); },
      });
      try { await session.start(); } catch (error) { failure = String(error); } finally { await session.destroy(); }
      if (!failure || activationCalls || p.coreStarts !== starts || p.adoptCalls !== adopts) throw new Error('Negative restore reached writer/Core');
      if (!/native-(?:save-installation-or-runtime|mod-binding)-mismatch/.test(failure)) throw new Error('Unexpected negative rejection: ' + failure);
      output.push({ variant, failure, originalI: candidate.installation.sha256, candidateM: candidate.manifestSha256, candidateBinding: candidate.binding,
        expectedRestoreMod: saved.metadata.identity.mod, activationCalls, writerAdoptDelta: p.adoptCalls - adopts, coreStartDelta: p.coreStarts - starts,
        cleanup: { dead: (session as any).dead, coreReleased: (session as any).core === null, audioReleased: (session as any).audio === null } });
    }
    const after = await snapshots(await store.readSnapshot(sessionId)); if (JSON.stringify(after) !== JSON.stringify(before)) throw new Error('Negative preflight changed durable source');
    return { sessionId, before, after, cases: output, durableSourceUnchanged: true };
  } finally { store.close(); }
}
