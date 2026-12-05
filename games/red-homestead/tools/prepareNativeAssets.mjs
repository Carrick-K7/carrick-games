// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Game-owned, OFFLINE preparation tool. Default: dry-run. --check never repairs
 * pins; --write only creates a NEW external candidate directory. This phase has
 * NO public staging option, root build hook, downloads, builds or game execution.
 *
 * Usage (after actual owner adoption and a separately reviewed source inventory):
 *   node games/red-homestead/tools/prepareNativeAssets.mjs --plan /absolute/plan.json
 *   ... --plan /absolute/plan.json --check --out /absolute/prepared-directory
 *   ... --plan /absolute/plan.json --write --out /absolute/new-directory
 * Plan and output must be beneath EXTERNAL below. CLI cannot select a different
 * checkout, artifact pins, source cache or synthetic profile.
 *
 * Source plan v2 (strict, no auto-pin generation):
 * { schemaVersion:2, policy:POLICY, runtimeVersion:'prepared-1',
 *   sources:[{root:'workspace'|'v86'|'materials',path,bytes,sha256,mode:'0644'|'0755'}],
 *   omittedV86:[{path,reason:'non-runtime-upstream-binary'}] }
 * Every workspace source/build/notice file from the declared closure is required.
 * All preferred v86 Git source files are required except explicit non-runtime
 * binary omissions; generated Rust tables + Cargo.lock are also required. Native
 * boot.bin is NOT source; its separately verified artifact is never reclassified.
 * materials/ contains reviewed toolchain.json, REBUILD.md and NOTICE.txt. URLs
 * cannot replace preferred source. There is deliberately no 'GPL complete' flag.
 *
 * v2 semantic change (2026-11-08; no v1 production artifacts were published):
 * materials/toolchain.json requires {schemaVersion:2, producer:{node,typescript},
 * browserCompiler:{version,sha256,javaVersion}} (browserCompiler is real-only).
 * This entire reviewed material remains source-hash-bound. Generation/dry-run
 * requires exact producer Node+TS. --check uses the recorded producer, NEVER the
 * checker Node, in R; supported checker/producer Nodes are stable 22 >=22.18.0
 * or 24.x. Checker TS must exactly match producer AND the projected root TS lock
 * before AST analysis. No environment override exists in the production API/CLI.
 * Historical CPU/firmware build receipts are unchanged separate source inputs.
 * Cross-Node checking is not a claim of cross-Node compilation/rebuild evidence.
 * v1 plans/materials/output schemas are rejected, never silently migrated.
 *
 * R DAG: current source digests+declared closure+canonical npm-v3 lock projection
 * +reviewed producer toolchain+verification protocol+artifact pins -> R -> identity/source manifest
 * -> canonical USTAR -> prepared manifest with archive/output digests. No R file,
 * generated public tree, final bundle, archive or final Git SHA feeds back into R.
 * Full root lock is neither hashed into R nor archived. Instead the archive holds
 * a self-consistent narrowed package.json/package-lock.json install projection;
 * the original root manifest is retained separately as source. Unrelated game
 * workspace versions therefore change neither R nor archive bytes. Projection
 * round-trip is checked, NOT an npm-ci/build/reproducibility or legal claim.
 */
import ts from 'typescript';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  POLICY, LIMITS, budgets, canonical, checkOutput, equal, fail, guardedPath, hash,
  jsonBytes, pathName, projectLock, readBounded, sourcePath, tarArchive, textOnly, writeOutput,
} from './nativePreparedSupport.mjs';
import {
  OWNER, NATIVE, V86_REVISION, V86_TREE, GENERATED_V86, declaredClosure, jsonFile,
  literalExport, preferredV86Inventory, verifyGitBlob, verifyImports, verifyNativeEvidence, workspaceInventory,
} from './nativePreparedSources.mjs';

