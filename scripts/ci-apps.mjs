import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compareSemver } from './affected.mjs';
import { createAppPlan } from './plan.mjs';
import { ids } from './targets.mjs';

const sha = /^[0-9a-f]{40}$/;
const digest = /^[0-9a-f]{64}$/;

export function context(env) {
  const { GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt, GITHUB_EVENT_NAME: event,
    GITHUB_REF: ref, GITHUB_REPOSITORY: repository, GITHUB_SHA: revision } = env;
  assert.ok(/^[1-9]\d*$/.test(run) && /^[1-9]\d*$/.test(attempt) && sha.test(revision), 'Missing run context');
  assert.ok(['push', 'pull_request', 'workflow_dispatch'].includes(event));
  const main = event === 'push' && ref === 'refs/heads/main';
  if (main) {
    assert.equal(repository, 'Carrick-K7/carrick-games');
    assert.ok(sha.test(env.CG_BASE) && !/^0+$/.test(env.CG_BASE), 'Main needs a known before SHA');
  }
  return { run, attempt, event, ref, repository, main, revision };
}

// This public state contains release identities only. A missing row cannot bootstrap an application.
export function validateState(id, row) {
  assert.ok(ids.includes(id) && row?.schema === 2 && row.id === id);
  assert.ok(!Object.hasOwn(row, 'delisted') && Number.isSafeInteger(row.generation) && row.generation >= 0);
  if (row.initial === true) {
    assert.ok(row.generation === 0 || row.recovered === true);
    assert.equal(row.handledRevision, null);
    assert.equal(row.handledVersion, null);
    assert.equal(row.active, null);
    assert.equal(row.previous, null);
  } else {
    assert.equal(row.initial, false);
    assert.ok(row.generation > 0 && sha.test(row.handledRevision));
    compareSemver(row.handledVersion, row.handledVersion);
    // A first-version rollback retains its handled baseline even when the legacy route is back.
    if (row.active === null) assert.ok(row.reverted === true && row.previous);
    else assert.ok(!Object.hasOwn(row, 'reverted'));
    const identities = row.active === null ? [row.previous] : [row.active, ...(row.previous === null ? [] : [row.previous])];
    for (const identity of identities) {
      assert.ok(identity?.schema === 2 && identity.id === id);
      assert.ok(sha.test(identity.revision) && digest.test(identity.digest));
      assert.match(identity.updated, /^\d{4}-\d\d-\d\d$/);
      compareSemver(identity.version, identity.version);
      assert.equal(identity.base, (id === 'portal' ? '/' : '/' + id + '/') + 'releases/' + identity.version + '/' + identity.revision + '/');
    }
  }
  return row;
}

export async function readSnapshot(get = fetch) {
  const rows = await Promise.all(ids.map(async (id) => {
    const response = await get('https://games.carrick7.com/release-state/' + id + '.json', {
      headers: { 'cache-control': 'no-cache' }, redirect: 'error', signal: AbortSignal.timeout(20000),
    });
    assert.equal(response.status, 200, id + ' state unavailable');
    assert.match(response.headers.get('content-type') ?? '', /^application\/json\b/);
    return [id, validateState(id, await response.json())];
  }));
  return { schema: 2, apps: Object.fromEntries(rows) };
}

export function forRun(env, snapshot) {
  const run = context(env);
  if (run.main) {
    assert.equal(snapshot?.schema, 2);
    assert.deepEqual(Object.keys(snapshot.apps).sort(), [...ids].sort());
    for (const id of ids) validateState(id, snapshot.apps[id]);
  } else assert.equal(snapshot, undefined);
  const plan = createAppPlan({ base: env.CG_BASE, snapshot });
  assert.equal(plan.revision, run.revision);
  if (run.main) assert.equal(plan.triggerBase, env.CG_BASE, 'Main push must be fast-forward');
  const lockDigest = createHash('sha256').update(readFileSync('package-lock.json')).digest('hex');
  return { ...plan, ...run, lockDigest, mode: run.main ? 'main' : 'verification', ...(run.main ? { snapshot } : {}) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const env = process.env;
  const plan = forRun(env, context(env).main ? await readSnapshot() : undefined);
  const targets = plan.targets.map((t) => t.id);
  mkdirSync('.ci', { recursive: true });
  writeFileSync('.ci/apps.json', JSON.stringify(plan, null, 2) + '\n');
  appendFileSync(env.GITHUB_OUTPUT, `targets=${JSON.stringify(targets)}\nfull=${plan.full}\n`);
  console.log({ mode: plan.mode, revision: plan.revision, full: plan.full, targets });
}
