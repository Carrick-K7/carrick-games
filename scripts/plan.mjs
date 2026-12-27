import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { classifyLockChanges, classifyManifestChanges, compareSemver, releaseTooling, selectAffected } from './affected.mjs';
import { ids, libraries, workspacePath, read } from './targets.mjs';
import { ROOT } from './files.mjs';

const git = (args) =>
  execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 32 * 1024 * 1024,
  }).trimEnd();
const sha = /^[a-f0-9]{40}$/;
// A media-only plan is derived from Git, never a flag supplied by a publisher.
// Keep both the push and the outstanding portal changes in scope.
const portalPackage = 'apps/portal/package.json';
export function mediaOwner(path) {
  const match = /^apps\/portal\/public\/(?:media\/([a-z]+)\/(?:media\.json|(?:[1-4](?:-thumb)?|poster)\.webp|trailer\.mp4)|(?:covers|scenes)\/([a-z]+)\.webp)$/.exec(path);
  if (path === 'apps/portal/public/covers/poker-2x.webp') return 'poker';
  const id = match?.[1] ?? match?.[2];
  return id !== 'portal' && ids.includes(id) ? id : undefined;
}

export function mediaDiff(from, to) {
  const rows = git(['diff', '--no-renames', '--raw', '-z', from, to, '--']).split('\0');
  const changes = [];
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const mode = rows[i].split(' ')[1];
    changes.push({ path: rows[i + 1], regular: mode === '100644' || mode === '000000' });
  }
  return changes;
}

export function portalMedia(plan, state) {
  const [app] = plan.targets;
  if (plan.full || plan.targets.length !== 1 || app.id !== 'portal' || !app.runtime || app.error ||
      !state?.active || state.active.revision !== state.handledRevision || state.active.version !== state.handledVersion)
    return [];
  const { revision, triggerBase } = plan;
  const at = (ref, path) => JSON.parse(git(['show', ref + ':' + path]));
  const names = new Set();
  for (const from of new Set([triggerBase, state.handledRevision])) {
    if (!sha.test(from) || !sha.test(revision)) return [];
    const diff = mediaDiff(from, revision);
    let found = false;
    for (const { path, regular } of diff) {
      // A different game may have shipped between two portal revisions.
      if (from !== triggerBase && path.startsWith('games/')) continue;
      if (!regular) return [];
      if (from !== triggerBase && releaseTooling(path)) continue;
      if (path === portalPackage || path === 'package-lock.json') continue;
      const owner = mediaOwner(path);
      if (!owner) return [];
      names.add(owner);
      found = true;
    }
    if (!found) return [];
    const oldPackage = at(from, portalPackage);
    const pkg = at(revision, portalPackage);
    if (pkg.version !== app.version || compareSemver(pkg.version, oldPackage.version) <= 0 ||
        !isDeepStrictEqual({ ...oldPackage, version: pkg.version }, pkg)) return [];
    const oldLock = at(from, 'package-lock.json');
    const lock = at(revision, 'package-lock.json');
    for (const id of from === triggerBase ? ['portal'] : ids) {
      const path = workspacePath(id);
      if (!oldLock.packages[path] || !lock.packages[path]) return [];
      oldLock.packages[path].version = lock.packages[path].version;
    }
    if (lock.packages['apps/portal'].version !== pkg.version || !isDeepStrictEqual(oldLock, lock)) return [];
  }
  return [...names].sort();
}

const workspace = ({ id, path, pkg }) => ({ id, dir: path, pkg });
// The lock is available even in an app-only checkout. Include old dependency
// edges too: removing a consumer must not hide it from the transition.
export function graph(before) {
  const lock = read(resolve(ROOT, 'package-lock.json')).packages;
  const previous = before?.packages ?? {};
  const record = (id, dir, pkg = lock[dir]) => ({
    id,
    dir,
    pkg: { ...pkg, dependencies: { ...previous[dir]?.dependencies, ...pkg?.dependencies } },
  });
  return {
    components: ids.map((id) => record(id, workspacePath(id))),
    libraries: libraries()
      .map(workspace)
      .map(({ id, dir, pkg }) => record(id, dir, pkg)),
  };
}