export const WORKSPACE = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const EXTERNAL = '/root/projects/red-homestead-native-reference/prepared-native-assets';
const SCHEMA = 2;
const VERIFICATION_PROTOCOL = Object.freeze({ schemaVersion: SCHEMA, algorithm: POLICY, node: 'stable-22-gte-22.18.0-or-24.x', typescript: 'exact-producer-and-projected-root-lock', check: 'reassemble-all-inputs-with-recorded-producer-no-writes' });
export const PINS = Object.freeze({
  cpu: Object.freeze({ path: 'native/cpu.wasm', bytes: 1887751, sha256: 'b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3' }),
  firmware: Object.freeze({ path: 'native/boot.bin', bytes: 65536, sha256: '03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3' }),
  worklet: Object.freeze({ path: 'native/pcmStreamWorklet.js', bytes: 6000, sha256: 'a23e189d97747efe1cb30f26df616c8363e108a2cc3455d4252b34d334ac3c99' }),
});
const MATERIALS = ['NOTICE.txt', 'REBUILD.md', 'toolchain.json'];
const PIN_FILES = [[`${NATIVE}/src/artifacts.ts`, 'NATIVE_ARTIFACTS'], [`${NATIVE}/browser-build/serve-original.mjs`, 'PINNED_ARTIFACTS']];
const descriptor = (path, bytes) => ({ path, bytes: bytes.length, sha256: hash(bytes) });
const keys = (object, expected, what) => {
  if (!object || typeof object !== 'object' || Array.isArray(object) || !equal(Object.keys(object).sort(), expected.sort())) fail(`Invalid ${what} fields`);
};
const contained = (path, root) => isAbsolute(path) && resolve(path) === path && path.startsWith(`${root}/`);
function validatePlan(plan, limits) {
  keys(plan, ['schemaVersion', 'policy', 'runtimeVersion', 'sources', 'omittedV86'], 'source plan');
  if (plan.schemaVersion !== SCHEMA || plan.policy !== POLICY || !/^prepared-[1-9]\d*$/.test(plan.runtimeVersion) || !Array.isArray(plan.sources) || !Array.isArray(plan.omittedV86)) fail('Unsupported source plan');
  if (!plan.sources.length || plan.sources.length > limits.files || plan.omittedV86.length > limits.files) fail('Source manifest count budget exceeded');
  const seen = new Set(); let total = 0;
  for (const source of plan.sources) {
    keys(source, ['root', 'path', 'bytes', 'sha256', 'mode'], 'source record');
    if (!['workspace', 'v86', 'materials'].includes(source.root)) fail(`Undeclared source root: ${source.root}`);
    sourcePath(source.path);
    if (!Number.isSafeInteger(source.bytes) || source.bytes < 0 || source.bytes > limits.fileBytes || !/^[a-f0-9]{64}$/.test(source.sha256) || !['0644', '0755'].includes(source.mode)) fail(`Invalid source pin: ${source.path}`);
    const name = `${source.root}/${source.path}`.toLowerCase();
    if (seen.has(name)) fail(`Source collision: ${name}`); seen.add(name);
    total += source.bytes; if (total > limits.totalBytes) fail('Source total-byte budget exceeded');
  }
}
function validatePins(pins) {
  keys(pins, ['cpu', 'firmware', 'worklet'], 'artifact pins');
  for (const [key, value] of Object.entries(pins)) {
    keys(value, ['path', 'bytes', 'sha256'], 'artifact pin');
    if (value.path !== PINS[key].path || !Number.isSafeInteger(value.bytes) || value.bytes < 1 || value.bytes > LIMITS.fileBytes || !/^[a-f0-9]{64}$/.test(value.sha256)) fail(`Invalid artifact pin: ${key}`);
  }
}
function supportedNode(version) {
  const match = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(version ?? '');
  return !!match && ((Number(match[1]) === 22 && Number(match[2]) >= 18) || Number(match[1]) === 24);
}
function producerToolchain(material, projection, mode, checkerNode, synthetic) {
  if (material?.schemaVersion !== SCHEMA) fail('Unsupported producer toolchain material schema');
  keys(material, ['schemaVersion', 'producer', ...(Object.hasOwn(material, 'browserCompiler') ? ['browserCompiler'] : [])], 'producer toolchain material');
  keys(material.producer, ['node', 'typescript'], 'producer toolchain material');
  const producer = material.producer;
  if (!supportedNode(producer.node) || !/^\d+\.\d+\.\d+$/.test(producer.typescript ?? '')) fail('Invalid reviewed producer toolchain material');
  if (!supportedNode(checkerNode)) fail('Unsupported checker Node; require stable 22 >=22.18.0 or 24.x');
  if (mode !== 'check' && producer.node !== process.version) fail('Generation Node does not match reviewed producer toolchain material');
  const lockedTypescript = projection.lock.packages['node_modules/typescript'];
  if (!projection.root.devDependencies?.typescript || lockedTypescript?.link || lockedTypescript?.version !== producer.typescript || ts.version !== producer.typescript) fail('TypeScript must match producer and relevant root lock exactly');
  if (!synthetic || material.browserCompiler !== undefined) {
    keys(material.browserCompiler, ['version', 'sha256', 'javaVersion'], 'browser compiler toolchain material');
    if (material.browserCompiler.version !== 'v20210601' || !/^[a-f0-9]{64}$/.test(material.browserCompiler.sha256 ?? '') || typeof material.browserCompiler.javaVersion !== 'string' || !material.browserCompiler.javaVersion.trim()) fail('Missing pinned browser-binding Closure compiler checksum/Java toolchain material');
  }
  return { ...producer }; // Hash only the validated recorded producer, not checker observations.
}
async function productionInputs() {
  const evidence = await jsonFile(WORKSPACE, `${NATIVE}/third-party/v86/build-evidence.json`, LIMITS.fileBytes);
  const cpu = evidence.output?.artifact, source = evidence.output?.correspondingSourceCheckout;
  const base = '/root/projects/red-homestead-native-reference/v86-build/';
  if (typeof cpu !== 'string' || typeof source !== 'string' || !cpu.startsWith(base) || source !== join(dirname(cpu), 'source') || !cpu.endsWith('/cpu.wasm')) fail('CPU provenance does not identify a bounded external source cache');
  if (evidence.source?.revision !== V86_REVISION || evidence.source?.tree !== V86_TREE || evidence.output.sha256 !== PINS.cpu.sha256 || evidence.output.bytes !== PINS.cpu.bytes) fail('CPU source/build evidence disagrees with fixed pins');
  return { roots: { workspace: WORKSPACE, v86: source, materials: join(EXTERNAL, 'materials') }, artifacts: { cpu, firmware: join(WORKSPACE, NATIVE, 'src/upstream/vm86/boot.bin'), worklet: join(WORKSPACE, NATIVE, 'src/upstream/adapter/pcmStreamWorklet.js') }, patchedFiles: evidence.source.patchedFiles };
}

