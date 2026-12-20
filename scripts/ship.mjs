// One local entry point. Only the host can activate a release.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { classifyLockChanges, compareSemver } from './affected.mjs';
import { validateState } from './ci-apps.mjs';
import { ROOT } from './files.mjs';
import { createAppPlan, graph, mediaDiff, mediaOwner, portalMedia } from './plan.mjs';
import { ids, libraries, workspacePath } from './targets.mjs';

const repo = 'Carrick-K7/carrick-games';
const origin = 'https://games.carrick7.com';
const main = 'refs/remotes/origin/main';
const sha = (data) => createHash('sha256').update(data).digest('hex');
const command = (cmd, args, cwd = ROOT) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trimEnd();
const git = (...args) => command('git', args);
const readAt = (commit, file) => JSON.parse(git('show', commit + ':' + file));
const api = (path) => JSON.parse(command('gh', ['api', 'repos/' + repo + '/actions/' + path]));
const prefix = (id) => (id === 'portal' ? '/' : '/' + id + '/');
const clean = () => {
  if (git('status', '--porcelain', '--untracked-files=all')) fail('DIRTY_CHECKOUT', 'Commit your changes first');
};
function fail(code, message, details = {}) {
  throw Object.assign(new Error(message), { code, details });
}

const fixes = {
  VERSION_NOT_INCREMENTED: 'Update the application version and matching in-game version, then commit and retry.',
  MERGE_CONFLICT: 'Resolve these paths in the task branch, commit, then retry.',
  UNRELATED_LOCK: 'Restore the scoped lock or coordinate a shared dependency change with the platform owner.',
  OUTSIDE_APP: 'Isolate this app in its own task branch or hand shared changes to the platform owner.',
  CI_FAILED: 'Inspect the failing CI job. Fix the cause and submit a new candidate or rerun all jobs for this SHA.',
  ROLLED_BACK: 'Keep the restored version active. Publish a corrected higher version.',
  PUSH_FAILED: 'Confirm origin and push access, then retry without force.',
  MAIN_ADVANCED: 'Retry to integrate the latest main.',
  HTTP_ERROR: 'Check the live site and retry release:status for this app.',
};

export function checkScope(id, paths, before, after, records) {
  if (!ids.includes(id)) fail('INVALID_APP', ids.join(', '));
  const outside = paths.filter((p) => !p.startsWith(workspacePath(id) + '/') && p !== 'package-lock.json');
  if (outside.length) fail('OUTSIDE_APP', outside.join(', '));
  const { global, owners } = classifyLockChanges(before, after, records);
  if (global || owners.some((owner) => owner !== id))
    fail('UNRELATED_LOCK', 'Coordinate shared changes with the platform owner');
}

function scope(id, base, head, lock = readAt(head, 'package-lock.json')) {
  const paths = git('diff', '--no-renames', '--name-only', '-z', base, head, '--').split('\0').filter(Boolean);
  checkScope(id, paths, readAt(base, 'package-lock.json'), lock, graph());
}

export function checkPlan(id, plan, state) {
  if (plan.full || plan.targets.some((t) => t.id !== id)) fail('OUTSIDE_APP', 'Shared verification is required');
  const app = plan.targets[0];
  if (app?.error || (app?.runtime && state?.handledVersion && compareSemver(app.version, state.handledVersion) <= 0))
    fail('VERSION_NOT_INCREMENTED', app.error ?? id + ' must exceed ' + state.handledVersion, {
      candidateVersion: app.version,
      handledVersion: state?.handledVersion,
    });
  return app;
}

// Retry a transport error once for the same bytes. Integrity errors never retry.
async function transfer(path, request, range) {
  const timeout = path.includes('/releases/') ? 240000 : 30000;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await request(origin + path, {
        headers: { 'cache-control': 'no-cache', ...(range ? { range } : {}) },
        redirect: 'error',
        signal: AbortSignal.timeout(timeout),
      });
      if (response.status !== (range ? 206 : 200)) fail('HTTP_ERROR', path + ' HTTP ' + response.status);
      return { bytes: Buffer.from(await response.arrayBuffer()), range: response.headers.get('content-range') };
    } catch (error) {
      if (!['TimeoutError', 'TypeError'].includes(error.name)) throw error;
      if (attempt === 2) fail('HTTP_ERROR', path + ' ' + error.message);
    }
  }
}

