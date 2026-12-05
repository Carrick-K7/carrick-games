// SPDX-License-Identifier: GPL-3.0-or-later
// Private validation-tool profile. Data preparation only: no VM, writer, DOM,
// save construction, resource upload, production mode UI or persistent sidecar.
import {
  MixSession, mixBlobSource, mixFilenameId, deriveExperimentalSingleHouseScenario,
  createNativeModPlan, fingerprintInstallation, NativeFileProvider,
  type InstallationFile, type NativeModPlan, type ExperimentalScenarioManifest,
} from '../src/index.js';

export type ValidationScenarioProfile = 'original' | 'experimental-isle-single-house';
export const EXPERIMENTAL_ISLE_PROFILE = Object.freeze({
  id: 'experimental-isle-single-house' as const,
  archive: 'multi.mix', map: 'mp02t2.map',
  sourceBytes: 204050,
  sourceSha256: '9ffad3f52a777452a4803b58011d5bc13f6468069092cb4889139a3b1fd85c9f',
  outputBytes: 204317,
  outputSha256: 'a85adcec508f3297b1b5587b2dd63ce9e3ef8ec8e5b0e1817099640556649b5e',
  // Provenance reference to the reviewed implementation; NOT code authentication or entitlement.
  implementationSha256: 'e801e98afdab37ffdbee25bbb9fddfdb9e3f178a6905e52d96fc53bf4dc659eb',
  digestPolicy: 'omit-authored' as const,
});
export interface PreparedValidationScenario {
  readonly profile: ValidationScenarioProfile;
  readonly modPlan: NativeModPlan | undefined;
  readonly evidence: Readonly<{
    originalFiles: number;
    independentInstallationSha256: string;
    archive: string;
    computedMapId: number;
    mix: Readonly<{ archives: number; entries: number; requestedBytes: number; readCalls: number }>;
    derivation: ExperimentalScenarioManifest;
  }> | null;
}
function checkAbort(signal?: AbortSignal): void { if (signal?.aborted) throw new DOMException('Validation profile preparation canceled', 'AbortError'); }
function fail(message: string): never { throw new Error(`validation-profile-${message}`); }
async function cancellable<T>(operation: Promise<T>, signal?: AbortSignal): Promise<T> {
  let aborted: () => void = () => {};
  try { return await new Promise<T>((resolve, reject) => {
    aborted = () => reject(new DOMException('Validation profile preparation canceled', 'AbortError'));
    signal?.addEventListener('abort', aborted, { once: true }); operation.then(resolve, reject); if (signal?.aborted) aborted();
  }); } finally { signal?.removeEventListener('abort', aborted); }
}
/** Original files remain separate from the fixed MAP read overlay. Caller owns
 * generation fences; this helper has no active-session/global state or fallback. */
export async function prepareValidationScenario(
  originalFiles: readonly InstallationFile[], profile: ValidationScenarioProfile, signal?: AbortSignal,
): Promise<PreparedValidationScenario> {
  checkAbort(signal);
  if (profile === 'original') return Object.freeze({ profile, modPlan: undefined, evidence: null });
  if (profile !== EXPERIMENTAL_ISLE_PROFILE.id) fail('unknown');
  const files = originalFiles.map(entry => {
    if (typeof entry.path !== 'string' || !(entry.file instanceof Blob)) fail('installation');
    return { path: entry.path, file: new Blob([entry.file]) };
  });
  const originals = new NativeFileProvider('Original profile input validation', files);
  if (originals.hasKnownFile('all01t.map')) fail('loose-campaign-map-present-select-originals-only');
  const matches = files.filter(entry => entry.path.replace(/\\/g, '/').toLowerCase() === EXPERIMENTAL_ISLE_PROFILE.archive);
  if (matches.length !== 1) fail('missing-or-ambiguous-multi-mix');
  const reader = new MixSession({ signal });
  try {
    const archive = await reader.open(mixBlobSource(matches[0]!.file)); checkAbort(signal);
    const computedMapId = mixFilenameId(EXPERIMENTAL_ISLE_PROFILE.map), source = await archive.readEntry(computedMapId); checkAbort(signal);
    const derived = await deriveExperimentalSingleHouseScenario(source, {
      expectedSource: { bytes: EXPERIMENTAL_ISLE_PROFILE.sourceBytes, sha256: EXPERIMENTAL_ISLE_PROFILE.sourceSha256 },
      variant: 'mcv', digestPolicy: EXPERIMENTAL_ISLE_PROFILE.digestPolicy, signal,
    }); checkAbort(signal);
    if (derived.manifest.output.bytes !== EXPERIMENTAL_ISLE_PROFILE.outputBytes || derived.manifest.output.sha256 !== EXPERIMENTAL_ISLE_PROFILE.outputSha256) fail('unexpected-derived-output');
    // Explicit independent original-I computation; the public plan constructor
    // recomputes it and checks the expectation using only these original files.
    const independentInstallationSha256 = await cancellable(fingerprintInstallation(files, signal), signal); checkAbort(signal);
    const modPlan = await createNativeModPlan(files, {
      expectedInstallationSha256: independentInstallationSha256,
      recipe: {
        id: derived.manifest.recipe.id, version: String(derived.manifest.recipe.version),
        implementationSha256: EXPERIMENTAL_ISLE_PROFILE.implementationSha256,
        options: { profile, variant: 'mcv', digest: EXPERIMENTAL_ISLE_PROFILE.digestPolicy, experimental: true },
      },
      sourceDigests: [{ kind: 'map', id: EXPERIMENTAL_ISLE_PROFILE.map, size: derived.manifest.source.bytes, sha256: derived.manifest.source.sha256 }],
      overlays: [{ path: 'all01t.map', bytes: derived.bytes }],
    }, { signal }); checkAbort(signal);
    if (modPlan.installation.sha256 !== independentInstallationSha256) fail('independent-installation-mismatch');
    return Object.freeze({ profile, modPlan, evidence: Object.freeze({ originalFiles: files.length, independentInstallationSha256,
      archive: EXPERIMENTAL_ISLE_PROFILE.archive, computedMapId, mix: reader.stats, derivation: derived.manifest }) });
  } finally { reader.dispose(); }
}
