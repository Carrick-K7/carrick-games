// SPDX-License-Identifier: GPL-3.0-or-later
import { directoryInstallation, NativeFileProvider, prepareRa2Source, MixSession, mixBlobSource, mixFilenameId,
  deriveExperimentalSingleHouseScenario, EXPERIMENTAL_SINGLE_HOUSE_RECIPE, createNativeModPlan,
  type InstallationFile, type NativeModPlan, type NativeModManifest, type NativeModSourceDigest, type MixArchive } from '@carrick/ra2-native';
import type { NativeHomeConfigurationCandidate } from './nativeHomeConfiguration.js';
import { appendGiGrizzlySlots } from './nativeGiGrizzlySlots.js';
import { deriveSovietConstruction } from './nativeSovietConstruction.js';

export type NativeProfile = 'original' | typeof NATIVE_EXPERIMENT.profile | typeof NATIVE_CONSTRUCTION.profile | typeof NATIVE_SOVIET.profile;
/** Reviewed M0 data recipe only. This is NOT a complete peaceful profile or M3/M4 rules adoption. */
export const NATIVE_EXPERIMENT = Object.freeze({
  profile: 'experimental-isle-single-house' as const, archive: 'multi.mix', map: 'mp02t2.map',
  sourceBytes: 204050, sourceSha256: '9ffad3f52a777452a4803b58011d5bc13f6468069092cb4889139a3b1fd85c9f',
  outputBytes: 204317, outputSha256: 'a85adcec508f3297b1b5587b2dd63ce9e3ef8ec8e5b0e1817099640556649b5e',
  implementationSha256: 'e801e98afdab37ffdbee25bbb9fddfdb9e3f178a6905e52d96fc53bf4dc659eb',
});
// A different opt-in identity. No targets, added units, old-save migration or blanket peace claim.
export const NATIVE_CONSTRUCTION = Object.freeze({
  profile: 'experimental-isle-gi-grizzly-construction' as const,
  id: 'experimental-ra2-mp02t2-gi-grizzly-construction', version: '2',
  // SHA-256 of the two source-file SHA-256 hex strings (M0, then nativeGiGrizzlySlots.ts), each followed by LF.
  implementationSha256: 'b407d383f2f12cc5fbed1e6780cc6e12c38c13d9dda97ee3379ee720b0f5ccf1',
  installationSha256: 'd7a11a9afcecedc673c977ad8035b9b18b9724d3218a9599a7ec5b593ecd3726',
  rules: Object.freeze({ kind: 'rules' as const, id: 'rules.ini', size: 541915, sha256: 'fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f' }),
  outputBytes: 204438, outputSha256: '9712d9797a749735869ce7c5c6c71c7aeedfc4b42805d0ebfdf768fa139ad5fe',
});
// Same 179-file installation as the Allied experiments, NOT the temporary 179+1 loose-map input.
export const NATIVE_SOVIET = Object.freeze({
  profile: 'experimental-soviet-isle-construction' as const, id: 'experimental-ra2-mp02t2-soviet-construction', version: '1',
  // Same source-composition convention as GI/Grizzly: M0 source hash, LF, Soviet step source hash, LF.
  implementationSha256: 'f4a8d104929293bb98a2625f6cfda9b71d9ef0accf7221c302f884b83704b223',
  battle: Object.freeze({ kind: 'rules' as const, id: 'battle.ini', size: 4054, sha256: 'a5752a8d49e1c3823fe01a55e0057f91f2996d8b4a78804f197251a79b552a1d' }),
  outputBytes: 204392, outputSha256: '1c80609c4c0cc57e58a69a03783fc817513db73f47f27db8686672cb272b20a8',
});
const mapSource = Object.freeze({ kind: 'map' as const, id: NATIVE_EXPERIMENT.map, size: NATIVE_EXPERIMENT.sourceBytes, sha256: NATIVE_EXPERIMENT.sourceSha256 });
// NativeModManifest canonicalizes references by id, NOT by kind. battle.ini sorts before mp02t2.map.
const m0 = Object.freeze({ ...NATIVE_EXPERIMENT, id: EXPERIMENTAL_SINGLE_HOUSE_RECIPE.id, version: String(EXPERIMENTAL_SINGLE_HOUSE_RECIPE.version),
  slot: 'all01t.map' as const, sources: Object.freeze([mapSource]), boundInstallation: false });