export async function download(path, request = fetch) {
  if (!/^\/releases\/[^/]+\/[a-f0-9]{40}\/media\/[a-z]+\/trailer\.mp4$/.test(path))
    return (await transfer(path, request)).bytes;
  // The deadline applies per range. checkLive still verifies the full SHA-256.
  const parts = [];
  let total, start = 0;
  do {
    const end = start + 1024 * 1024 - 1;
    const part = await transfer(path, request, `bytes=${start}-${end}`);
    const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(part.range ?? '');
    if (!match) fail('HTTP_ERROR', path + ' invalid Content-Range');
    total ??= Number(match[3]);
    const last = Math.min(end, total - 1);
    if (total > 100 * 1024 * 1024 || total <= start || Number(match[3]) !== total ||
        Number(match[1]) !== start || Number(match[2]) !== last || part.bytes.length !== last - start + 1)
      fail('HTTP_ERROR', path + ' incomplete or inconsistent range');
    parts.push(part.bytes);
    start = last + 1;
  } while (start < total);
  return Buffer.concat(parts, total);
}
const stateOf = async (id) => validateState(id, JSON.parse(await download('/release-state/' + id + '.json')));

export async function checkLive(id, candidate, get = download) {
  const root = prefix(id);
  const base = root + 'releases/' + candidate.version + '/' + candidate.revision + '/';
  if (candidate.id !== id || candidate.base !== base) fail('BAD_IDENTITY', id);
  const bytes = await get(base + 'release.json');
  if (sha(bytes) !== candidate.digest) fail('BAD_MANIFEST', id);
  const manifest = JSON.parse(bytes);
  for (const key of ['schema', 'id', 'version', 'revision', 'base', 'updated'])
    if (manifest[key] !== candidate[key]) fail('BAD_IDENTITY', key);
  if (sha(await get(root)) !== manifest.files['index.html']) fail('BAD_ENTRY', id);
  const queue = Object.entries(manifest.files);
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const [name, digest] = queue.pop();
        if (
          !name.split('/').every((part) => part && part !== '.' && part !== '..') ||
          /[\\?#%]/.test(name) ||
          sha(await get(base + name)) !== digest
        )
          fail('BAD_ASSET', name);
      }
    }),
  );
  const current = JSON.parse(await get(root + 'current.json'));
  for (const key of ['schema', 'id', 'version', 'revision', 'base', 'updated', 'digest'])
    if (current[key] !== candidate[key]) fail('CHANGED_DURING_PROBE', id);
}

function jobs(run) {
  const result = api('runs/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100');
  if (result.total_count !== result.jobs.length) fail('INCOMPLETE_CI', run.html_url);
  return result.jobs;
}
function runs(revision) {
  const filter = revision ? '&head_sha=' + revision : '';
  return api('workflows/deploy.yml/runs?branch=main&event=push&per_page=30' + filter)
    .workflow_runs.filter((r) => r.event === 'push' && r.head_branch === 'main' && r.repository.full_name === repo)
    .sort((a, b) => b.run_number - a.run_number || b.run_attempt - a.run_attempt);
}

export function resultOf(id, state, run, checks) {
  const active = state.active;
  const row = {
    id,
    generation: state.generation,
    online: active?.version ?? null,
    revision: active?.revision ?? null,
    url: origin + prefix(id),
  };
  if (!run) return { ...row, status: 'NO_RECENT_JOB' };
  const job = checks.find((j) => j.name === 'verify-' + id);
  let status = 'VERIFYING';
  if (
    (job?.conclusion && job.conclusion !== 'success') ||
    checks.some(
      (j) => j.name.startsWith('verify-') && j.conclusion && !['success', 'failure'].includes(j.conclusion),
    ) ||
    checks.some((j) => j.name === 'integration' && j.conclusion && !['success', 'skipped'].includes(j.conclusion)) ||
    (checks.some((j) => j.name === 'integration' && j.conclusion === 'success') && run.conclusion === 'failure') ||
    checks.some((j) => j.name === 'plan' && j.conclusion && j.conclusion !== 'success') ||
    (run.status === 'completed' && (!job || !['success', 'failure'].includes(run.conclusion)))
  )
    status = 'CI_FAILED';
  else if (
    job?.conclusion === 'success' &&
    !checks.some(
      (j) =>
        j.name === 'integration' && (!j.conclusion || (j.conclusion === 'success' && run.status !== 'completed')),
    )
  ) {
    status = 'VERIFIED';
    if (state.handledRevision === run.head_sha) status = active?.revision === run.head_sha ? 'LIVE' : 'ROLLED_BACK';
  }
  return { ...row, status, candidate: run.head_sha, attempt: run.run_attempt, ci: run.html_url };
}

