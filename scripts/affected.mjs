import { isDeepStrictEqual } from 'node:util';

/**
 * Pure release selection: no filesystem, Git, environment, clock or task-hash cache.
 * Workspace records are { id, dir: relativePOSIX, pkg: { name, version, dependencies? } }.
 * Components are release targets; libraries select their declared reverse consumers.
 * Results are sparse, in component input order, with sorted, unique diagnostic reasons.
 * Runtime impact always requires tests. `full` means full verification, not publication.
 */

const own = (object, key) => Object.hasOwn(object, key);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The same declared library closure owns runtime checks and unit tests. */
export function declaredClosure(targets, libraries) {
  const byName = new Map(libraries.map(library => [library.pkg.name, library]));
  const queue = [...targets];
  const seen = new Set(queue.map(target => target.pkg.name));
  for (const target of queue) {
    for (const name of Object.keys(target.pkg.dependencies ?? {})) {
      if (seen.has(name) || !byName.has(name)) continue;
      seen.add(name);
      queue.push(byName.get(name));
    }
  }
  return queue;
}

function relativePath(value) {
  if (typeof value !== 'string') throw new TypeError('Expected a relative POSIX path');
  const path = value.replace(/^(?:\.\/)+/, '');
  if (!path || path.includes('\\') || path.includes('\0') || path.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new TypeError(`Expected a relative POSIX path: ${value}`);
  }
  return path;
}

function workspaceIndex(components, libraries) {
  if (!Array.isArray(components) || !Array.isArray(libraries)) throw new TypeError('components and libraries must be arrays');
  const byId = new Map();
  const byDir = new Map();
  const byName = new Map();
  const componentIds = new Set();
  for (const [records, component] of [[components, true], [libraries, false]]) {
    for (const record of records) {
      if (!object(record) || typeof record.id !== 'string' || !record.id || !object(record.pkg) || typeof record.pkg.name !== 'string' || !record.pkg.name) {
        throw new TypeError('Workspace records require id, dir and pkg.name');
      }
      const dir = relativePath(record.dir);
      if (byId.has(record.id) || byDir.has(dir) || byName.has(record.pkg.name)) throw new TypeError('Workspace ids, dirs and package names must be unique');
      if (record.pkg.dependencies !== undefined && !object(record.pkg.dependencies)) throw new TypeError('Workspace dependencies must be an object');
      const entry = { ...record, dir, component };
      byId.set(record.id, entry);
      byDir.set(dir, entry);
      byName.set(record.pkg.name, entry);
      if (component) componentIds.add(record.id);
    }
  }
  const reverse = new Map([...byId.keys()].map(id => [id, []]));
  for (const record of byId.values()) {
    for (const name of Object.keys(record.pkg.dependencies ?? {})) {
      const dependency = byName.get(name);
      if (dependency) reverse.get(dependency.id).push(record.id);
    }
  }
  const consumers = id => {
    const source = byId.get(id);
    if (source.component) return [id]; // Games and the shell publish independently.
    const visited = new Set([id]);
    const selected = new Set();
    const queue = [id];
    for (let cursor = 0; cursor < queue.length; cursor++) {
      for (const dependent of reverse.get(queue[cursor])) {
        if (visited.has(dependent)) continue;
        visited.add(dependent);
        if (componentIds.has(dependent)) selected.add(dependent);
        else queue.push(dependent);
      }
    }
    return [...componentIds].filter(candidate => selected.has(candidate));
  };
  return { components, byId, byDir, consumers, dirs: [...byDir.keys()].sort((a, b) => b.length - a.length) };
}

function ignoredPath(path) {
  const parts = path.toLowerCase().split('/');
  const basename = parts.at(-1);
  return parts.some(part => part === 'docs' || part === 'memory')
    || /\.(?:md|mdx|markdown)$/.test(basename)
    || /^(?:readme|agents|design)(?:\.txt)?$/.test(basename)
    || basename === '.gitignore';
}

