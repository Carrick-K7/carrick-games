import { appendFile, cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, DIST, fileDigests, filesUnder, gameIds, gameWorkspace, json, posix, shellWorkspace } from './workspaces.mjs';
import { classifyLockChanges, classifyManifestChanges, classifyProfileDiff, compareSemver, dataChecks, declaredClosure, impactOfPaths, installerOnly, selectAffected } from './affected.mjs';
import { browserCases, browserFiles, browserSchedule, exactTestPath, fingerprint, verifyParts } from './ci-browser.mjs';
export { exactTestPath } from './ci-browser.mjs';
import { canonical, fetchProductionSnapshot, installPublishedArtifact, isIntentionalDelist } from './release-store.mjs';

const SHA = /^[0-9a-f]{40}$/;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CI_DIR = join(ROOT, '.ci');
const PLAN = join(CI_DIR, 'plan.json');
const FULL_STAMP = join(CI_DIR, 'full-verified.json');
const PROFILE_PATH = 'tests/support/profiles.ts';
const goodInteger = value => Number.isSafeInteger(value) && value >= 0;
function assert(value, message) { if (!value) throw new Error(message); }
function git(args) { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
export function ciSequence(environment = process.env) {
  const run = Number(environment.GITHUB_RUN_NUMBER);
  const attempt = Number(environment.GITHUB_RUN_ATTEMPT);
  assert(goodInteger(run) && run > 0 && goodInteger(attempt) && attempt > 0 && attempt < 1000, 'CI requires a valid workflow run number/attempt');
  const sequence = run * 1000 + attempt;
  assert(Number.isSafeInteger(sequence), 'CI sequence exhausted');
  return sequence;
}
export function componentState(snapshot, id) {
  const empty = { generation: 0, sequence: 0, handledRevision: null };
  if (id === 'shell') return snapshot.catalog.shell ?? empty;
  const tombstones = snapshot.catalog.tombstones ?? {};
  return snapshot.catalog.games.find(game => game.id === id) ?? (Object.hasOwn(tombstones, id) ? tombstones[id] : empty);
}
export function isHiddenTarget(snapshot, id) {
  if (id === 'shell') return false;
  const tombstones = snapshot.catalog.tombstones ?? {};
  return Object.hasOwn(tombstones, id) && isIntentionalDelist(tombstones[id]);
}
export function isInitialTarget(snapshot, id) {
  if (id === 'shell') return !snapshot.catalog.shell || snapshot.catalog.shell.legacy === true;
  return !isHiddenTarget(snapshot, id) && !snapshot.catalog.games.some(game => game.id === id)
    && componentState(snapshot, id).handledRevision === null;
}
/** Hidden history cannot select automatic publication, but current edits still select tests. */
export function selectReleaseTargets({ snapshot, ...inputs }) {
  const hidden = new Set(Object.entries(snapshot.catalog.tombstones ?? {}).filter(([, state]) => isIntentionalDelist(state)).map(([id]) => id));
  assert(!(inputs.bootstrap && (inputs.mode ?? 'main') === 'main' && hidden.size),
    'Main bootstrap with intentional delists requires explicit recovery before builds; automatic relisting is forbidden');
  const selection = selectAffected({ ...inputs,
    pendingPathsById: Object.fromEntries(Object.entries(inputs.pendingPathsById ?? {}).filter(([id]) => !hidden.has(id))),
    unknownBaseIds: (inputs.unknownBaseIds ?? []).filter(id => !hidden.has(id)) });
  const trigger = impactOfPaths(inputs.triggerPaths ?? [], { ...inputs, lockChanges: inputs.triggerLockChanges, manifestChanges: inputs.triggerManifestChanges });
  // A shared input can require both sides to ship. Publishing either side
  // invalidates the other's tested counterpart. Keep every check (including
  // SemVer) and let the next push replan the games from their unchanged bases.
  const shellFirst = !inputs.bootstrap && selection.targets.some(t => t.id === 'shell' && t.publish);
  const targets = selection.targets.map(target => {
    if (hidden.has(target.id)) {
      return { ...target, hidden: true, publish: false, runtime: target.runtime || !!trigger.targets[target.id]?.runtime };
    }
    if (shellFirst && target.id !== 'shell' && target.publish) {
      return { ...target, publish: false, deferredUntil: 'shell' };
    }
    return target;
  });
  return { ...selection, targets };
}
const needsLivePairing = target => target.publish || target.deferredUntil === 'shell';
export function assertPublicationVisible(plan, id, snapshot) {
  const target = targetPlan(plan, id);
  const hidden = isHiddenTarget(snapshot, id);
  assert(!needsLivePairing(target) || !hidden, `${id}: intentional delist forbids automatic publication`);
  return hidden;
}
function hasCommit(revision) {
  if (!SHA.test(revision ?? '')) return false;
  try { git(['cat-file', '-e', `${revision}^{commit}`]); return true; } catch { return false; }
}
function ancestor(base, head) {
  if (!SHA.test(base) || !SHA.test(head)) return false;
  try { git(['merge-base', '--is-ancestor', base, head]); return true; } catch { return false; }
}
export function sourceBaseStatus(base, candidate, { initial = false, hasSource = hasCommit, isAncestor = ancestor } = {}) {
  if (!base) return initial ? 'initial' : 'unknown';
  if (!hasSource(base)) return 'unknown';
  if (isAncestor(base, candidate)) return 'handled';
  return isAncestor(candidate, base) ? 'ahead' : 'unknown';
}
function changedPaths(base, head) {
  assert(SHA.test(base) && SHA.test(head), 'Git diff requires full commit revisions');
  return execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', base, head, '--'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
}
function jsonAt(revision, path) {
  assert(SHA.test(revision), 'Git object requires full revision');
  try { return JSON.parse(git(['show', `${revision}:${path}`])); } catch { return null; }
}
async function rawWorkspace(dir, id, expectedName) {
  try {
    const pkg = await json(join(ROOT, dir, 'package.json'));
    if (pkg.name !== expectedName) throw new Error(`Expected package name ${expectedName}`);
    return { id, dir, pkg };
  } catch (error) {
    // An unrelated malformed game's metadata/package cannot break discovery for
    // a valid target. The selected cell fails its own validation instead.
    return { id, dir, pkg: { name: expectedName, dependencies: {} }, discoveryError: error.message };
  }
}
export async function discoverComponents() {
  const components = [await rawWorkspace('apps/shell', 'shell', '@carrick/shell')];
  for (const id of await gameIds()) components.push(await rawWorkspace(`games/${id}`, id, `@carrick/game-${id}`));
  const libraries = [];
  for (const entry of await readdir(join(ROOT, 'packages'), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = `packages/${entry.name}`;
    const pkg = await json(join(ROOT, dir, 'package.json'));
    assert(pkg.name && typeof pkg.name === 'string', `Invalid shared package ${dir}`);
    libraries.push({ id: entry.name, dir, pkg });
  }
  return { components, libraries };
}
// Only share reads inside this plan. Two targets can use the same source diff
// while still having independent publication histories and generation fences.
function sourceDiffs(head, records) {
  const byBase = new Map();
  const current = new Map();
  function readHead(path) {
    if (!current.has(path)) current.set(path, jsonAt(head, path));
    return current.get(path);
  }
  return base => {
    if (!byBase.has(base)) {
      const paths = changedPaths(base, head);
      const lock = paths.includes('package-lock.json')
        ? classifyLockChanges(jsonAt(base, 'package-lock.json'), readHead('package-lock.json'), records) : null;
      const manifest = paths.includes('package.json')
        ? classifyManifestChanges(jsonAt(base, 'package.json'), readHead('package.json')) : null;
      byBase.set(base, { paths, lock, manifest });
    }
    return byBase.get(base);
  };
}
export function requireVersionBump(target, component, previousPackage) {
  if (component.discoveryError) return `${component.id}: ${component.discoveryError}`;
  try {
    compareSemver(component.pkg.version, component.pkg.version);
    if (target.runtime && !target.hidden && previousPackage?.version && compareSemver(component.pkg.version, previousPackage.version) <= 0) {
      // Name the shared inputs that widened this target. A root manifest or
      // toolchain change otherwise looks like a demand that the component's own
      // unchanged source take a version it does not need.
      const reasons = target.reasons ?? [];
      const shared = reasons.filter(reason => reason.includes('shared-'));
      const causes = (shared.length ? shared : reasons).slice(0, 3);
      return `${component.id}: runtime publication requires version > ${previousPackage.version}; found ${component.pkg.version}`
        + (causes.length ? ` [affected by ${causes.join('; ')}]` : '');
    }
  } catch (error) { return `${component.id}: ${error.message}`; }
  return null;
}
async function saveJSON(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}
export async function createPlan({ environment = process.env, snapshot = null } = {}) {
  const mode = environment.GITHUB_EVENT_NAME === 'pull_request' ? 'pr' : 'main';
  const revision = git(['rev-parse', 'HEAD']);
  assert(SHA.test(revision) && (!environment.GITHUB_SHA || revision === environment.GITHUB_SHA), 'Checkout must match the workflow commit');
  const event = environment.GITHUB_EVENT_PATH ? await json(environment.GITHUB_EVENT_PATH) : {};
  const records = await discoverComponents();
  snapshot ??= await fetchProductionSnapshot();
  let triggerBase;
  if (mode === 'pr') {
    const base = event.pull_request?.base?.sha;
    assert(hasCommit(base), 'PR base commit is unavailable; checkout full history');
    triggerBase = git(['merge-base', base, revision]);
  } else {
    triggerBase = event.before;
    if (!ancestor(triggerBase, revision)) {
      // Push event history may be missing after a force push: perform full source
      // verification. Per-component handled baselines still fence publication.
      triggerBase = null;
    }
  }
  const diff = sourceDiffs(revision, records);
  const { paths: triggerPaths, lock: triggerLockChanges, manifest: triggerManifestChanges } =
    triggerBase ? diff(triggerBase) : { paths: ['tsconfig.json'] };
  const triggerProfileIds = mode === 'pr' && triggerBase && triggerPaths.includes(PROFILE_PATH)
    ? classifyProfileDiff(git(['diff', '--unified=0', triggerBase, revision, '--', PROFILE_PATH]))
    : null;
  const pendingPathsById = {};
  const lockChangesById = {};
  const manifestChangesById = {};
  const unknownBaseIds = [];
  const aheadIds = new Set();
  const bases = {};
  for (const component of records.components) {
    const state = componentState(snapshot, component.id);
    const base = mode === 'pr' ? triggerBase : state.handledRevision;
    bases[component.id] = base;
    if (mode === 'pr' || isHiddenTarget(snapshot, component.id)) continue;
    const status = sourceBaseStatus(base, revision, { initial: isInitialTarget(snapshot, component.id) });
    if (status === 'initial') {
      pendingPathsById[component.id] = [`${component.dir}/package.json`];
    } else if (status === 'ahead') {
      aheadIds.add(component.id);
      if (snapshot.bootstrap) unknownBaseIds.push(component.id);
      else pendingPathsById[component.id] = [];
    } else if (status === 'unknown') {
      unknownBaseIds.push(component.id);
    } else {
      const { paths, lock, manifest } = diff(base);
      pendingPathsById[component.id] = paths;
      lockChangesById[component.id] = lock;
      manifestChangesById[component.id] = manifest;
    }
  }
  const installer = !!triggerBase && triggerPaths.some(p => p.startsWith('.github/actions/')) &&
    installerOnly(triggerPaths, git(['diff', '--no-renames', '--name-status', triggerBase, revision, '--', '.github/actions']).split('\n'));
  const selection = selectReleaseTargets({ snapshot, ...records, pendingPathsById, triggerPaths: installer ? [] : triggerPaths,
    triggerProfileIds, lockChangesById, triggerLockChanges,
    manifestChangesById, triggerManifestChanges,
    unknownBaseIds, bootstrap: snapshot.bootstrap && mode === 'main', mode });
  const targets = selection.targets.filter(target => snapshot.bootstrap || !aheadIds.has(target.id)).map(selected => {
    const target = { ...selected };
    if (aheadIds.has(target.id)) target.error = `${target.id}: newer source already handled; replan bootstrap from latest main`;
    const component = records.components.find(component => component.id === target.id);
    const state = componentState(snapshot, target.id);
    // Successful seeds survive an interrupted initial rollout. Reusing a seed
    // with identical runtime inputs does not invent another runtime release.
    if (snapshot.bootstrap && mode === 'main' && target.id !== 'shell' && state.handledRevision && !unknownBaseIds.includes(target.id)) {
      const pending = impactOfPaths(pendingPathsById[target.id] ?? [], { ...records, lockChanges: lockChangesById[target.id], manifestChanges: manifestChangesById[target.id] });
      if (!pending.targets[target.id]?.runtime) { target.runtime = false; target.publish = false; }
    }
    // Version validation is per cell, not a global gate that could block a
    // second independent game when one author forgot their version bump.
    const previous = target.runtime && !target.hidden && !target.error && bases[target.id]
      ? jsonAt(bases[target.id], `${component.dir}/package.json`) : null;
    const error = target.error || requireVersionBump(target, component, previous);
    return { ...target, publish: mode === 'main' && target.publish && !error, ...(error ? { error } : {}),
      version: component.pkg.version ?? null, expectedGeneration: state.generation, baseline: bases[target.id] ?? null };
  });
  return { schemaVersion: 1, mode, revision, bootstrap: snapshot.bootstrap,
    full: selection.full || !triggerBase || (snapshot.bootstrap && targets.length > 0),
    sourceOnly: snapshot.bootstrap, sequence: environment.GITHUB_RUN_NUMBER ? ciSequence(environment) : null,
    snapshot, components: records.components, libraries: records.libraries, alreadyHandledAhead: [...aheadIds], targets,
    installer, dataChecks: dataChecks(triggerPaths, targets).filter(file => !targets.some(t => file.startsWith(`games/${t.id}/`))) };
}
function targetPlan(plan, id) {
  assert(plan.schemaVersion === 1 && SHA.test(plan.revision), 'Invalid CI plan');
  assert(id === 'shell' || ID.test(id), 'Invalid CI target');
  const target = plan.targets.find(target => target.id === id);
  assert(target, `Target ${id} was not selected`);
  if (target.error) throw new Error(target.error);
  return target;
}
async function run(command, args, extraEnv = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...extraEnv } });
    child.on('error', reject);
    child.on('exit', (code, signal) => code === 0 ? resolvePromise() : reject(new Error(`${command} failed (${signal || code})`)));
  });
}
const node = (script, args = [], environment = {}) => run(process.execPath, [script, ...args], environment);
export function unitTestOwners(plan, id) {
  const component = plan.components.find(component => component.id === id);
  assert(component, 'Unknown unit-test owner');
  return declaredClosure([component], plan.libraries);
}
async function unitFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (['node_modules', 'dist', 'public', '.git'].includes(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await unitFiles(path));
    else if (entry.isFile() && /\.test\.[cm]?[jt]sx?$/.test(entry.name)) files.push(path);
  }
  return files;
}
// In a multi-target run, a single job owns the union of transitive libraries.
// A light, single-target run needs no additional machine or Vitest invocation.
export function checkOwners(plan, id) {
  if (id === 'shared') {
    if (plan.targets.length < 2) return [];
    const libraries = plan.targets.flatMap(t => unitTestOwners(plan, t.id).slice(1));
    return [...new Map(libraries.map(owner => [owner.dir, owner])).values()];
  }
  const owners = unitTestOwners(plan, id);
  return plan.targets.length > 1 ? owners.slice(0, 1) : owners;
}
export async function checkCell(plan, id) {
  const env = { CG_TEST_CATALOG: '', GAME_ID: '', CG_WORKSPACE_ID: '' };
  const vitest = 'node_modules/vitest/vitest.mjs';
  if (id === 'all') {
    assert(plan.full, 'A full check was not selected');
    await node('scripts/check.mjs', ['types', 'all']);
    await node(vitest, ['run'], env);
    return;
  }
  assert(!plan.full, 'Full checks belong to the source job');
  const files = [];
  if (id === 'shared') {
    files.push(...(plan.dataChecks ?? []));
    if (plan.targets.some(t => t.reasons?.includes(`trigger:profile:${t.id}`))) {
      files.push('tests/unit/browser-profiles.test.ts', 'tests/unit/workspace-inventory.test.ts');
    }
  } else {
    targetPlan(plan, id);
    await node('scripts/check.mjs', ['types', id]);
    if (id !== 'shell') {
      files.push('tests/unit/workspace-contract.test.ts');
      env.CG_WORKSPACE_ID = id;
    }
  }
  for (const owner of checkOwners(plan, id)) {
    for (const file of await unitFiles(join(ROOT, owner.dir))) files.push(posix(relative(ROOT, file)));
  }
  if (files.length) await node(vitest, ['run', ...new Set(files)], env);
}
async function artifactFor(id, revision, seededVersion) {
  const workspace = id === 'shell' ? await shellWorkspace() : await gameWorkspace(id);
  const version = seededVersion ?? workspace.pkg.version;
  const directory = id === 'shell' ? join(DIST, 'shell', revision) : join(DIST, 'games', id, version, revision);
  const descriptor = id === 'shell' ? 'manifest.json' : 'game.json';
  const artifact = await json(join(directory, descriptor));
  assert(artifact.revision === revision && artifact.kind === (id === 'shell' ? 'shell' : 'game') && artifact.version === version && (id === 'shell' || artifact.id === id), 'Candidate artifact identity mismatch');
  assert(canonical(await fileDigests(directory, [descriptor])) === canonical(artifact.files), 'Candidate bytes differ from tested inventory');
  return { directory, artifact, descriptor };
}
// A pinned store belongs to exactly one plan. Never use a previously cached
// mutable catalog; each downloaded descriptor and its inventory are verified.
const PINNED = join(CI_DIR, 'pinned');
const storeDigest = async path => fingerprint(await fileDigests(path));
async function downloadCounterparts(snapshot, destination) {
  assert(!snapshot.bootstrap, 'Cannot install a legacy catalog as a published store');
  await installPublishedArtifact(snapshot.manifest, 'shell', { dist: destination });
  for (const game of snapshot.catalog.games) await installPublishedArtifact(game, 'game', { dist: destination });
}
async function pinStore(plan) {
  assert(plan.targets.length > 1 && !plan.bootstrap, 'Shared snapshot not selected');
  await rm(PINNED, { recursive: true, force: true });
  await downloadCounterparts(plan.snapshot, PINNED);
  await outputs({ pinned: fingerprint([plan, await storeDigest(PINNED)]) });
}

