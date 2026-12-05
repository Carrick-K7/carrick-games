// SPDX-License-Identifier: GPL-3.0-or-later
import { NativeSession } from '../src/session.js';
import { directoryInstallation } from '../src/installation.js';
import { NATIVE_ARTIFACTS, sha256, checkAborted } from '../src/artifacts.js';
import { openNativeSaveDatabase, type IndexedDBNativeSaves, type NativeSessionWriter } from '../src/saves.js';
import { decodeNativeSaveBackup, encodeNativeSaveBackup, nativeRecordSnapshot, nativeSaveSha256, NATIVE_BACKUP_LIMITS, NATIVE_SAVE_FORMAT, type NativeSaveIdentity, type NativeSaveSnapshot, type NativeSaveMetadata } from '../src/saveBackup.js';
import type { InstallationFile } from '../src/files.js';
import { NativeCanvasHost } from './canvas-host.js';
import { prepareValidationScenario, type PreparedValidationScenario, type ValidationScenarioProfile } from './scenario-profile.js';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const directory = element<HTMLInputElement>('installation'), mode = element<HTMLSelectElement>('mode');
const profile = element<HTMLSelectElement>('scenarioProfile');
const run = element<HTMLButtonElement>('run'), pause = element<HTMLButtonElement>('pause'), stop = element<HTMLButtonElement>('stop'), exportButton = element<HTMLButtonElement>('export');
const backup = element<HTMLInputElement>('backup'), saved = element<HTMLSelectElement>('savedSession');
const list = element<HTMLButtonElement>('listSaves'), clear = element<HTMLButtonElement>('clearRestore');
const status = element('status'), canvas = element<HTMLCanvasElement>('gameCanvas');
let entries: InstallationFile[] = [], runtime: NativeSaveIdentity['runtime'] | null = null;
let session: NativeSession | null = null, active = false, preparing = false, operation = false, stopping = false, paused = false, terminal = false;
let restore: NativeSaveSnapshot | null = null, restoreFromDatabase = false, selectionRevision = 0, generation = 0;
let database: Promise<IndexedDBNativeSaves> | null = null, writer: NativeSessionWriter | null = null, metadata: NativeSaveMetadata | null = null;
let profileAbort: AbortController | null = null, profileRevision = 0, profilePreparing = false;
let preparedProfile: PreparedValidationScenario | null = null, profileError: string | null = null;
const host = new NativeCanvasHost(canvas, element('stage'), error => showError(error));
function say(text: string, error = false): void { status.textContent = text; status.dataset.error = String(error); }
function showError(error: unknown): void { say(`未完成：${error instanceof Error ? error.message : String(error)}。不代表保存或原版验收成功。`, true); }
function profileReady(): boolean {
  return profile.value === 'original' || (!profilePreparing && !profileError && preparedProfile?.profile === profile.value && !!preparedProfile.modPlan);
}
function controls(): void {
  run.disabled = active || operation || preparing || profilePreparing || !profileReady() || !runtime || !entries.length;
  pause.disabled = !active || preparing || operation || terminal;
  // A pending audio pause/export must not trap the user behind a disabled terminal Stop.
  stop.disabled = (!active && !profilePreparing) || stopping;
  exportButton.disabled = !session || preparing || operation || profilePreparing;
  // During data-only preparation the user may change resources/profile or Stop.
  // Once a native session starts, its immutable plan can only change after Stop.
  for (const field of [directory, mode, profile, backup, saved, list, clear]) field.disabled = active || operation || preparing;
  pause.textContent = paused ? 'Host 继续' : 'Host 暂停';
  canvas.dataset.gameRunning = String(active && !preparing && !operation && !paused && !terminal && session?.status.phase === 'running');
}
function invalidateProfile(): void {
  ++profileRevision; profileAbort?.abort(); profileAbort = null; profilePreparing = false;
  preparedProfile = null; profileError = null;
}
function prepareSelectedProfile(): void {
  invalidateProfile();
  element('profileIdentity').textContent = '尚无实验 ModPlan。SAV 仅保存复合指纹；不会从备份猜测或绕过 recipe/R/I/M。';
  if (profile.value === 'original') { element('profileNotice').textContent = '原程序 profile：不添加 ModPlan，不修改原文件选择。'; controls(); return; }
  if (!entries.length) { element('profileNotice').textContent = '实验 profile 等待选择原目录；不会退回原程序模式。'; controls(); return; }
  const ticket = profileRevision, selectedProfile = profile.value as ValidationScenarioProfile;
  const controller = new AbortController(); profileAbort = controller; profilePreparing = true;
  element('profileNotice').textContent = '正在本地读取 MIX 并准备实验 omit-Digest MAP/独立 I/M；可换目录/profile或停止。尚未启动原程序、尚未取得 writer。'; controls();
  void prepareValidationScenario(entries, selectedProfile, controller.signal).then(result => {
    if (controller.signal.aborted || ticket !== profileRevision || profile.value !== selectedProfile) return;
    preparedProfile = result;
    const plan = result.modPlan;
    if (!plan) throw new Error('实验 profile 没有 ModPlan；禁止 fallback');
    element('profileNotice').textContent = `实验 Isle 单人图准备完毕（非完整和平）。原文件 ${result.evidence!.originalFiles} 个不变；派生 MAP 仅作只读 overlay，旧 Digest 已省略，原程序结果待实测。`;
    element('profileIdentity').textContent = `I=${plan.installation.sha256} · M=${plan.manifestSha256} · final=${plan.binding.sha256}。implementation SHA 只是来源引用，不是授权。备份不能自描述此 recipe。`;
  }).catch(error => {
    if (controller.signal.aborted || ticket !== profileRevision) return;
    preparedProfile = null; profileError = error instanceof Error ? error.message : String(error);
    element('profileNotice').textContent = `实验 profile 准备失败：${profileError}。禁止启动，不回退、不取得 writer。`;
    showError(error);
  }).finally(() => {
    if (ticket !== profileRevision) return;
    profileAbort = null; profilePreparing = false; controls();
  });
}
function db(): Promise<IndexedDBNativeSaves> { return database ??= openNativeSaveDatabase().catch(error => { database = null; throw error; }); }
async function closeDatabase(): Promise<void> { const opened = database; database = null; if (opened) (await opened).close(); }
function restoreText(): void {
  element('restoreNotice').textContent = restore
    ? `已选择 ${[...restore.files.keys()].filter(path => /\.sav$/i.test(path)).length} 个 SAV，尚未挂载。运行时严格校验 EXE/R/I/M 身份；备份不能自描述 recipe，须重选相同目录/profile，之后仍需原版菜单 Load。${restoreFromDatabase && mode.value === 'persistent' ? '运行将显式接管该会话 CAS 写入，旧标签页不再可写。' : '不会覆盖备份来源。'}`
    : '未选择存档。挂载字节不等于原世界已恢复；校验通过后才能交给原版程序读取。';
}
directory.addEventListener('change', () => {
  if (active || preparing || operation) return;
  invalidateProfile();
  try {
    entries = directoryInstallation(directory.files ?? []);
    element('selection').textContent = `已本地选择 ${entries.length} 个文件（只读，尚未验证）。原目录不会被修改，文件不会上传。`;
    say('目录尚未通过原版文件/身份预检；运行只会尝试真实安装，不使用替代 EXE。');
  } catch (error) { entries = []; showError(error); }
  prepareSelectedProfile();
});
profile.addEventListener('change', () => { if (!active && !preparing && !operation) { prepareSelectedProfile(); restoreText(); } });
mode.addEventListener('change', restoreText);
list.addEventListener('click', () => { void (async () => {
  operation = true; controls();
  try {
    const rows = await (await db()).listSessions();
    saved.replaceChildren(new Option('新会话', ''));
    for (const row of rows) saved.add(new Option(`${row.label} · r${row.revision} · ${row.sessionId.slice(0, 8)}`, row.sessionId));
    restore = null; restoreFromDatabase = false; backup.value = ''; selectionRevision++; restoreText();
    say(`独立原生数据库中有 ${rows.length} 个会话；列表读取不会取得写入权。`);
  } catch (error) { showError(error); } finally { operation = false; controls(); }
})(); });
saved.addEventListener('change', () => { void (async () => {
  const revision = ++selectionRevision, id = saved.value; restore = null; restoreFromDatabase = false; backup.value = ''; operation = true; controls();
  try { const snapshot = id ? await (await db()).readSnapshot(id) : null; if (id && !snapshot) throw new Error('native-save-not-found'); if (revision === selectionRevision) { restore = snapshot; restoreFromDatabase = !!snapshot; restoreText(); } }
  catch (error) { showError(error); } finally { operation = false; controls(); }
})(); });
backup.addEventListener('change', () => { void (async () => {
  const revision = ++selectionRevision; restore = null; restoreFromDatabase = false; saved.value = ''; operation = true; controls();
  try {
    const file = backup.files?.[0]; if (!file) return;
    if (file.size > NATIVE_BACKUP_LIMITS.bytes) throw new Error('native-save-backup-size');
    const checked = nativeRecordSnapshot(await decodeNativeSaveBackup(new Uint8Array(await file.arrayBuffer())));
    if (![...checked.files.keys()].some(path => /\.sav$/i.test(path))) throw new Error('备份没有 SAV，不能声称恢复了世界');
    if (revision === selectionRevision) { restore = checked; restoreText(); say('仅校验备份容器并选择待挂载字节；尚未运行或恢复原版世界。'); }
  } catch (error) { showError(error); } finally { restoreText(); operation = false; controls(); }
})(); });
clear.addEventListener('click', () => { selectionRevision++; restore = null; restoreFromDatabase = false; saved.value = ''; backup.value = ''; restoreText(); });