function testPath(path) {
  return path === 'tests' || path.startsWith('tests/')
    || /(?:^|\/)__tests__(?:\/|$)/.test(path)
    || /\.(?:test|spec)\.[^/]+$/.test(path)
    || /(?:^|\/)(?:playwright|vitest)(?:\.[^/]+)?\.config\.[^/]+$/.test(path);
}

function verificationPath(path) {
  return testPath(path)
    || path === 'scripts/ci-apps.mjs'
    || path === 'scripts/ship.mjs'
    || path === 'scripts/release-intent.mjs'
    || path === 'scripts/release-archive.mjs'
    || ['scripts/check.mjs', 'scripts/plan.mjs', 'scripts/activation.mjs', 'scripts/verify-app.mjs', 'scripts/application-check.mjs', 'scripts/ci.mjs', 'scripts/ci-browser.mjs', 'scripts/affected.mjs', 'scripts/release-store.mjs'].includes(path)
    || path.startsWith('.github/');
}

// A completed platform rollout can be newer than the last *runtime*
// release of the portal. Only ignore these files in that historical diff.
export function releaseTooling(path) {
  return (path.startsWith('scripts/') && verificationPath(path)) ||
    path.startsWith('.github/') || /^tests\/apps\/[^/]+\.test\.mjs$/.test(path) ||
    path === 'AGENTS.md' || path.startsWith('docs/independent-apps/');
}

// The plan job runs `node --test tests/release/*.test.mjs` before selection. A PR
// that changes only the selector or its contract tests is already checked there;
// sending that PR through every game's full suite cannot exercise the change
// further. Keep this PR-only and narrow: main and every other verification path
// still require the shared full gate.
const PR_SELECTION_CONTRACT_PATHS = new Set(['scripts/affected.mjs']);
function prSelectionContractPath(path) {
  return PR_SELECTION_CONTRACT_PATHS.has(path)
    || /^tests\/release\/[^/]+\.test\.mjs$/.test(path);
}

// Only in-place edits to the installer itself qualify. Workflow topology, a
// removed action and mixed input changes all retain conservative fan-out.
export function installerOnly(paths, status) {
  return paths.length > 0 && paths.every(path => [
    '.github/actions/browsers/action.yml', '.github/actions/disable-microsoft-apt-source/action.yml',
  ].includes(path) && status.includes(`M\t${path}`));
}

// Some documentation is an executable test input. These checks augment (never
// replace) the target selection, including outstanding work on a docs-only push.
export function dataChecks(paths, targets = []) {
  const checks = [];
  // A later docs push must not bypass a failed inventory check for pending
  // metadata. Only the owning target's runtime reason matters, never old tests.
  const pendingInventory = targets.some(({ id, runtime, reasons, baseline }) => {
    const path = id === 'shell' ? 'apps/shell/index.html' : `games/${id}/game.json`;
    return runtime && (baseline === null || reasons.includes(`pending:runtime:${id}:${path}`));
  });
  if (pendingInventory || paths.some(path => path === 'README.md' || path === 'apps/shell/index.html' || /^games\/[^/]+\/game\.json$/.test(path))) {
    checks.push('tests/unit/workspace-inventory.test.ts');
  }
  if (paths.some(path => /^docs\/bus-map-audit\/[^/]+\.json$/.test(path))) {
    checks.push('games/bus-sim/tests/map-audit-gate.test.ts');
  }
  if (paths.includes('games/bus-sim/scripts/k8-shell/README.md')) checks.push('games/bus-sim/tests/k8-shell-sums.test.ts');
  return checks;
}

// Developer tooling that neither the build nor any test consumes. Its only output
// is tracked game assets, which are classified on their own, so changing it alone
// cannot alter a published byte or a verification result. Treating such a file as
// a shared build input used to force every component through a version bump.
const RELEASE_NEUTRAL = new Set(['scripts/capture-covers.mjs']);

function addImpact(targets, id, runtime, reason) {
  if (!targets.has(id)) targets.set(id, { runtime: false, test: true, reasons: new Set() });
  const target = targets.get(id);
  target.runtime ||= runtime;
  target.reasons.add(reason);
}