const gi = Object.freeze({ ...NATIVE_CONSTRUCTION, slot: 'all01t.map' as const, sources: Object.freeze([mapSource, NATIVE_CONSTRUCTION.rules]), boundInstallation: true });
const soviet = Object.freeze({ ...NATIVE_SOVIET, slot: 'sov01t.map' as const, sources: Object.freeze([NATIVE_SOVIET.battle, mapSource, NATIVE_CONSTRUCTION.rules]), boundInstallation: true });
const policies = Object.freeze([m0, gi, soviet]);
export interface PreparedNativeResources {
  readonly profile: NativeProfile;
  readonly files: readonly InstallationFile[];
  readonly modPlan?: NativeModPlan;
}
export function checkNativeIntent(signal?: AbortSignal): void {
  if (signal?.aborted) throw signal.reason ?? new DOMException('Native preparation cancelled', 'AbortError');
}
export function selectNativeInstallation(files: Iterable<File>): InstallationFile[] { return directoryInstallation(files); }
export function isNativeHomeProfile(profile: unknown): profile is Exclude<NativeProfile, 'original'> {
  return policies.some(p => p.profile === profile);
}
/** Approval is separate from checksum consistency: no imported recipe selects executable code. */
export function requireApprovedNativeManifest(manifest: NativeModManifest, installation?: NativeModPlan['installation'], selectedProfile?: NativeProfile): Exclude<NativeProfile, 'original'> {
  const recipe = manifest.recipe, options = recipe.options, expected = policies.find(p => p.id === recipe.id);
  if (!expected || recipe.version !== expected.version || recipe.implementationSha256 !== expected.implementationSha256
    || (selectedProfile !== undefined && selectedProfile !== expected.profile)
    || Object.keys(options).sort().join('|') !== 'digest|experimental|profile|variant'
    || options.profile !== expected.profile || options.variant !== 'mcv' || options.digest !== 'omit-authored' || options.experimental !== true
    || manifest.sourceDigests.length !== expected.sources.length || manifest.overlays.length !== 1) throw new Error('native-recipe-not-approved');
  if (expected.boundInstallation && (installation?.algorithm !== 'cg-native-installation-chunk-chain-v1' || installation.sha256 !== NATIVE_CONSTRUCTION.installationSha256)) throw new Error('native-recipe-not-approved');
  for (const [i, pin] of expected.sources.entries()) {
    const item = manifest.sourceDigests[i]!;
    if (item.kind !== pin.kind || item.id !== pin.id || item.size !== pin.size || item.sha256 !== pin.sha256) throw new Error('native-recipe-not-approved');
  }
  const overlay = manifest.overlays[0]!;
  if (overlay.path !== expected.slot || overlay.size !== expected.outputBytes || overlay.sha256 !== expected.outputSha256
    || manifest.version !== 'cg-native-map-manifest-v1' || manifest.overlayPolicy !== 'root-map-overlay-first-v1'
    || manifest.parserPolicy !== 'opaque-map-bytes-v1') throw new Error('native-recipe-not-approved');
  return expected.profile;
}
export function requireApprovedNativeConfiguration(candidate: NativeHomeConfigurationCandidate): Exclude<NativeProfile, 'original'> {
  return requireApprovedNativeManifest(candidate.manifest, candidate.installation);
}
/** Verify the actual archived source bytes, never a loose rules file or a caller-supplied digest. */
async function verifyRules(local: MixArchive, pin: NativeModSourceDigest, signal?: AbortSignal): Promise<void> {
  const reason = pin.id === 'battle.ini' ? 'native-soviet-campaign-mismatch' : 'native-construction-rules-mismatch';
  const bytes = await local.readEntry(mixFilenameId(pin.id)); checkNativeIntent(signal);
  if (bytes.length !== pin.size) throw new Error(reason);
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)); checkNativeIntent(signal);
  if (Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') !== pin.sha256) throw new Error(reason);
}
/** Local data preparation, before the trusted Run. No audio, VM, network or persistent writes. */
export async function prepareNativeResources(input: readonly InstallationFile[], profile: NativeProfile, signal?: AbortSignal): Promise<PreparedNativeResources> {
  checkNativeIntent(signal);
  const policy = policies.find(p => p.profile === profile);
  if (profile !== 'original' && !policy) throw new Error('native-profile-not-approved');
  new NativeFileProvider('Local input bounds', input); // Reject invalid entries before any Blob coercion.
  const files = input.map(entry => Object.freeze({ path: entry.path, file: new Blob([entry.file]) }));
  const provider = new NativeFileProvider('Local original installation', files);
  await prepareRa2Source(provider); checkNativeIntent(signal);
  if (!policy) return Object.freeze({ profile: 'original', files: Object.freeze(files) }); // unknown profiles were rejected above
  if (provider.hasKnownFile('all01t.map') || (policy === soviet && provider.hasKnownFile('sov01t.map'))) throw new Error('native-originals-contain-derived-map');
  if (policy === soviet && provider.hasKnownFile('battle.ini')) throw new Error('native-soviet-loose-campaign');
  if (policy.boundInstallation && provider.hasKnownFile('rules.ini')) throw new Error('native-construction-loose-rules');
  if (policy === soviet && files.length !== 179) throw new Error('native-soviet-installation-count');
  const archive = files.find(entry => entry.path.replace(/\\/g, '/').toLowerCase() === NATIVE_EXPERIMENT.archive);
  if (!archive) throw new Error('native-multi-mix-missing');
  const reader = new MixSession({ signal });
  try {
    const mix = await reader.open(mixBlobSource(archive.file)); checkNativeIntent(signal);
    const bytes = await mix.readEntry(mixFilenameId(NATIVE_EXPERIMENT.map)); checkNativeIntent(signal);
    const derived = await deriveExperimentalSingleHouseScenario(bytes, {
      expectedSource: { bytes: NATIVE_EXPERIMENT.sourceBytes, sha256: NATIVE_EXPERIMENT.sourceSha256 },
      variant: 'mcv', digestPolicy: 'omit-authored', signal,
    });
    checkNativeIntent(signal);
    if (derived.manifest.recipe.id !== m0.id || String(derived.manifest.recipe.version) !== m0.version
      || derived.manifest.source.bytes !== mapSource.size || derived.manifest.source.sha256 !== mapSource.sha256) throw new Error('native-derived-map-mismatch');
    if (derived.manifest.output.bytes !== NATIVE_EXPERIMENT.outputBytes || derived.manifest.output.sha256 !== NATIVE_EXPERIMENT.outputSha256) throw new Error('native-derived-map-mismatch');
    let overlay = derived.bytes;
    if (policy.boundInstallation) {
      const ra2 = files.find(entry => entry.path.toLowerCase() === 'ra2.mix');
      if (!ra2) throw new Error('native-ra2-mix-missing');
      const root = await reader.open(mixBlobSource(ra2.file));
      const local = await root.openNested(mixFilenameId('local.mix'));
      await verifyRules(local, NATIVE_CONSTRUCTION.rules, signal);
      if (policy === soviet) {
        // The original SOV1 entry in these pinned bytes selects CD=1, Scenario=SOV01t.MAP.
        // It is provenance only: never copy battle.ini into the overlay or change a disc check.
        await verifyRules(local, NATIVE_SOVIET.battle, signal);
        overlay = deriveSovietConstruction(derived.bytes);
      } else overlay = appendGiGrizzlySlots(derived.bytes);
    }
    const modPlan = await createNativeModPlan(files, {
      ...(policy.boundInstallation ? { expectedInstallationSha256: NATIVE_CONSTRUCTION.installationSha256 } : {}),
      recipe: { id: policy.id, version: policy.version, implementationSha256: policy.implementationSha256,
        options: { profile, variant: 'mcv', digest: 'omit-authored', experimental: true } },
      sourceDigests: policy.sources, overlays: [{ path: policy.slot, bytes: overlay }],
    }, { signal });
    checkNativeIntent(signal); requireApprovedNativeManifest(modPlan.manifest, modPlan.installation, profile);
    return Object.freeze({ profile, files: Object.freeze(files), modPlan });
  } finally { reader.dispose(); }
}