export function verifyPairing(plan, id, live) {
  const target = targetPlan(plan, id);
  assertPublicationVisible(plan, id, live);
  assert(!!plan.bootstrap === live.bootstrap, 'Bootstrap mode changed; replan');
  if (!needsLivePairing(target)) return;
  // The host sequence is timestamp-based, not the Actions run/attempt number.
  // The host consumes the original plan; changing a fence here would not update it.
  assert(componentState(live, id).generation === target.expectedGeneration, `${id}: target changed; replan before verifying`);
  assert(counterpartGeneration(live, id) === counterpartGeneration(plan.snapshot, id) &&
    counterpartFingerprint(live, id) === counterpartFingerprint(plan.snapshot, id), `${id}: counterpart changed; replan before verifying`);
}

export function sourceIdentity(plan, id) {
  // A successful seed that is reused after an interrupted bootstrap may have
  // a different revision *and* version. Qualify the identity in the test catalog.
  if (plan.bootstrap && id !== 'shell' && !plan.targets.find(t => t.id === id)?.runtime) {
    const seed = plan.snapshot.catalog.games.find(game => game.id === id);
    if (seed) return [seed.revision, seed.version];
  }
  return [plan.revision];
}
export function requireIdenticalArtifact(previous, candidate) {
  if (previous) assert(canonical(previous) === canonical(candidate), 'Same immutable identity has different bytes');
}