function pathImpact(paths, index, lockChanges, runtimeOnly = false, manifestChanges = null) {
  if (!Array.isArray(paths)) throw new TypeError('paths must be an array');
  const targets = new Map();
  let full = false;
  const all = (runtime, reason) => {
    if (runtimeOnly && !runtime) return;
    full = true;
    for (const { id } of index.components) addImpact(targets, id, runtime, reason);
  };
  const ownerImpact = (id, runtime, reason) => {
    if (runtimeOnly && !runtime) return;
    for (const consumer of index.consumers(id)) addImpact(targets, consumer, runtime, reason);
  };
  for (const path of [...new Set(paths.map(relativePath))].sort()) {
    const dir = index.dirs.find(candidate => path === candidate || path.startsWith(`${candidate}/`));
    const local = dir ? path.slice(dir.length + 1) : path;
    // Vite copies the whole public tree. Served bytes stay runtime inputs even
    // when named tests, fixtures, README.md or foo.test.json; not test sources.
    const publicAsset = !!dir && (local === 'public' || local.startsWith('public/')
      || ((dir === 'games/fps' || dir === 'games/reality') && local.startsWith('dist/'))
      || path === 'games/reality/DATA.md');
    if (!publicAsset && (ignoredPath(local) || RELEASE_NEUTRAL.has(path))) continue;
    if (dir) {
      const owner = index.byDir.get(dir);
      const evidence = (dir === 'games/utopia' && local.startsWith('next/'))
        || (dir === 'games/reality' && local.startsWith('qa/'));
      const runtime = publicAsset || (!testPath(local) && !evidence);
      ownerImpact(owner.id, runtime, `${runtime ? 'runtime' : 'test'}:${owner.id}:${path}`);
    } else if (path === 'package-lock.json') {
      // A lock summary is considered only when the corresponding lock path changed.
      const valid = object(lockChanges) && typeof lockChanges.global === 'boolean'
        && Array.isArray(lockChanges.owners) && lockChanges.owners.every(id => index.byId.has(id));
      if (!valid || lockChanges.global) all(true, `shared-lock:${path}`);
      else for (const id of new Set(lockChanges.owners)) ownerImpact(id, true, `workspace-lock:${id}`);
    } else if (path === 'package.json') {
      // Only the fields a manifest summary proves non-runtime drop to verification.
      const valid = object(manifestChanges) && typeof manifestChanges.runtime === 'boolean';
      if (!valid || manifestChanges.runtime) all(true, `shared-runtime:${path}`);
      else all(false, `verification:${path}`);
    } else if (verificationPath(path)) {
      all(false, `verification:${path}`);
    } else {
      // Includes root package.json, build/workspace/catalog scripts, Vite/TS/config,
      // .npmrc, toolchain/other lockfiles. Unknown non-document paths fail safe too.
      all(true, `shared-runtime:${path}`);
    }
  }
  return { targets, full };
}

/**
 * impactOfPaths(paths, {components, libraries=[], lockChanges=null})
 * -> { targets: { [componentId]: {runtime:boolean, test:boolean, reasons:string[]} }, full:boolean }
 * `lockChanges` is classifyLockChanges's result for a changed root package-lock.json.
 * Missing/invalid lock summaries conservatively affect every component at runtime.
 * Workspace tests (including colocated *.test.* / *.spec.*) affect only that owner
 * or a library's consumers. Workspace public/ always means runtime bytes, ahead
 * of test/docs naming rules. Root verification infrastructure never changes runtime.
 */
export function impactOfPaths(paths, { components, libraries = [], lockChanges = null, manifestChanges = null }) {
  const index = workspaceIndex(components, libraries);
  const impact = pathImpact(paths, index, lockChanges, false, manifestChanges);
  return {
    targets: Object.fromEntries(components.filter(({ id }) => impact.targets.has(id)).map(({ id }) => {
      const target = impact.targets.get(id);
      return [id, { runtime: target.runtime, test: target.test, reasons: [...target.reasons].sort() }];
    })),
    full: impact.full,
  };
}