async function assemble({ root, plan, limits, roots, artifacts, pins, synthetic, closure, mode, checkerNode = process.version }) {
  if (!['dry-run', 'check', 'write'].includes(mode)) fail('Unknown preparation mode');
  validatePlan(plan, limits); validatePins(pins);
  const projection = projectLock(closure.rootPackage, closure.lock, closure.workspaces);
  if (!equal(projection, projectLock(projection.root, projection.lock, closure.workspaces))) fail('Lock projection is not round-trip reconstructable');
  const required = new Set((await workspaceInventory(root, closure.workspaces, limits)).map(path => `workspace/${path}`));
  for (const path of MATERIALS) required.add(`materials/${path}`);
  let gitRecords = [], patchedFiles = {};
  if (synthetic) {
    // Test-only preferred-source fixture has a separate identity domain and can
    // never be selected by the CLI. The manifest must match its entire tree.
    const { treeFiles } = await import('./nativePreparedSupport.mjs');
    for (const path of await treeFiles(roots.v86, '', limits)) required.add(`v86/${path}`);
    if (plan.omittedV86.length) fail('Synthetic source omissions are forbidden');
  } else {
    gitRecords = await preferredV86Inventory(roots.v86, plan.omittedV86, limits);
    for (const record of gitRecords) required.add(`v86/${record.path}`);
    for (const path of GENERATED_V86) required.add(`v86/${path}`);
  }
  const actual = plan.sources.map(source => `${source.root}/${source.path}`).sort();
  const missing = [...required].filter(path => !actual.includes(path));
  const unexpected = actual.filter(path => !required.has(path));
  if (missing.length || unexpected.length) fail(`Source manifest missing/unexpected: ${canonical({ missing, unexpected })}`);
  const sourceFiles = [], workspaceBytes = new Map(), loaded = new Map();
  for (const source of [...plan.sources].sort((a, b) => `${a.root}/${a.path}` < `${b.root}/${b.path}` ? -1 : 1)) {
    const bytes = await readBounded(roots[source.root], source.path, limits.fileBytes);
    if (bytes.length !== source.bytes || hash(bytes) !== source.sha256) fail(`Source pin stale/corrupt: ${source.root}/${source.path}`);
    textOnly(bytes, source.path);
    loaded.set(`${source.root}/${source.path}`, bytes);
    if (source.root === 'workspace') workspaceBytes.set(source.path, bytes);
    sourceFiles.push({ path: `${source.root}/${source.path}`, bytes, mode: source.mode });
  }
  for (const workspace of closure.workspaces) if (!equal(JSON.parse(workspaceBytes.get(`${workspace.dir}/package.json`).toString('utf8')), workspace.pkg)) fail(`Workspace manifest changed during preparation: ${workspace.dir}`);
  if (!equal(JSON.parse(workspaceBytes.get('package.json').toString('utf8')), closure.rootPackage)) fail('Root manifest changed during preparation');
  if (!synthetic) {
    verifyNativeEvidence(workspaceBytes, pins);
    const cpuEvidence = JSON.parse(workspaceBytes.get(`${NATIVE}/third-party/v86/build-evidence.json`).toString('utf8'));
    if (cpuEvidence.output.correspondingSourceCheckout !== roots.v86 || cpuEvidence.output.artifact !== artifacts.cpu) fail('External source location changed during preparation');
    patchedFiles = cpuEvidence.source.patchedFiles;
  }
  for (const record of gitRecords) {
    const source = plan.sources.find(source => source.root === 'v86' && source.path === record.path);
    if (source.mode !== record.mode) fail(`Preferred source executable mode mismatch: ${record.path}`);
    verifyGitBlob(loaded.get(`v86/${record.path}`), record, patchedFiles);
  }
  const materialToolchain = JSON.parse(loaded.get('materials/toolchain.json').toString('utf8'));
  const producer = producerToolchain(materialToolchain, projection, mode, checkerNode, synthetic);
  verifyImports(closure.workspaces, workspaceBytes);
  for (const [path, name] of PIN_FILES) if (!equal(literalExport(workspaceBytes.get(path).toString('utf8'), name, path), pins)) fail(`Artifact pin disagreement: ${path}`);
  const artifactFiles = new Map();
  for (const [key, pin] of Object.entries(pins)) {
    const path = artifacts[key];
    await guardedPath(path);
    const bytes = await readBounded(dirname(path), path.split('/').at(-1), pin.bytes);
    if (bytes.length !== pin.bytes || hash(bytes) !== pin.sha256) fail(`Artifact stale/corrupt: ${key}`);
    artifactFiles.set(pin.path.slice('native/'.length), bytes);
  }
  const sources = plan.sources.map(source => ({ ...source })).sort((a, b) => `${a.root}/${a.path}` < `${b.root}/${b.path}` ? -1 : 1);
  const inputs = {
    schemaVersion: SCHEMA, algorithm: POLICY, purpose: synthetic ? 'synthetic-fixture-only' : 'source-preparation-candidate',
    owner: OWNER, runtimeVersion: plan.runtimeVersion,
    workspaces: closure.workspaces.map(w => ({ path: w.dir, name: w.pkg.name, version: w.pkg.version, dependencies: w.pkg.dependencies ?? {} })),
    sources, omittedV86: [...plan.omittedV86].sort((a, b) => a.path < b.path ? -1 : 1),
    preferredSource: synthetic ? 'synthetic-not-v86' : { revision: V86_REVISION, tree: V86_TREE },
    lockProjection: projection, producerToolchain: producer, verificationProtocol: VERIFICATION_PROTOCOL, artifacts: pins,
  };
  const R = hash(jsonBytes(inputs));
  const identity = { schemaVersion: SCHEMA, runtime: { id: synthetic ? 'red-homestead-native-synthetic' : 'red-homestead-native', version: plan.runtimeVersion, sha256: R }, inputs };
  sourceFiles.push({ path: 'lock-projection/package.json', bytes: jsonBytes(projection.root) }, { path: 'lock-projection/package-lock.json', bytes: jsonBytes(projection.lock) }, { path: 'source-manifest.json', bytes: jsonBytes(identity) });
  const archive = tarArchive(sourceFiles, limits.archiveBytes), archiveName = `corresponding-source-${R}.tar`;
  const files = new Map(artifactFiles);
  files.set('identity.json', jsonBytes(identity)); files.set('artifact-manifest.json', jsonBytes({ schemaVersion: SCHEMA, policy: POLICY, runtimeSha256: R, artifacts: pins }));
  files.set('licenses/NOTICE.txt', loaded.get('materials/NOTICE.txt'));
  for (const [path, bytes] of workspaceBytes) if (path.startsWith(`${NATIVE}/third-party/`) && /(?:^|\/)(?:LICENSE[^/]*|COPYING|NOTICE\.md|CONTRIBUTORS\.md|.*\.LICENSE\.txt|GPL-3\.0\.txt|NASM-COPYRIGHT\.txt|relay-LICENSE)$/.test(path)) files.set(`licenses/${path.slice(`${NATIVE}/third-party/`.length)}`, bytes);
  files.set(archiveName, archive);
  const manifest = {
    schemaVersion: SCHEMA, policy: POLICY, status: synthetic ? 'synthetic-only' : 'candidate-not-release-verified', runtime: identity.runtime, verificationProtocol: VERIFICATION_PROTOCOL,
    sourceArchive: descriptor(archiveName, archive), artifacts: pins,
    files: [...files].map(([path, bytes]) => descriptor(path, bytes)).sort((a, b) => a.path < b.path ? -1 : 1),
    limits: ['No claim of GPL-complete, byte-exact source rebuild, game adoption or release acceptance', 'No proprietary game resources or user data permitted', 'Full root lock omitted; only self-consistent declared-closure lock projection is included'],
  };
  files.set('prepared-manifest.json', jsonBytes(manifest));
  return { R, manifest, files };
}