export async function prepareStore(plan, id) {
  const target = targetPlan(plan, id);
  if (needsLivePairing(target) || plan.bootstrap) verifyPairing(plan, id, await fetchProductionSnapshot());
  const { snapshot } = plan;
  const { buildGame, buildShell, assembleCatalog, atomicJson, installPreviewShell } = await import('./build.mjs');
  let source;
  if (plan.full) {
    const verified = await json(FULL_STAMP);
    assert(verified.plan === fingerprint(plan) && verified.revision === plan.revision, 'Missing matching full-source verification');
    source = await artifactFor(id, ...sourceIdentity(plan, id));
    assert(canonical(source.artifact) === canonical(verified.artifacts[id]), 'Source artifact differs from the verified candidate');
    if (plan.sourceOnly) {
      assert(await storeDigest(DIST) === verified.store, 'Bootstrap store differs from the verified store');
      return source;
    }
    const directory = join(CI_DIR, 'candidates', id);
    await rm(directory, { recursive: true, force: true });
    await mkdir(dirname(directory), { recursive: true });
    await cp(source.directory, directory, { recursive: true });
    source.directory = directory;
  }
  assert(!plan.sourceOnly && !snapshot.bootstrap, 'Source-only verification requires the full-source store');
  await rm(DIST, { recursive: true, force: true });
  if (process.env.CG_PINNED_DIGEST) {
    assert(fingerprint([plan, await storeDigest(PINNED)]) === process.env.CG_PINNED_DIGEST, 'Pinned input mismatch');
    await cp(PINNED, DIST, { recursive: true });
  } else await downloadCounterparts(snapshot, DIST);
  await installPreviewShell(join(DIST, 'shell', snapshot.manifest.revision));
  await atomicJson(join(DIST, 'games/index.json'), snapshot.catalog);
  const live = componentState(snapshot, id);
  const previous = live.revision === plan.revision && live.version === target.version
    ? (await artifactFor(id, plan.revision)).artifact : null;
  let artifact;
  if (source) {
    artifact = source.artifact;
    const destination = id === 'shell' ? join(DIST, 'shell', plan.revision) : join(DIST, 'games', id, artifact.version, plan.revision);
    await mkdir(dirname(destination), { recursive: true });
    if (!previous) await cp(source.directory, destination, { recursive: true });
    if (id === 'shell') await installPreviewShell(destination);
  } else artifact = id === 'shell' ? await buildShell(plan.revision) : await buildGame(await gameWorkspace(id), plan.revision);
  requireIdenticalArtifact(previous, artifact);
  if (id !== 'shell') await assembleCatalog([artifact]);
  return artifactFor(id, plan.revision);
}