function jsonValue(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (!object(value) && !Array.isArray(value)) return false;
  if (ancestors.has(value)) return false;
  if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  ancestors.add(value);
  const valid = Object.values(value).every(child => jsonValue(child, ancestors));
  ancestors.delete(value);
  return valid;
}

function parseLock(input) {
  try {
    const lock = typeof input === 'string' ? JSON.parse(input) : input;
    if (!object(lock) || !jsonValue(lock) || ![2, 3].includes(lock.lockfileVersion)
      || !object(lock.packages) || !own(lock.packages, '') || !object(lock.packages[''])) return null;
    for (const field of ['name', 'version']) {
      if (own(lock, field) && typeof lock[field] !== 'string') return null;
    }
    if (own(lock, 'requires') && typeof lock.requires !== 'boolean') return null;
    for (const entry of Object.values(lock.packages)) {
      if (!object(entry)) return null;
      for (const field of ['name', 'version', 'resolved', 'integrity']) {
        if (own(entry, field) && typeof entry[field] !== 'string') return null;
      }
      if (own(entry, 'link') && (typeof entry.link !== 'boolean' || (entry.link && typeof entry.resolved !== 'string'))) return null;
      for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
        if (own(entry, field) && (!object(entry[field]) || !Object.values(entry[field]).every(value => typeof value === 'string'))) return null;
      }
    }
    return lock;
  } catch {
    return null;
  }
}

const without = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));

/**
 * classifyLockChanges(beforeLock, afterLock, {components, libraries=[]})
 * -> { global:boolean, owners:string[] } (owner ids sorted; may include libraries).
 * Accepts parsed npm lockfile v2/v3 objects or JSON strings. Unavailable, malformed,
 * or unsupported locks are global. Only exact declared workspace package records
 * and link:true node_modules entries whose resolved path maps to a declared dir
 * are owner-scoped; package-name resemblance alone is never proof of ownership.
 * Added/removed records and renamed/retargeted links include all recognized owners.
 * Root name/version (top level and packages['']) are ignored; all other root fields
 * and any external resolved-package changes are global. Inputs are never mutated.
 */
export function classifyLockChanges(beforeLock, afterLock, { components, libraries = [] }) {
  const index = workspaceIndex(components, libraries);
  const before = parseLock(beforeLock);
  const after = parseLock(afterLock);
  if (!before || !after) return { global: true, owners: [] };
  let global = !isDeepStrictEqual(without(before, ['name', 'version', 'packages']), without(after, ['name', 'version', 'packages']))
    || !isDeepStrictEqual(without(before.packages[''], ['name', 'version']), without(after.packages[''], ['name', 'version']));
  const owners = new Set();
  const linkOwner = entry => {
    if (entry?.link !== true || typeof entry.resolved !== 'string') return undefined;
    try { return index.byDir.get(relativePath(entry.resolved.replace(/^file:/, '')))?.id; }
    catch { return undefined; }
  };
  for (const path of new Set([...Object.keys(before.packages), ...Object.keys(after.packages)])) {
    if (path === '' || isDeepStrictEqual(before.packages[path], after.packages[path])) continue;
    const workspace = index.byDir.get(path);
    if (workspace) {
      owners.add(workspace.id);
      continue;
    }
    if (/(?:^|\/)node_modules\/(?:@[^/]+\/)?[^/]+$/.test(path)) {
      for (const lock of [before, after]) {
        if (!own(lock.packages, path)) continue;
        const id = linkOwner(lock.packages[path]);
        if (id === undefined) global = true;
        else owners.add(id);
      }
    } else global = true;
  }
  return { global, owners: [...owners].sort() };
}

/**
 * classifyManifestChanges(beforeManifest, afterManifest) -> {runtime:boolean}
 * The root package.json is a build-toolchain input: its dependencies, engines,
 * workspaces and any field a future npm honours can change what every component
 * builds, so an unrecognized or unreadable manifest stays runtime. The `scripts`
 * block cannot: CI installs with `npm ci` and builds with `node scripts/build.mjs`,
 * and runs Vitest and Playwright through their own CLIs, so a scripts-only edit is
 * at most a verification change. Inputs are never mutated.
 */
