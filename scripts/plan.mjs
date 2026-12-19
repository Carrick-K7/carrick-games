import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { classifyLockChanges, classifyManifestChanges, compareSemver, selectAffected } from './affected.mjs';
import { ids, libraries, target, read } from './targets.mjs';
import { ROOT } from './files.mjs';

const git = (args) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sha = /^[a-f0-9]{40}$/;
const workspace = ({ id, path, pkg }) => ({ id, dir: path, pkg });
export const graph = () => ({
  components: ids.map((id) => workspace(target(id))),
  libraries: libraries().map(workspace),
});

export function pathsForApps(paths, components) {
  // Legacy projects remain at their historical paths, outside the active workspaces.
  return paths
    .filter(
      (path) =>
        !path.startsWith('apps/shell/') &&
        (!path.startsWith('games/') || components.some((app) => path.startsWith(app.dir + '/'))),
    )
    .map((path) =>
      path === 'games/reality/DATA.md'
        ? 'games/reality/public/DATA.md'
        : path.replace(/^(games\/(?:fps|reality))\/dist\//, '$1/public/'),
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
      version: pkg.version,
      runtime,
      reasons,
      generation: prior?.generation ?? null,
      baseline: prior?.handledRevision ?? null,
      ...(error ? { error } : {}),
    };
  });
  return { full: selection.full, targets };
}

export function createAppPlan({ base, snapshot, working = false }) {
  const revision = git(['rev-parse', 'HEAD']);
  if (process.env.GITHUB_SHA && process.env.GITHUB_SHA !== revision) throw Error('Checkout does not match event');
  if (!working && git(['status', '--porcelain'])) throw Error('Verification requires a clean checkout');
  const records = graph();
  const triggerBase = git([
    'merge-base',
    git(['rev-parse', '--verify', '--end-of-options', base + '^{commit}']),
    revision,
  ]);
  const cache = new Map();
  const diff = (from) => {
    if (!cache.has(from)) cache.set(from, compareInputs(from, records, working));
    return cache.get(from);
  };
  let pending;
  const state = snapshot?.apps ?? {};
  if (!snapshot) {
    // PRs also catch missing bumps. The first adoption of a new package has no predecessor.
    for (const { id, dir } of records.components) {
      const path = triggerBase + ':' + dir + '/package.json';
      if (!git(['ls-tree', triggerBase, '--', dir + '/package.json'])) continue;
      state[id] = { handledVersion: JSON.parse(git(['show', path])).version };
    }
  }
  if (snapshot) {
    if (working || snapshot.schema !== 2 || !snapshot.apps) throw Error('Expected an exact checkout and v2 snapshot');
    pending = {};
    for (const app of records.components) {
      const prior = state[app.id];
      const from = prior?.handledRevision;
      // New targets require explicit initial state. A missing or malformed row is not a seed.
      if (
        prior?.initial === true &&
        prior.generation === 0 &&
        from === null &&
        prior.handledVersion === null &&
        !prior.active
      ) {
        pending[app.id] = { paths: [app.dir + '/package.json'] };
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
        pending[app.id] = { paths: [], blocked: true };
      }
    }
  }
  return {
    schema: 2,
    mode: working ? 'local' : snapshot ? 'rehearsal' : 'verification',
    revision,
    triggerBase,
    ...selectApps(records, diff(triggerBase), pending, state),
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