export function counterpartGeneration(snapshot, id) {
  return id === 'shell' ? snapshot.catalog.generation : snapshot.catalog.shell?.generation ?? 0;
}
export function gameIdentities(catalog) {
  return canonical(catalog.games.map(({ id, version, revision, apiVersion }) => ({ id, version, revision, apiVersion })).sort((a, b) => a.id.localeCompare(b.id)));
}
export function counterpartFingerprint(snapshot, id) {
  if (id !== 'shell') return canonical(snapshot.catalog.shell ?? { legacyRevision: snapshot.manifest.revision });
  return canonical(snapshot.catalog.games.map(game => ({ id: game.id, version: game.version, revision: game.revision, generation: game.generation })).sort((a, b) => a.id.localeCompare(b.id)));
}
async function outputs(values) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT,
    Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join(''));
}
async function summary(line) {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${line}\n\n`);
}
const cellFile = id => join(CI_DIR, `cell-${id}.json`);
const stampFile = id => id === 'all' ? FULL_STAMP : join(CI_DIR, `verified-${id}.json`);
const resultsDir = id => join(CI_DIR, `results-${id}`);

async function prepareSource(plan) {
  await checkCell(plan, 'all');
  await rm(DIST, { recursive: true, force: true });
  await node('scripts/build.mjs', ['all'], { RELEASE_SHA: plan.revision });
  if (plan.bootstrap) {
    // A resumed bootstrap must test the exact successfully seeded identities.
    const { assembleCatalog } = await import('./build.mjs');
    for (const game of plan.snapshot.catalog.games) {
      if (plan.targets.find(target => target.id === game.id)?.runtime) continue;
      const installed = await installPublishedArtifact(game, 'game', { dist: DIST });
      await assembleCatalog([installed.artifact]);
    }
  }
  const artifacts = {};
  for (const { id } of plan.components) artifacts[id] = (await artifactFor(id, ...sourceIdentity(plan, id))).artifact;
  const catalog = await json(join(DIST, 'games/index.json'));
  const games = Object.values(artifacts).filter(a => a.kind === 'game');
  assert(gameIdentities({ games }) === gameIdentities(catalog), 'Source identities differ from the catalog under test');
  return { artifacts, catalog };
}

async function playwright(context, files, list = false) {
  const { id, scope, revision } = context;
  const report = join(CI_DIR, `${id}-${list ? 'list' : 'run'}.json`);
  await rm(report, { force: true });
  const args = list ? ['--list', '--reporter=json'] : ['--reporter=list,json'];
  // Unfiltered full discovery is an independent cross-check of browserFiles().
  if (!list || id !== 'all') args.push(...files.map(exactTestPath));
  await node('node_modules/@playwright/test/cli.js', ['test', ...args], {
    CG_TEST_CATALOG: join(DIST, 'games/index.json'), GAME_ID: ['shell', 'all'].includes(id) ? '' : id,
    CG_VILLA_TIER: scope.tier, CG_VILLA_REVISION: revision, CG_LATE_WEBKIT: context.lateWebKit ? '1' : '',
    CG_FULL_RENDER: '1', PLAYWRIGHT_JSON_OUTPUT_FILE: report,
  });
  return browserCases(await json(report), { executed: !list });
}

function checkCheckout(plan, id) {
  assert(git(['rev-parse', 'HEAD']) === plan.revision, 'CI checkout differs from plan');
  if (id !== 'all') targetPlan(plan, id);
  else assert(plan.full, 'A full build was not selected');
}

export async function prepareCell(plan, id, { serial = false } = {}) {
  checkCheckout(plan, id);
  await rm(stampFile(id), { force: true });
  await rm(resultsDir(id), { recursive: true, force: true });
  const proof = {};
  if (id === 'all') Object.assign(proof, await prepareSource(plan));
  else {
    const candidate = await prepareStore(plan, id);
    if (id === 'bus-sim') {
      const published = plan.snapshot.catalog.games.find(g => g.id === id);
      if (published) await node('games/bus-sim/tests/published-cache.mjs', [published.version, published.revision]);
    }
    Object.assign(proof, { digest: fingerprint(candidate.artifact), counterpart: counterpartFingerprint(plan.snapshot, id),
      expectedGeneration: targetPlan(plan, id).expectedGeneration, expectedCounterpartGeneration: counterpartGeneration(plan.snapshot, id) });
  }
  if (id === 'all' || id === 'shell') {
    await run(process.execPath, ['--test', 'tests/support/shell-fixtures.test.ts', 'tests/support/shell-artifacts.test.ts'],
      { CG_TEST_CATALOG: join(DIST, 'games/index.json') });
  }
  const scope = id === 'villa' ? (await import('../games/villa/tests/villaBrowserPolicy.mjs')).preparedVillaScope(plan)
    : { tier: 'full', reason: 'unrestricted' };
  const context = { id, revision: plan.revision, plan: fingerprint(plan), run: process.env.GITHUB_RUN_ID ?? null, scope,
    lateWebKit: id === 'all' || scope.reason === 'periodic full regression' || process.env.VILLA_FULL_REGRESSION === '1',
    store: await storeDigest(DIST), proof };
  const files = await browserFiles(plan, id);
  const cases = await playwright(context, files, true);
  const { seconds: weights } = await json(join(ROOT, 'tests/support/ci-shard-weights.json'));
  if (!['all', 'shell'].includes(id)) {
    // A single-game contract/profile is not a traversal of the entire catalog.
    weights['tests/contract.spec.ts'] = 15;
    weights['tests/games.spec.ts'] = 15;
  }
  const parts = browserSchedule({ ...context, tier: scope.tier, files, cases, weights, full: plan.full, serial });
  const manifest = { ...context, parts };
  await saveJSON(cellFile(id), manifest);
  await outputs({ manifest: fingerprint(manifest), split: String(parts.length > 1), webkit: String(parts[0].webkit),
    matrix: JSON.stringify({ include: parts.map(({ shard, webkit }) => ({ shard, webkit })) }) });
  await summary(`${id} / ${scope.tier} (${scope.reason}): ${cases.length} collected, ${cases.filter(t => t.skip).length} planned skips. `
    + `${parts.length} shard(s): ${parts.map(p => `${p.seconds}s${p.webkit ? ' + WebKit' : ''}`).join(', ')}. `
    + `Fallback weights: ${parts.flatMap(p => p.fallback).join(', ') || 'none'}.`);
  return manifest;
}

async function loadCell(plan, id, expected = process.env.CG_MANIFEST_DIGEST) {
  checkCheckout(plan, id);
  const manifest = await json(cellFile(id));
  assert(manifest.id === id && manifest.revision === plan.revision && manifest.plan === fingerprint(plan)
    && manifest.run === (process.env.GITHUB_RUN_ID ?? null), 'Cell belongs to a different run, plan or target');
  if (process.env.GITHUB_ACTIONS || expected) {
    assert(fingerprint(manifest) === expected, 'Missing or changed test inventory');
  }
  if (manifest.scope.tier !== 'full') assert(process.env.GITHUB_RUN_ATTEMPT === '1' && process.env.VILLA_FULL_REGRESSION !== '1',
    'A reduced cell cannot be partially rerun. Re-run all jobs to collect the full suite.');
  return manifest;
}
export async function testCellShard(plan, id, index, expected) {
  const manifest = await loadCell(plan, id, expected);
  const shard = Number(index), part = manifest.parts[shard - 1];
  assert(part && part.shard === shard, 'Invalid shard number');
  assert(await storeDigest(DIST) === manifest.store, 'Prepared preview bytes changed before testing');
  const start = Date.now();
  const ran = await playwright(manifest, part.files);
  assert(canonical(ran) === canonical(part.cases), `Collected cases, browsers or skips changed in ${id} ${shard}`);
  assert(await storeDigest(DIST) === manifest.store, 'Preview bytes changed while testing');
  const seconds = (Date.now() - start) / 1000;
  await saveJSON(join(resultsDir(id), `${shard}.json`), { shard, manifest: fingerprint(manifest), cases: fingerprint(ran), seconds });
  await summary(`${id} ${shard}/${manifest.parts.length}: ${ran.filter(t => !t.skip).length} passed; ${seconds.toFixed(1)}s actual / ${part.seconds}s estimate.`);
}
export async function finalizeCell(plan, id, expected) {
  const manifest = await loadCell(plan, id, expected);
  const receipts = await Promise.all((await filesUnder(resultsDir(id))).map(json));
  verifyParts(manifest, receipts);
  const stamp = { id, revision: plan.revision, plan: manifest.plan, store: manifest.store, ...manifest.proof };
  await saveJSON(stampFile(id), stamp);
  await summary(`Verified ${id} at ${plan.revision}: ${receipts.length} matching receipt(s), store ${manifest.store}.`);
}
export async function verify(plan, id) {
  // Standalone verification has no external library job or matrix.
  if (id !== 'all' && !plan.full) {
    if (needsSharedChecks(plan)) await checkCell(plan, 'shared');
    await checkCell(plan, id);
  }
  const expected = fingerprint(await prepareCell(plan, id, { serial: true }));
  await testCellShard(plan, id, 1, expected);
  await finalizeCell(plan, id, expected);
}

export function needsSharedChecks(plan) {
  return !plan.full && (plan.targets.length > 1 || plan.dataChecks?.length > 0 ||
    plan.targets.some(t => t.reasons?.includes(`trigger:profile:${t.id}`)));
}

export function planOutputs(plan) {
  const { seconds } = JSON.parse(readFileSync(join(ROOT, 'tests/support/ci-shard-weights.json'), 'utf8'));
  const shell = plan.targets.find(t => t.id === 'shell');
  const targets = plan.targets.filter(t => !plan.bootstrap || t.id !== 'shell');
  const include = targets.map(({ id }) => {
    assert(ID.test(id) && id !== 'all' && id !== 'shared', `Invalid or reserved target: ${id}`);
    const prefix = id === 'shell' ? 'tests/' : `games/${id}/tests/`;
    const estimate = Object.entries(seconds).filter(([file]) => file.startsWith(prefix)).reduce((sum, [,value]) => sum + value, 0);
    // Only an execution hint. Actual sharding is computed after collection.
    return { id, parallel: !plan.full && estimate > 210 };
  });
  return { matrix: JSON.stringify({ include }), targets: String(include.length > 0),
    installer: String(!!plan.installer && !plan.full),
    pinned: String(!plan.bootstrap && plan.targets.length > 1),
    shared: String(needsSharedChecks(plan)),
    games: String(targets.some(t => t.id !== 'shell')), shell: String(!!shell), shell_publish: String(!!shell?.publish),
    bootstrap: String(plan.bootstrap), full: String(plan.full) };
}
async function main() {
  const [command, suppliedTarget, ...options] = process.argv.slice(2);
  if (command === 'publish' || command === 'unlist') throw new Error('CI is verification-only; publication and delisting are host operations');
  // `cell-tests` takes the ordinal of a shard in the frozen manifest.
  const shardArgs = command === 'cell-tests' ? options.splice(0, 1) : [];
  let planPath = PLAN;
  if (options.length) {
    assert(options.length === 2 && options[0] === '--plan', 'Only --plan <path> is supported');
    planPath = resolve(options[1]);
  }
  if (command === 'plan') {
    assert(!suppliedTarget, 'plan does not accept a target');
    const plan = await createPlan();
    await saveJSON(planPath, plan);
    await outputs(planOutputs(plan));
    console.log(JSON.stringify({ revision: plan.revision, bootstrap: plan.bootstrap, full: plan.full, targets: plan.targets }, null, 2));
    return;
  }
  const plan = await json(planPath);
  const id = suppliedTarget || 'all';
  assert(git(['rev-parse', 'HEAD']) === plan.revision, 'CI checkout differs from plan');
  if (command === 'pin') await pinStore(plan);
  else if (command === 'verify') await verify(plan, id);
  else if (command === 'prepare') await prepareStore(plan, id);
  else if (command === 'cell-prepare') await prepareCell(plan, id);
  else if (command === 'cell-checks') await checkCell(plan, id);
  else if (command === 'cell-tests') await testCellShard(plan, id, shardArgs[0]);
  else if (command === 'cell-finalize') await finalizeCell(plan, id);
  else throw new Error('Usage: node scripts/ci.mjs plan | pin | verify|prepare|cell-prepare|cell-tests|cell-finalize|cell-checks <id|shell|all> [--plan <path>]');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