export function classifyManifestChanges(beforeManifest, afterManifest) {
  if (!object(beforeManifest) || !object(afterManifest)) return { runtime: true };
  for (const key of new Set([...Object.keys(beforeManifest), ...Object.keys(afterManifest)])) {
    if (key === 'scripts') continue;
    if (!isDeepStrictEqual(beforeManifest[key], afterManifest[key])) return { runtime: true };
  }
  return { runtime: false };
}

/**
 * A PR may target game profiles only when every changed source line is a complete
 * profile entry with an explicit id. Shared helper edits, partial entries and
 * unrecognised changes return null, so the caller keeps full verification.
 */
export function classifyProfileDiff(diff) {
  if (typeof diff !== 'string' || !diff) return null;
  const ids = new Set();
  for (const line of diff.split('\n')) {
    if (!/^[+-]/.test(line) || /^(?:\+\+|---)/.test(line)) continue;
    const text = line.slice(1).trim();
    if (!text) continue;
    const match = /^\{\s*id:\s*'([a-z0-9]+(?:-[a-z0-9]+)*)',\s*(?:keys:\s*\[(?:'[^'\n]*'(?:,\s*'[^'\n]*')*)?\]|clicks:\s*\d+)(?:,\s*delayMs:\s*\d+)?\s*\},?$/.exec(text);
    if (!match) return null;
    ids.add(match[1]);
  }
  return ids.size ? [...ids].sort() : null;
}

/**
 * selectAffected({components, libraries=[], pendingPathsById={}, triggerPaths=[],
 *   lockChangesById={}, triggerLockChanges=null, manifestChangesById={},
 *   triggerManifestChanges=null, unknownBaseIds=[], initialIds=[], bootstrap=false, mode='main', triggerProfileIds=null})
 * -> {targets:[{id, runtime, test, publish, full, error?, reasons:string[]}], full}
 *
 * Main: inspect EACH component's own handledRevision..HEAD paths for runtime only;
 * never union baselines. Event before..HEAD paths select verification only. Thus an
 * unshipped runtime edit survives a later docs push, but old test/CI changes do not.
 * PR: trigger paths are merge-base..merge-commit; ignore pending diffs, never publish.
 * PR profile entries can target explicit game ids supplied by the caller. Ambiguous,
 * partial or unknown profile edits keep full verification; main never uses this shortcut.
 * PR-only selector/contract edits rely on the plan job's release tests instead of the
 * shared full gate; main still verifies them across every component.
 * Shared pending runtime changes require full verification, but only components
 * whose own baselines contain them can publish. `full` is copied to each target.
 * Unknown bases force full verification and a per-id publication-blocking error;
 * they do not invent runtime changes or block independent targets. Bootstrap
 * explicitly selects all runtime/tests/full (unknown-id errors still take priority).
 * Semver policy and all Git/lock acquisition remain the caller's responsibility.
 */
