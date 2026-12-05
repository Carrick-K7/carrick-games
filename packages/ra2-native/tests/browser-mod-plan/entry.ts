// SPDX-License-Identifier: GPL-3.0-or-later
// Invented data only. No VM, EXE execution, original installation or network data.
import { createNativeModPlan, validateNativeModPlan, NATIVE_MOD_BINDING_ID } from '../../src/modPlan.js';
import { NativeModFileProvider } from '../../src/modFiles.js';
import { NativeFileProvider } from '../../src/files.js';
import { fingerprintInstallation } from '../../src/installation.js';
import { sha256 } from '../../src/artifacts.js';
import { openNativeSaveDatabase } from '../../src/saves.js';
import { decodeNativeSaveBackup } from '../../src/saveBackup.js';
import { deriveExperimentalSingleHouseScenario, EXPERIMENTAL_SINGLE_HOUSE_RECIPE } from '../../src/scenario/index.js';
function check(value: unknown, reason: string): asserts value { if (!value) throw new Error(reason); }
async function rejects(operation: Promise<unknown>, reason: string): Promise<void> {
  try { await operation; } catch (error) { check(String(error).includes(reason), `Wrong rejection: ${error}`); return; }
  throw new Error(`Missing rejection: ${reason}`);
}
const encode = (text: string) => new TextEncoder().encode(text);
export async function verify() {
  const results: string[] = [];
  const sections = { Basic: 'MultiplayerOnly=1\nIgnoreGlobalAITriggers=no', Map: 'Theater=SYNTHETIC\nSize=0,0,100,100', Waypoints: '0=80135',
    IsoMapPack5: '1=INVENTED', Preview: 'Size=0,0,1,1', PreviewPack: '1=INVENTED', Lighting: 'Ambient=1', Terrain: '',
    OverlayPack: '1=INVENTED', OverlayDataPack: '1=INVENTED', Smudge: '', Units: '', Structures: '', AITriggerTypesEnable: 'SYNTHETIC=yes' };
  const map = encode(Object.entries(sections).map(([name, value]) => `[${name}]\n${value}\n\n`).join(''));
  const mapDigest = await sha256(map);
  const derived = await deriveExperimentalSingleHouseScenario(map, { expectedSource: { bytes: map.length, sha256: mapDigest }, digestPolicy: 'omit-authored', variant: 'zero-player-objects' });
  check(await sha256(map) === mapDigest, 'Scenario changed original bytes');
  const files = [{ path: 'game.exe', file: new Blob([encode('synthetic-not-a-PE')]) }, { path: 'all01t.map', file: new Blob([map]) }, { path: 'unit.sav', file: new Blob([encode('old source save')]) }];
  const spec = { recipe: { id: EXPERIMENTAL_SINGLE_HOUSE_RECIPE.id, version: String(EXPERIMENTAL_SINGLE_HOUSE_RECIPE.version),
    implementationSha256: await sha256(encode('synthetic implementation provenance reference, not a signed code identity')),
    options: { digestpolicy: 'omit-authored', variant: 'zero-player-objects' } },
    sourceDigests: [{ kind: 'map' as const, id: 'synthetic.map', size: map.length, sha256: mapDigest }],
    overlays: [{ path: 'all01t.map' as const, bytes: derived.bytes }, { path: 'sov01t.map' as const, bytes: derived.bytes.slice() }] };
  const plan = await createNativeModPlan(files, spec);
  check(plan.installation.sha256 === await fingerprintInstallation(files), 'I includes overlays');
  check(plan.binding.id === NATIVE_MOD_BINDING_ID && plan.binding.sha256 !== plan.manifestSha256, 'Composite domain');
  const reordered = await createNativeModPlan([...files].reverse(), { ...spec, overlays: [...spec.overlays].reverse(), recipe: { ...spec.recipe, options: { variant: 'zero-player-objects', digestpolicy: 'omit-authored' } } });
  check(reordered.binding.sha256 === plan.binding.sha256, 'Canonical ordering');
  check((await validateNativeModPlan(files, plan)).binding.sha256 === plan.binding.sha256, 'Validation');
  results.push('experimentalM0 synthetic composition; independent original I; canonical deterministic I/M/final');
  const mutable = structuredClone(spec), pending = createNativeModPlan(files, mutable);
  mutable.overlays[0]!.bytes.fill(0); mutable.recipe.options.variant = 'mutated';
  check((await pending).binding.sha256 === plan.binding.sha256, 'Snapshot across hash await');
  const corrupted = structuredClone(plan); corrupted.overlays[0]!.bytes.fill(0);
  await rejects(validateNativeModPlan(files, corrupted), 'binding-mismatch');
  await rejects(validateNativeModPlan([{ ...files[0]!, file: new Blob(['changed original exe']) }, ...files.slice(1)], plan), 'installation-mismatch');
  const cancel = new AbortController(), canceled = validateNativeModPlan(files, plan, { signal: cancel.signal }); cancel.abort();
  await rejects(canceled, 'AbortError');
  await rejects(createNativeModPlan(files, spec, { budget: { overlayBytes: Infinity } }), 'budget');
  await rejects(createNativeModPlan(files, { ...spec, overlays: [{ path: 'ra2.ini' as 'all01t.map', bytes: encode('forbidden') }] }), 'overlay-path');
  results.push('snapshot, abort, forged hash, original mismatch, budget, root protections');
  const db = await openNativeSaveDatabase();
  try {
    const identity = { game: 'ra2' as const, executable: { name: 'game.exe', sha256: await sha256(encode('synthetic-not-a-PE')) },
      runtime: { id: 'synthetic-data-only', version: '1', sha256: 'a'.repeat(64) }, mod: plan.binding };
    const created = await db.createSession(identity, 'Synthetic mod plan browser data test');
    const writer = await db.adoptWriter(created.metadata.sessionId, 0);
    await writer.commit('unit.sav', encode('IDB committed synthetic save')); await writer.flush();
    const restored = await db.readSnapshot(created.metadata.sessionId); check(restored, 'Missing committed save');
    const originalProvider = new NativeFileProvider('Synthetic original', files, writer, restored.files, true);
    const layered = new NativeModFileProvider(originalProvider, plan.overlays);
    check(await sha256((await originalProvider.read('all01t.map'))!) === mapDigest, 'Original source changed');
    check(await sha256((await layered.read('ALL01T.MAP'))!) === derived.manifest.output.sha256, 'Read-only MAP overlay absent');
    check(new TextDecoder().decode((await layered.read('unit.sav'))!) === 'IDB committed synthetic save', 'Committed SAV precedence');
    check(layered.isSessionImmutable('all01t.map') && !layered.isSessionImmutable('unit.sav'), 'Immutability policy');
    const disposable = (await layered.read('all01t.map'))!; disposable.fill(0);
    check(await sha256((await layered.read('all01t.map'))!) === derived.manifest.output.sha256, 'Returned-byte alias');
    const backup = await decodeNativeSaveBackup(await db.exportBackup(created.metadata.sessionId));
    check(backup.metadata.format === 'opaque-native-v1' && backup.metadata.identity.mod.sha256 === plan.binding.sha256, 'v1 binding');
    check(Object.keys(backup.metadata.identity).length === 4 && backup.files.length === 1 && backup.files[0]!.path === 'unit.sav', 'Plan leaked into backup');
    await rejects(layered.write('all01t.map', encode('forbidden')), 'read-only'); await rejects(layered.flush(), 'read-only');
    results.push('real browser IDB commit; restored SAV precedence; original/derived separation; readonly writes; opaque-v1 only composite');
  } finally { db.close(); }
  return { scope: 'Synthetic browser data only; no original game/peaceful gameplay/runtime compatibility evidence', results,
    binding: plan.binding, installation: plan.installation, manifestSha256: plan.manifestSha256 };
}