async function status(keys) {
  const states = await Promise.allSettled(keys.map(stateOf));
  const byApp = new Map();
  for (const run of runs()) {
    const checks = jobs(run);
    for (const id of keys)
      if (!byApp.has(id) && checks.some((j) => j.name === 'verify-' + id)) byApp.set(id, [run, checks]);
    if (byApp.size === keys.length) break;
  }
  return keys.map((id, i) =>
    states[i].status === 'fulfilled'
      ? resultOf(id, states[i].value, ...(byApp.get(id) ?? []))
      : { id, status: 'STATE_UNAVAILABLE' },
  );
}

export function releaseTarget(id, run, plan) {
  if (
    plan.schema !== 3 ||
    plan.mode !== 'main' ||
    plan.main !== true ||
    plan.repository !== repo ||
    plan.event !== 'push' ||
    plan.ref !== 'refs/heads/main' ||
    plan.revision !== run.head_sha ||
    plan.run !== String(run.id) ||
    plan.attempt !== String(run.run_attempt)
  )
    fail('INVALID_PLAN', run.html_url);
  const matches = plan.targets.filter((t) => t.id === id);
  if (matches.length > 1 || matches.some((t) => typeof t.runtime !== 'boolean' || t.error))
    fail('INVALID_PLAN', run.html_url);
  return matches[0];
}