export function pathsForApps(paths, components) {
  // Legacy projects remain at their historical paths, outside the active workspaces.
  return paths.filter(
    (path) =>
      !path.startsWith('apps/shell/') &&
      (!path.startsWith('games/') || components.some((app) => path.startsWith(app.dir + '/'))),
  );
}

function compareInputs(base, records, working) {
  const paths = git(['diff', '--no-renames', '--name-only', '-z', base, ...(working ? [] : ['HEAD']), '--']).split(
    '\0',
  );
  if (working) paths.push(...git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0'));
  function pair(path) {
    const prior = JSON.parse(git(['show', base + ':' + path]));
    return [prior, read(resolve(ROOT, path))];
  }
  const diff = pathsForApps(paths.filter(Boolean), records.components);
  const summary = { paths: diff, lock: null, manifest: null };
  // Unknown root inputs must widen coverage.
  if (diff.includes('package-lock.json')) {
    try {
      summary.lock = classifyLockChanges(...pair('package-lock.json'), records);
    } catch {
      /* global */
    }
  }
  if (diff.includes('package.json')) {
    try {
      summary.manifest = classifyManifestChanges(...pair('package.json'));
    } catch {
      /* global */
    }
  }
  return summary;
}

export function selectApps(records, trigger, pending, state = {}) {
  const by = (key) => Object.fromEntries(Object.entries(pending ?? {}).map(([id, diff]) => [id, diff[key]]));
  const selection = selectAffected({
    ...records,
    mode: pending ? 'main' : 'pr',
    triggerPaths: trigger.paths.includes('scripts/affected.mjs')
      ? [...trigger.paths, 'scripts/plan.mjs']
      : trigger.paths,
    triggerLockChanges: trigger.lock,
    triggerManifestChanges: trigger.manifest,
    pendingPathsById: by('paths'),
    lockChangesById: by('lock'),
    manifestChangesById: by('manifest'),
    initialIds: Object.keys(pending ?? {}).filter((id) => pending[id].initial === true),
    unknownBaseIds: Object.keys(pending ?? {}).filter((id) => pending[id].blocked),
  });
  const targets = selection.targets.map(({ id, runtime, reasons, error }) => {
    const { pkg } = records.components.find((app) => app.id === id);
    const prior = state[id];
    try {
      compareSemver(pkg.version, pkg.version);
      if (runtime && prior?.handledVersion && compareSemver(pkg.version, prior.handledVersion) <= 0)
        error = `${id} requires a version above ${prior.handledVersion}`;
    } catch (e) {
      error = e.message;
    }
    if (prior && Object.hasOwn(prior, 'delisted')) error = 'Delisted or invalid state';
    return {
      id,
      version: pkg.version ?? null,
      runtime,
      reasons,
      generation: prior?.generation ?? null,
      baseline: prior?.handledRevision ?? null,
      ...(error ? { error } : {}),
    };
  });
  return { full: selection.full, targets };
}

function validVersion(value) {
  try {
    compareSemver(value, value);
    return value;
  } catch {
    return null;
  }
}

export function createAppPlan({ base, snapshot, working = false, eventOnly = false }) {
  const revision = git(['rev-parse', 'HEAD']);
  if (process.env.GITHUB_SHA && process.env.GITHUB_SHA !== revision) throw Error('Checkout does not match event');
  if (!working && git(['status', '--porcelain'])) throw Error('Verification requires a clean checkout');
  const triggerBase = git([
    'merge-base',
    git(['rev-parse', '--verify', '--end-of-options', base + '^{commit}']),
    revision,
  ]);
  const previousLock = JSON.parse(git(['show', triggerBase + ':package-lock.json']));
  const records = graph(previousLock);
  const cache = new Map();
  const diff = (from) => {
    if (!cache.has(from)) cache.set(from, compareInputs(from, records, working));
    return cache.get(from);
  };
  const affected = selectApps(records, diff(triggerBase));
  const touched = new Set(affected.targets.map((t) => t.id));
  const unavailable = new Set();
  let pending;
  const state = snapshot?.apps ?? {};
  if (!snapshot) {
    // PRs also catch missing bumps. The first adoption of a new package has no predecessor.
    for (const { id, dir } of records.components) {
      if (!touched.has(id)) continue;
      const path = triggerBase + ':' + dir + '/package.json';
      if (!git(['ls-tree', triggerBase, '--', dir + '/package.json'])) continue;
      let version;
      try {
        version = validVersion(JSON.parse(git(['show', path])).version);
      } catch {
        // A repair can start from a malformed application manifest.
      }
      state[id] = { handledVersion: version ?? validVersion(previousLock.packages[dir]?.version) };
    }
  }
  if (snapshot) {
    if (working || snapshot.schema !== 2 || !snapshot.apps) throw Error('Expected an exact checkout and v2 snapshot');
    pending = {};
    for (const app of records.components) {
      if (eventOnly && !touched.has(app.id) && !Object.hasOwn(state, app.id)) continue;
      const prior = state[app.id];
      if (eventOnly && !prior) {
        unavailable.add(app.id);
        pending[app.id] = { paths: [] };
        continue;
      }
      const from = prior?.handledRevision;
      // New targets require explicit initial state. A missing or malformed row is not a seed.
      if (
        prior?.initial === true &&
        (prior.generation === 0 ||
          (prior.recovered === true && Number.isSafeInteger(prior.generation) && prior.generation > 0)) &&
        from === null &&
        prior.handledVersion === null &&
        !prior.active
      ) {
        pending[app.id] = { paths: [], initial: true };
        continue;
      }
      try {
        if (
          !sha.test(from) ||
          !Number.isSafeInteger(prior.generation) ||
          prior.generation < 1 ||
          git(['merge-base', from, revision]) !== from ||
          JSON.parse(git(['show', from + ':' + app.dir + '/package.json'])).version !== prior.handledVersion
        )
          throw Error();
        pending[app.id] = diff(from);
      } catch {
        if (eventOnly) unavailable.add(app.id);
        pending[app.id] = { paths: [], blocked: !eventOnly };
      }
    }
  }
  const selection = selectApps(records, diff(triggerBase), pending, state);
  for (const item of selection.targets) {
    if (unavailable.has(item.id)) item.error = 'Release state or handled revision unavailable';
    const trigger = affected.targets.find((t) => t.id === item.id);
    if (eventOnly && trigger?.runtime && item.runtime && item.baseline !== revision) {
      const prior = previousLock.packages[workspacePath(item.id)];
      if (!item.error && validVersion(prior?.version) && compareSemver(item.version, prior.version) <= 0)
        item.error = item.id + ' requires a version above ' + prior.version;
    }
  }
  return {
    schema: 3,
    mode: working ? 'local' : snapshot ? 'rehearsal' : 'verification',
    revision,
    triggerBase,
    ...selection,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [base = 'origin/main', file] = process.argv.slice(2);
  const plan = createAppPlan({
    base,
    snapshot: file ? read(file) : null,
    working: !file && !process.env.GITHUB_ACTIONS,
  });
  const json = JSON.stringify(plan, null, 2) + '\n';
  mkdirSync('.ci', { recursive: true });
  writeFileSync('.ci/apps.json', json);
  if (process.env.GITHUB_OUTPUT) {
    const matrix = plan.targets.map((t) => t.id);
    appendFileSync(process.env.GITHUB_OUTPUT, `targets=${JSON.stringify(matrix)}\nfull=${plan.full}\n`);
  }
  console.log(json.trim());
}
