// Synthetic metadata ONLY. Use the real codec and policy; no SAV or game bytes are bundled.
import { createHash } from 'node:crypto';
import { EXPERIMENTAL_SINGLE_HOUSE_RECIPE, NATIVE_MOD_BINDING_ID, type NativeModManifest } from '@carrick/ra2-native';
import { NATIVE_CONSTRUCTION as b, NATIVE_EXPERIMENT as a, NATIVE_SOVIET } from '../src/nativeResources.js';
import { NATIVE_HOME_CONFIGURATION_FORMAT } from '../src/nativeHomeConfiguration.js';
export const sha = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
export const installation = { algorithm: 'cg-native-installation-chunk-chain-v1' as const, sha256: b.installationSha256 };
export function manifest(composed = true): NativeModManifest {
  const profile = composed ? b : a;
  const source = { kind: 'map' as const, id: a.map, size: a.sourceBytes, sha256: a.sourceSha256 };
  return { version: 'cg-native-map-manifest-v1', overlayPolicy: 'root-map-overlay-first-v1', parserPolicy: 'opaque-map-bytes-v1',
    recipe: { id: composed ? b.id : EXPERIMENTAL_SINGLE_HOUSE_RECIPE.id, version: composed ? b.version : '1', implementationSha256: profile.implementationSha256,
      options: { digest: 'omit-authored', experimental: true, profile: profile.profile, variant: 'mcv' } },
    sourceDigests: composed ? [source, { ...b.rules }] : [source], overlays: [{ path: 'all01t.map', size: profile.outputBytes, sha256: profile.outputSha256 }] };
}
export function sovietManifest(): NativeModManifest {
  const old = manifest(), s = NATIVE_SOVIET;
  return { ...old, recipe: { id: s.id, version: s.version, implementationSha256: s.implementationSha256, options: { ...old.recipe.options, profile: s.profile } },
    sourceDigests: [s.battle, ...old.sourceDigests], overlays: [{ path: 'sov01t.map', size: s.outputBytes, sha256: s.outputSha256 }] };
}
export function config(m = manifest(), i = installation) {
  m = { ...m, recipe: { ...m.recipe, options: Object.fromEntries(Object.entries(m.recipe.options).sort(([k], [l]) => k < l ? -1 : k > l ? 1 : 0)) } };
  const manifestSha256 = sha(JSON.stringify(m));
  const mod = { id: NATIVE_MOD_BINDING_ID, sha256: sha(JSON.stringify([NATIVE_MOD_BINDING_ID, i.sha256, manifestSha256])) };
  return { format: NATIVE_HOME_CONFIGURATION_FORMAT, version: 1 as const, installation: i, manifest: m, manifestSha256,
    identity: { game: 'ra2' as const, executable: { name: 'game.exe', sha256: 'a'.repeat(64) },
      runtime: { id: 'synthetic-ui-fixture-only', version: '1', sha256: 'a'.repeat(64) }, mod } };
}
