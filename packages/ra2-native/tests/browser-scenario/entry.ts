// SPDX-License-Identifier: GPL-3.0-or-later
// Private local-browser fixture, not application UI and never game execution.
import { MixSession, mixBlobSource, mixFilenameId } from '../../src/mix/index.js';
import { deriveExperimentalSingleHouseScenario as derive } from '../../src/scenario/index.js';
import type { ExperimentalDigestPolicy, ExperimentalScenarioVariant, ExperimentalScenarioManifest } from '../../src/scenario/index.js';
const input = document.querySelector<HTMLInputElement>('#installation')!, status = document.querySelector<HTMLElement>('#status')!;
const EXPECTED = { bytes: 204050, sha256: '9ffad3f52a777452a4803b58011d5bc13f6468069092cb4889139a3b1fd85c9f' };
const frozen = (value: unknown): boolean => !value || typeof value !== 'object' || (Object.isFrozen(value) && Object.values(value).every(frozen));
const sha = async (bytes: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))].map(b => b.toString(16).padStart(2, '0')).join('');
function check(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(message); }
const state: { done: boolean; error: string | null; report: Record<string, unknown> | null; outputs: { variant: string; bytes: Uint8Array; manifest: ExperimentalScenarioManifest }[] } = { done: false, error: null, report: null, outputs: [] };
(globalThis as unknown as { __scenario: typeof state }).__scenario = state;
document.querySelector('#convert')!.addEventListener('click', () => { void (async () => {
  const button = document.querySelector<HTMLButtonElement>('#convert')!; button.disabled = true;
  const session = new MixSession(); const report: Record<string, unknown> = { scope: 'Local FileList → graduated MIX parser → experimental scenario converter; no VM, no native-mode claim', externalResourcesServed: false, selectedFiles: 0, mixDisposed: false };
  try {
    status.textContent = 'Reading only the selected local MIX byte ranges…';
    const files = [...(input.files ?? [])]; check(files.length === 179, 'Expected 179 selected installation files'); report.selectedFiles = files.length;
    const candidates = files.filter(f => f.webkitRelativePath.split('/').length === 2 && f.name.toLowerCase() === 'multi.mix');
    check(candidates.length === 1, 'Expected exactly one root multi.mix'); const file = candidates[0]!;
    check(file.size === 25856283, 'Unexpected multi.mix size');
    const archive = await session.open(mixBlobSource(file)), id = mixFilenameId('mp02t2.map');
    const map = await archive.readEntry(id), sourceBefore = await sha(map); check(map.length === EXPECTED.bytes && sourceBefore === EXPECTED.sha256, 'Unexpected original MAP identity');
    report.mix = { name: file.name, bytes: file.size, entries: archive.entries.length, encrypted: archive.encrypted, checksum: archive.checksum, requestedMapName: 'mp02t2.map', computedId: id, stats: session.stats };
    report.source = { bytes: map.length, sha256: sourceBefore };
    for (const variant of ['mcv', 'zero-player-objects'] as ExperimentalScenarioVariant[]) for (const digestPolicy of ['retain-stale', 'omit-authored'] as ExperimentalDigestPolicy[]) {
      const result = await derive(map, { expectedSource: EXPECTED, variant, digestPolicy });
      check(await sha(result.bytes) === result.manifest.output.sha256, 'Output digest mismatch'); check(frozen(result.manifest), 'Mutable manifest');
      if (digestPolicy === 'retain-stale') check(result.manifest.output.sha256 === (variant === 'mcv'
        ? 'f501d1c703c110f894ea063f6c443cc6940cfbc773550f60617cccef384aea37'
        : '982f34b56f947e75cb7085f91c48ed1177a4f552cc01df1e8a190dbdf8f4f037'), 'Graduated M0/M1 byte mismatch');
      for (const name of ['Map', 'Preview', 'PreviewPack', 'IsoMapPack5', 'Terrain', 'OverlayPack', 'OverlayDataPack', 'Smudge', 'Lighting', 'Waypoints', 'Structures', 'Triggers', 'Events', 'Actions', 'Tags']) {
        const diff = result.manifest.sectionDiff.find(s => s.section === name); check(diff?.status === 'identical' && diff.before?.sha256 === diff.after?.sha256, `Changed protected section ${name}`);
      }
      state.outputs.push({ variant: variant + '-' + digestPolicy, bytes: result.bytes, manifest: result.manifest });
    }
    const ownershipProbe = await derive(map, { expectedSource: EXPECTED, variant: 'mcv', digestPolicy: 'retain-stale' });
    ownershipProbe.bytes.fill(0); check(await sha(state.outputs[0]!.bytes) === state.outputs[0]!.manifest.output.sha256, 'Output alias detected');
    const controller = new AbortController(), pending = derive(map, { expectedSource: EXPECTED, variant: 'mcv', digestPolicy: 'omit-authored', signal: controller.signal });
    controller.abort(); let aborted = false; try { await pending; } catch (error) { aborted = error instanceof Error && error.name === 'AbortError'; }
    check(aborted, 'Real browser cancellation failed'); report.abortObserved = aborted; report.ownedOutputs = true;
    check(await sha(map) === sourceBefore, 'Original extracted MAP mutated'); report.sourceUnchanged = true;
    report.outputs = state.outputs.map(output => ({ variant: output.variant, manifest: output.manifest })); report.crypto = 'browser crypto.subtle SHA-256, not injected';
    status.textContent = 'PASS — local selected 179 files, encrypted MIX index, original MAP SHA checked.\n' + state.outputs.map(x => `${x.variant}: ${x.bytes.length} bytes, SHA-256 ${x.manifest.output.sha256}`).join('\n') + '\nProtected terrain/packed/ambient sections unchanged; owned output and abort verified.\nRetain-stale is observation only; omit-authored has no native execution claim.';
  } catch (error) { state.error = String(error); report.error = state.error; status.textContent = 'FAIL — ' + state.error; }
  finally { session.dispose(); report.mixDisposed = true; state.report = report; state.done = true; button.disabled = false; }
})(); });