export async function prepareNativeAssets({ plan, mode = 'dry-run', out, limitOverrides = {}, ...unknown } = {}) {
  if (Object.keys(unknown).length) fail('Unsupported production option; no checker/producer version overrides');
  const limits = budgets(limitOverrides), closure = await declaredClosure(WORKSPACE, limits);
  if (!plan) fail('Missing reviewed source manifest and materials; no implicit inventory/pin repair');
  const input = await productionInputs();
  const result = await assemble({ root: WORKSPACE, plan, limits, ...input, pins: PINS, synthetic: false, closure, mode });
  return finish(result, mode, out, limits, EXTERNAL);
}
/** Test seam, NOT a CLI mode or production override. All paths must be in a
 * marked synthetic directory under the task-owned external preparation root.
 * checkerNodeVersion is a check-only observation simulation, not another Node
 * executable or a producer override; no cross-Node build evidence is implied.
 */
export async function prepareSynthetic({ fixture, plan, pins, mode = 'dry-run', out, limitOverrides = {}, checkerNodeVersion }) {
  if (checkerNodeVersion !== undefined && mode !== 'check') fail('Synthetic checker Node override is check-only; cannot impersonate a producer');
  if (!contained(fixture, EXTERNAL) || !/^synthetic-[a-zA-Z0-9-]+$/.test(fixture.slice(EXTERNAL.length + 1))) fail('Synthetic fixtures require the dedicated external root');
  const marker = await jsonFile(fixture, 'synthetic-fixture.json', 1024);
  if (!equal(marker, { schemaVersion: 1, purpose: 'synthetic-fixture-only' })) fail('Missing synthetic fixture marker');
  const limits = budgets(limitOverrides), root = join(fixture, 'workspace');
  const closure = await declaredClosure(root, limits);
  const result = await assemble({ root, plan, limits, roots: { workspace: root, v86: join(fixture, 'v86'), materials: join(fixture, 'materials') }, artifacts: { cpu: join(fixture, 'inputs/cpu.wasm'), firmware: join(root, NATIVE, 'src/upstream/vm86/boot.bin'), worklet: join(root, NATIVE, 'src/upstream/adapter/pcmStreamWorklet.js') }, pins, synthetic: true, closure, mode, checkerNode: checkerNodeVersion ?? process.version });
  return finish(result, mode, out, limits, fixture);
}
async function finish(result, mode, out, limits, base) {
  if (!['dry-run', 'check', 'write'].includes(mode)) fail('Unknown preparation mode');
  if (out !== undefined && (!contained(out, base) || dirname(out) !== base)) fail('Output must be a direct child of the owned external directory; public staging is not enabled');
  if (mode !== 'dry-run' && !out) fail('Explicit output directory required');
  if (mode === 'check') await checkOutput(out, result.files, limits);
  if (mode === 'write') { await writeOutput(out, result.files); await checkOutput(out, result.files, limits); }
  return result;
}
async function main() {
  const args = process.argv.slice(2); let planPath, out, mode = 'dry-run';
  const seen = new Set();
  while (args.length) {
    const flag = args.shift(); if (seen.has(flag)) fail(`Duplicate option: ${flag}`); seen.add(flag);
    if (flag === '--plan' || flag === '--out') {
      const value = args.shift(); if (!value || value.startsWith('--')) fail(`Missing value: ${flag}`);
      if (flag === '--plan') planPath = value; else out = value;
    } else if (['--check', '--write', '--dry-run'].includes(flag)) { if (mode !== 'dry-run' || seen.size > 1 && [...seen].some(other => other !== flag && ['--check', '--write', '--dry-run'].includes(other))) fail('Conflicting preparation modes'); mode = flag.slice(2); }
    else fail(`Unknown option: ${flag}`);
  }
  // Consumer refusal must be observable even without any source-plan/cache IO.
  await declaredClosure(WORKSPACE, LIMITS);
  if (!planPath || !contained(planPath, EXTERNAL)) fail('Provide an explicitly reviewed --plan beneath the external preparation directory');
  pathName(planPath.slice(EXTERNAL.length + 1));
  const plan = await jsonFile(EXTERNAL, planPath.slice(EXTERNAL.length + 1), LIMITS.fileBytes);
  const result = await prepareNativeAssets({ plan, out, mode });
  console.log(canonical({ mode, runtime: result.manifest.runtime, sourceArchive: result.manifest.sourceArchive, status: result.manifest.status, files: result.files.size }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(error => { console.error(error.message); process.exitCode = 1; });