function readRunPlan(run) {
  const dir = mkdtempSync(join(tmpdir(), 'cg-plan-'));
  try {
    command('gh', [
      'run',
      'download',
      String(run.id),
      '--repo',
      repo,
      '--name',
      'app-plan-' + run.run_attempt,
      '--dir',
      dir,
    ]);
    return JSON.parse(readFileSync(join(dir, 'apps.json')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function track(id, commit) {
  const deadline = Date.now() + 120 * 60 * 1000;
  let last, plan;
  while (Date.now() < deadline) {
    const state = await stateOf(id);
    const run = runs(commit)[0];
    if (run) {
      const checks = jobs(run);
      const planned = checks.some((j) => j.name === 'plan' && j.conclusion === 'success');
      if (planned && (plan?.run !== String(run.id) || plan?.attempt !== String(run.run_attempt)))
        plan = readRunPlan(run);
      const target = planned ? releaseTarget(id, run, plan) : null;
      if (
        planned &&
        !target &&
        run.status === 'completed' &&
        run.conclusion === 'success' &&
        !checks.some((j) => j.name === 'verify-' + id)
      )
        return { id, status: 'CHECKS_ONLY', candidate: commit, ci: run.html_url, url: origin + prefix(id) };
      const row = resultOf(id, state, run, checks);
      if (last !== row.status) console.error(row.status, row.ci);
      last = row.status;
      if (['CI_FAILED', 'ROLLED_BACK'].includes(row.status))
        fail(row.status, row.ci, { candidate: commit, ci: row.ci });
      if (row.status === 'LIVE' && target) {
        if (state.active.version !== target.version) fail('BAD_IDENTITY', id);
        await checkLive(id, state.active);
        const final = await stateOf(id);
        const latest = runs(commit)[0];
        if (
          !latest ||
          latest.id !== run.id ||
          latest.run_attempt !== run.run_attempt ||
          resultOf(id, final, latest, jobs(latest)).status !== 'LIVE'
        )
          continue;
        if (
          final.generation !== state.generation ||
          final.active?.revision !== commit ||
          final.active.digest !== state.active.digest
        )
          fail('CHANGED_DURING_PROBE', id);
        return { ...row, status: 'RELEASE_SUCCESS' };
      }
      if (target?.runtime === false && row.status === 'VERIFIED' && (!plan.full || run.conclusion === 'success'))
        return { ...row, status: 'CHECKS_ONLY' };
      if (target?.runtime && state.handledRevision !== commit && state.generation !== target.generation)
        fail('STALE_GENERATION', 'The active generation changed. Check release:status before retrying.', {
          candidate: commit,
          ci: row.ci,
        });
      const recent = runs();
      if (recent[0]?.head_sha !== commit) {
        for (const newer of recent) {
          if (newer.run_number <= run.run_number) break;
          if (jobs(newer).some((j) => j.name === 'verify-' + id))
            return { ...row, status: 'SUPERSEDED', replacement: newer.head_sha };
        }
      }
    }
    await sleep(20000);
  }
  fail('TIMEOUT', 'Check npm run release:status -- ' + id + ' for ' + commit);
}

function execute(cmd, args, cwd = ROOT, env = {}) {
  execFileSync(cmd, args, { cwd, stdio: ['ignore', 2, 2], env: { ...process.env, ...env } });
}
const fetchMain = () => git('fetch', '--no-tags', 'origin', 'refs/heads/main:' + main);
function isolated(id, head, perform) {
  const dir = mkdtempSync(join(tmpdir(), 'cg-ship-'));
  git('worktree', 'add', '--detach', '--no-checkout', dir, head);
  try {
    const run = (...args) => execute('git', args, dir);
    run('sparse-checkout', 'set', '--cone', '.github', 'scripts', 'tests', 'packages', workspacePath(id));
    run('checkout', '--detach', head);
    return perform(dir);
  } finally {
    git('worktree', 'remove', dir);
  }
}

function verifyIsolated(id, head, media) {
  isolated(id, head, dir => {
    execute('npm', ['run', 'install:app', '--', id], dir);
    const env = { CG_PREVIEW_PORT: String(22000 + ids.indexOf(id)), CG_FULL_RENDER: '1', CG_PORTAL_MEDIA: '' };
    if (media.length) execute(process.execPath, ['scripts/verify-app.mjs', '--local-media', ...media], dir, env);
    else execute('npm', ['run', 'verify', '--', id], dir, env);
    if (command('git', ['status', '--porcelain'], dir) || command('git', ['rev-parse', 'HEAD'], dir) !== head)
      fail('DIRTY_VERIFICATION', id);
  });
}

// npm discovers every workspace even with --workspace. Recreate only the
// manifest tree and use the lock's own records for unrelated apps. A broken
// sibling checkout cannot affect the selected install or rewrite its lock.
export function recomputeLock(id, install = execute, root = ROOT) {
  if (!ids.includes(id)) fail('INVALID_APP', id);
  const dir = mkdtempSync(join(tmpdir(), 'cg-lock-'));
  try {
    const { packages } = JSON.parse(readFileSync(join(root, 'package-lock.json')));
    for (const path of ['package.json', '.npmrc', 'package-lock.json'])
      copyFileSync(join(root, path), join(dir, path));
    for (const path of [...ids.map(workspacePath), ...libraries().map((l) => l.path)]) {
      mkdirSync(join(dir, path), { recursive: true });
      const file = join(path, 'package.json');
      if (path === workspacePath(id) || path.startsWith('packages/')) copyFileSync(join(root, file), join(dir, file));
      else writeFileSync(join(dir, file), JSON.stringify(packages[path]));
    }
    install('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], dir);
    return readFileSync(join(dir, 'package-lock.json'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function checkMediaScope(owner, changes, upstream) {
  if (!owner || owner === 'portal' || !ids.includes(owner) || !changes.length ||
      changes.some(({ path, regular }) => !regular || mediaOwner(path) !== owner))
    fail('OUTSIDE_MEDIA', 'Only the selected game’s media may be included: ' + owner);
  if (upstream.some(({ path }) => mediaOwner(path) === owner))
    fail('STALE_MEDIA', 'New media for ' + owner + ' is already on main. Reconcile it before shipping.');
}

// The submitted branch contains only the author's assets. A racing push can
// discard this temporary version commit and recompute it against the new base.
export function mediaCandidate(owner, base, head) {
  checkMediaScope(owner, mediaDiff(base, head), []);
  return isolated('portal', head, dir => {
    const file = 'apps/portal/package.json';
    const pkg = JSON.parse(readFileSync(join(dir, file)));
    const [major, minor, patch] = pkg.version.split('.');
    pkg.version = [major, minor, Number(patch) + 1].join('.');
    compareSemver(pkg.version, pkg.version);
    writeFileSync(join(dir, file), JSON.stringify(pkg, null, 2) + '\n');
    writeFileSync(join(dir, 'package-lock.json'), recomputeLock('portal', execute, dir));
    execute('git', ['commit', '-m', 'chore(portal): publish ' + owner + ' media in ' + pkg.version,
      '--', file, 'package-lock.json'], dir);
    const revision = command('git', ['rev-parse', 'HEAD'], dir);
    const plan = JSON.parse(command(process.execPath, ['scripts/plan.mjs', base], dir));
    if (plan.revision !== revision) fail('CHECKOUT_CHANGED', owner);
    scope('portal', base, revision);
    return plan;
  });
}

async function ship(id, owner) {
  if (!git('branch', '--show-current').startsWith('codex/')) fail('TASK_BRANCH_REQUIRED', 'Use a codex/ task branch');
  for (const args of [
    ['get-url', 'origin'],
    ['get-url', '--push', '--all', 'origin'],
  ])
    if (
      !/^(?:https:\/\/github\.com\/|git@github\.com:)Carrick-K7\/carrick-games(?:\.git)?$/.test(
        git('remote', ...args),
      )
    )
      fail('WRONG_REMOTE', repo);
  clean();
  for (let attempt = 0; attempt < 3; attempt++) {
    fetchMain();
    const base = git('rev-parse', main);
    const start = git('rev-parse', 'HEAD');
    const from = git('merge-base', base, start);
    if (from === start) return { id, status: 'ALREADY_MERGED', revision: start };
    if (owner) checkMediaScope(owner, mediaDiff(from, start), mediaDiff(from, base));
    scope(id, from, start);
    if (from !== base) {
      const trial = spawnSync('git', ['merge-tree', '--write-tree', start, base], { cwd: ROOT, encoding: 'utf8' });
      if (trial.status !== 0) fail('MERGE_CONFLICT', trial.stdout || trial.stderr);
      git('merge', '--no-edit', base);
    }
    const head = git('rev-parse', 'HEAD');
    clean();
    scope(id, base, head);
    if (!owner) {
      const lock = recomputeLock(id);
      scope(id, base, head, JSON.parse(lock));
      clean();
      if (git('rev-parse', 'HEAD') !== head) fail('CHECKOUT_CHANGED', id);
      if (!lock.equals(readFileSync(join(ROOT, 'package-lock.json')))) {
        writeFileSync(join(ROOT, 'package-lock.json'), lock);
        git('commit', '-m', 'chore(' + id + '): synchronize workspace lock', '--', 'package-lock.json');
      }
    }
    clean();
    const source = git('rev-parse', 'HEAD');
    const plan = owner ? mediaCandidate(owner, base, source) : createAppPlan({ base });
    const revision = plan.revision;
    const state = plan.targets.length ? await stateOf(id) : null;
    const app = checkPlan(id, plan, state);
    const media = portalMedia(plan, state);
    if (!media.length) execute('npm', ['run', 'test:release']);
    if (app) verifyIsolated(id, revision, media);
    clean();
    if (git('rev-parse', 'HEAD') !== source) fail('CHECKOUT_CHANGED', id);
    const pushed = spawnSync('git', ['push', 'origin', revision + ':refs/heads/main'], {
      cwd: ROOT,
      stdio: ['ignore', 2, 2],
    });
    if (pushed.status === 0) return track(id, revision);
    fetchMain();
    const remote = git('rev-parse', main);
    if (git('merge-base', remote, revision) === revision) return track(id, revision);
    if (remote === base) fail('PUSH_FAILED', id);
  }
  fail('MAIN_ADVANCED', 'Retry after concurrent pushes finish');
}

export async function cli([action, id, ...rest]) {
  const owner = action === 'ship' && id?.startsWith('media:') ? id.slice(6) : null;
  if (owner !== null && owner !== 'portal' && ids.includes(owner)) id = 'portal';
  if (
    !['ship', 'status'].includes(action) ||
    (!ids.includes(id) && !(action === 'status' && id === 'all')) ||
    (rest.length && (rest.length !== 1 || rest[0] !== '--json'))
  )
    fail('INVALID_ARGUMENTS', ids.join(', '));
  const result = action === 'ship' ? [await ship(id, owner)] : await status(id === 'all' ? ids : [id]);
  if (rest.length) console.log(JSON.stringify(result));
  else console.table(result);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  cli(process.argv.slice(2)).catch((error) => {
    const id = process.argv[3];
    const reason = error.code ?? 'COMMAND_FAILED';
    const result = {
      status: 'RELEASE_BLOCKED',
      id,
      reason,
      message: error.message,
      required: fixes[reason] ?? 'Resolve the reported error and retry. For an existing push use release:status.',
      ...error.details,
    };
    console.error(JSON.stringify(result));
    process.exitCode = 1;
  });