run.addEventListener('click', event => {
  // NativeSession starts audio in start(): call synchronously from the actual run gesture.
  if (!event.isTrusted || !runtime || !entries.length || active || operation || preparing || profilePreparing || !profileReady()) return;
  const ticket = ++generation, selectedRestore = restore, existing = restoreFromDatabase, persistent = mode.value === 'persistent';
  const selectedModPlan = profile.value === 'original' ? undefined : preparedProfile!.modPlan;
  active = true; preparing = true; paused = false; terminal = false; writer = null; metadata = null;
  try {
    const next = new NativeSession({
      label: 'Local original RA2 validation', files: entries, modPlan: selectedModPlan, mode: persistent ? 'persistent' : 'temporary', runtimeIdentity: runtime,
      assetUrl: path => new URL(`/${path}`, location.origin).href,
      restore: selectedRestore ? { identity: selectedRestore.metadata.identity, files: selectedRestore.files } : undefined,
      activateWrites: async (identity, signal) => {
        checkAborted(signal);
        if (!persistent) {
          const now = Date.now(); metadata = { format: NATIVE_SAVE_FORMAT, identity, sessionId: crypto.randomUUID(), revision: 0, label: 'Local original RA2 validation (temporary)', createdAt: now, updatedAt: now, parent: selectedRestore ? { sessionId: selectedRestore.metadata.sessionId, revision: selectedRestore.metadata.revision } : null };
          return { durability: 'volatile', async commit() {} };
        }
        const store = await db(); checkAborted(signal);
        let snapshot: NativeSaveSnapshot;
        if (selectedRestore && existing) snapshot = selectedRestore;
        else if (selectedRestore) {
          // Re-encode already validated opaque bytes; import is a new row, never source overwrite.
          const record = { metadata: selectedRestore.metadata, files: await Promise.all([...selectedRestore.files].map(async ([path, bytes]) => ({ path, bytes, sha256: await nativeSaveSha256(bytes) }))) };
          checkAborted(signal); snapshot = await store.importBackup(await encodeNativeSaveBackup(record));
        } else snapshot = await store.createSession(identity, 'Local original RA2 validation');
        checkAborted(signal);
        // Explicit Run is the takeover intent. Never refresh/re-adopt after a stale-writer error.
        const adopted = await store.adoptWriter(snapshot.metadata.sessionId, snapshot.metadata.revision, signal); checkAborted(signal);
        writer = adopted; metadata = snapshot.metadata; return adopted;
      },
      onStatus: value => {
        if (ticket !== generation) return;
        terminal = ['blocked', 'error', 'exited', 'stopped'].includes(value.phase);
        say(`原版进程状态 ${value.phase}：${value.detail}。未验收；进程状态不代表原版玩法通过。`, ['blocked', 'error'].includes(value.phase)); controls();
      },
      onError: error => { if (ticket === generation) showError(error); },
    });
    session = next; host.attach(next); controls();
    void next.start().then(() => {
      if (ticket !== generation) return;
      preparing = false; controls(); canvas.focus({ preventScroll: true });
      if (selectedRestore) element('restoreNotice').textContent = '原生存档字节已挂载到 guest；仍须在原版菜单选择 Load。未证明原世界恢复。';
    }).catch(async error => {
      if (ticket !== generation) return;
      try { await host.stop(); } catch (cleanupError) { error = new AggregateError([error, cleanupError], '启动失败且写入/停止未完成'); }
      if (ticket !== generation) return;
      active = false; preparing = false; terminal = true; showError(error); controls();
    });
  } catch (error) { active = false; preparing = false; showError(error); controls(); }
});
pause.addEventListener('click', () => { void (async () => {
  if (!active || operation) return; const ticket = generation; operation = true; controls(); const target = !paused;
  try { await host.pause(target); if (ticket !== generation) return; paused = target; say(paused ? 'Host 已暂停同一进程；不是原版 Save。' : 'Host 已继续同一进程；未验收。'); if (!paused) canvas.focus({ preventScroll: true }); }
  catch (error) { if (ticket === generation) { terminal = true; showError(error); } } finally { if (ticket === generation) { operation = false; controls(); } }
})(); });
stop.addEventListener('click', () => { void (async () => {
  if (profilePreparing && !active) {
    invalidateProfile(); element('profileNotice').textContent = '实验 profile 准备已取消；请重新选择 profile 或目录。不 fallback、不启动原程序、不取得 writer。';
    element('profileIdentity').textContent = '准备已取消，没有可启动的 ModPlan。'; say('实验场景准备已停止或取消；未运行原程序。'); controls(); return;
  }
  if (!active || stopping) return; ++generation; invalidateProfile(); stopping = true; operation = true; controls();
  try { await host.stop(); await writer?.flush(); say('原版执行会话已停止或取消；仅等待了已发出的写入，没有发出 Save 命令。未验收。'); }
  catch (error) { showError(error); }
  finally {
    active = false; preparing = false; stopping = false; operation = false; paused = true;
    if (profile.value !== 'original') { element('profileNotice').textContent = '实验会话已停止；重新运行须重选 profile 或目录准备，不复用旧准备结果。'; element('profileIdentity').textContent = '没有待启动的 ModPlan；已提交 SAV 的复合身份保持不变。'; }
    controls();
  }
})(); });
exportButton.addEventListener('click', () => { void (async () => {
  if (!session || operation) return; const ticket = generation, exporting = session; operation = true; controls();
  try {
    if (active) { await host.pause(true); if (ticket !== generation) return; paused = true; }
    await exporting.flushNativeWrites(); if (ticket !== generation) return;
    await writer?.flush(); if (ticket !== generation) return;
    const writes = exporting.files.exportWrites();
    if (![...writes.keys()].some(path => /\.sav$/i.test(path))) { say('没有已写入的 *.sav。请先在原版菜单保存，再导出；RA2.INI 不等于世界存档。'); return; }
    if (!metadata || !exporting.identity) throw new Error('native-save-identity-not-ready');
    const bytes = writer ? await (await db()).exportBackup(writer.sessionId) : await encodeNativeSaveBackup({
      metadata: { ...metadata, updatedAt: Math.max(metadata.updatedAt, Date.now()) },
      files: await Promise.all([...writes].map(async ([path, bytes]) => ({ path, bytes, sha256: await nativeSaveSha256(bytes) }))),
    });
    if (ticket !== generation) return;
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }));
    const link = document.createElement('a'); link.href = url; link.download = `ra2-native-${metadata.sessionId}.cgrsav`; link.hidden = true; element('gameApp').append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    say('已交给浏览器下载原生备份容器；请确认下载完成。仅含已提交的 SAV/RA2.INI，未证明原版 Load 或 Windows 兼容。Host 保持暂停。');
  } catch (error) { if (ticket === generation) showError(error); } finally { if (ticket === generation) { operation = false; controls(); } }
})(); });
window.addEventListener('beforeunload', event => { if (active || profilePreparing) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('pagehide', () => {
  ++generation; invalidateProfile();
  // Best effort only: browsers cannot guarantee awaiting pagehide. UI requires explicit Stop.
  void host.stop().catch(() => {}).finally(async () => { host.dispose(); await closeDatabase().catch(() => {}); });
});

/** Local tool observation only: no guest memory, game bytes, serials or writable controls exposed. */
export function nativeValidationSnapshot() {
  const plan = preparedProfile?.modPlan;
  return { active, preparing, paused, terminal, status: session?.status ?? null, presentedFrames: session?.presentedFrames ?? 0, shellPage: session?.shellPage ?? null, frameSize: session?.frameSize ?? null,
    profile: { selected: profile.value, revision: profileRevision, preparing: profilePreparing, ready: profileReady(), error: profileError,
      evidence: preparedProfile?.evidence ?? null,
      plan: plan ? { domainVersion: plan.domainVersion, installation: plan.installation, manifest: plan.manifest, manifestSha256: plan.manifestSha256, binding: plan.binding } : null },
  };
}

void (async () => {
  try {
    const url = new URL('/native/identity.json', location.origin).href;
    const response = await fetch(url, { credentials: 'omit', cache: 'no-store' });
    if (!response.ok || response.url !== url) throw new Error('native-runtime-identity-http');
    const manifest = await response.json();
    if (manifest.schemaVersion !== 1 || manifest.runtime?.id !== 'carrick-ra2-native-local' || manifest.runtime?.version !== 'validation-1' || !manifest.inputs || manifest.inputs.artifacts?.length !== 3) throw new Error('native-runtime-identity-schema');
    for (const [key, spec] of Object.entries(NATIVE_ARTIFACTS)) {
      const actual = manifest.inputs.artifacts.find((value: { key: string }) => value.key === key);
      if (!actual || actual.path !== spec.path || actual.sha256 !== spec.sha256 || actual.bytes !== spec.bytes) throw new Error(`native-runtime-identity-artifact:${key}`);
    }
    if (await sha256(new TextEncoder().encode(JSON.stringify(manifest.inputs))) !== manifest.runtime.sha256) throw new Error('native-runtime-identity-hash');
    runtime = manifest.runtime;
    element('identity').textContent = `本地 runtime ${runtime!.sha256}（源码+固定工件绑定，不是原版兼容性证明）。`;
    say('尚未启动原版程序。请选择合法完整安装目录；缺失文件将阻止启动，不会代用测试程序。');
  } catch (error) { element('identity').textContent = '身份核对失败，禁止运行。'; showError(error); }
  finally { controls(); }
})();