export function selectAffected({
  components, libraries = [], pendingPathsById = {}, triggerPaths = [],
  lockChangesById = {}, triggerLockChanges = null, unknownBaseIds = [],
  manifestChangesById = {}, triggerManifestChanges = null,
  initialIds = [], bootstrap = false, mode = 'main', triggerProfileIds = null,
}) {
  if (!['main', 'pr'].includes(mode)) throw new TypeError(`Unknown selection mode: ${mode}`);
  if (!object(pendingPathsById) || !object(lockChangesById) || !object(manifestChangesById) || !Array.isArray(unknownBaseIds)) throw new TypeError('Invalid baseline inputs');
  if (triggerProfileIds !== null && (!Array.isArray(triggerProfileIds) || !triggerProfileIds.every(id => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)))) throw new TypeError('Invalid profile target ids');
  const index = workspaceIndex(components, libraries);
  const targets = new Map();
  let full = false;
  const verifyAll = reason => {
    full = true;
    for (const { id } of components) addImpact(targets, id, false, reason);
  };
  const merge = (id, target, prefix, runtime) => {
    for (const reason of target.reasons) addImpact(targets, id, runtime, `${prefix}:${reason}`);
  };
  const profilePath = 'tests/support/profiles.ts';
  const directedProfiles = mode === 'pr' && triggerPaths.includes(profilePath) && triggerProfileIds !== null;
  const impactPaths = triggerPaths.filter(path => !(directedProfiles && path === profilePath)
    && !(mode === 'pr' && prSelectionContractPath(path)));
  const trigger = pathImpact(impactPaths, index, triggerLockChanges, false, triggerManifestChanges);
  full ||= trigger.full;
  if (directedProfiles) {
    for (const id of triggerProfileIds) {
      if (!index.byId.get(id)?.component) verifyAll(`profile-unknown:${id}`);
      else addImpact(targets, id, false, `trigger:profile:${id}`);
    }
  }
  for (const [id, target] of trigger.targets) merge(id, target, 'trigger', mode === 'pr' && target.runtime);
  if (mode === 'main') {
    // A retry after partial activation still needs the integration gate. Do not
    // re-publish already handled targets unless their own runtime has changed.
    if (initialIds.length) verifyAll('initial:integration');
    for (const id of initialIds) {
      if (!index.byId.get(id)?.component) throw new TypeError(`Unknown initial component: ${id}`);
      addImpact(targets, id, true, 'initial:publication');
    }
    for (const { id } of components) {
      const pending = pathImpact(own(pendingPathsById, id) ? pendingPathsById[id] : [], index,
        own(lockChangesById, id) ? lockChangesById[id] : null, true,
        own(manifestChangesById, id) ? manifestChangesById[id] : null);
      const target = pending.targets.get(id);
      if (!target?.runtime) continue;
      merge(id, target, 'pending', true);
      if (pending.full) verifyAll(`pending:${id}:full-runtime-verification`);
    }
  }
  if (bootstrap) {
    verifyAll('bootstrap');
    for (const { id } of components) addImpact(targets, id, true, 'bootstrap');
  }
  const unknown = new Set(unknownBaseIds);
  for (const id of unknown) {
    if (!index.byId.get(id)?.component) throw new TypeError(`Unknown component baseline id: ${id}`);
    verifyAll(`unknown-base:${id}`);
  }
  return {
    targets: components.filter(({ id }) => targets.has(id)).map(({ id }) => {
      const target = targets.get(id);
      const error = unknown.has(id) ? `Cannot publish ${id}: handled source baseline is unavailable; recover or explicitly establish it before publishing.` : undefined;
      return {
        id, runtime: target.runtime, test: target.test,
        publish: mode === 'main' && target.runtime && !error, full,
        ...(error ? { error } : {}), reasons: [...target.reasons].sort(),
      };
    }),
    full,
  };
}

function semver(value) {
  const match = typeof value === 'string' && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/.exec(value);
  const prerelease = match?.[4]?.split('.') ?? [];
  const build = match?.[5]?.split('.') ?? [];
  if (!match || prerelease.some(part => !part || /^0\d+$/.test(part)) || build.some(part => !part)) throw new TypeError(`Invalid SemVer: ${value}`);
  return { core: match.slice(1, 4).map(part => BigInt(part)), prerelease };
}

/** Compare strict SemVer strings by precedence: -1, 0 or 1; ignore build metadata. Invalid input throws TypeError. */
export function compareSemver(a, b) {
  const left = semver(a);
  const right = semver(b);
  for (let index = 0; index < 3; index++) {
    if (left.core[index] !== right.core[index]) return left.core[index] < right.core[index] ? -1 : 1;
  }
  if (!left.prerelease.length || !right.prerelease.length) {
    return left.prerelease.length === right.prerelease.length ? 0 : left.prerelease.length ? -1 : 1;
  }
  for (let index = 0; index < Math.max(left.prerelease.length, right.prerelease.length); index++) {
    const x = left.prerelease[index];
    const y = right.prerelease[index];
    if (x === y) continue;
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xNumeric = /^\d+$/.test(x);
    const yNumeric = /^\d+$/.test(y);
    if (xNumeric && yNumeric) return BigInt(x) < BigInt(y) ? -1 : 1;
    if (xNumeric !== yNumeric) return xNumeric ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}
