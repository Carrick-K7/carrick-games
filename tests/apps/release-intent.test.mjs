import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { releaseIntent, validateIntent } from '../../scripts/release-intent.mjs';
import { ids } from '../../scripts/targets.mjs';

const repo = 'Carrick-K7/carrick-games';
const [start, gate, first, second, docs, third] = [...'abcdef'].map((c) => c.repeat(40));
const check = (a, b) => assert.ok(a <= b, 'Not an ancestor');
const policy = [
  '.github/workflows/deploy.yml', 'scripts/affected.mjs', 'scripts/ci-apps.mjs',
  'scripts/files.mjs', 'scripts/plan.mjs', 'scripts/release-intent.mjs', 'scripts/targets.mjs',
];
const tree = (sha, files) => {
  assert.deepEqual(files, policy);
  return files.map((path) => '100644 blob ' + gate + '\t' + path + '\0').join('');
};
function plan(triggerBase, revision, targets = ids) {
  return {
    schema: 3, main: true, mode: 'main', event: 'push', ref: 'refs/heads/main', repository: repo,
    run: '42', attempt: '2', triggerBase, revision, full: targets === ids, targets: targets.map((id) => ({ id })),
  };
}

function archive(contents, names = ['apps.json']) {
  const script = `
import io, sys, zipfile
raw = sys.stdin.buffer.read()
out = io.BytesIO()
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for name in sys.argv[1:]:
        z.writestr(name, raw)
sys.stdout.buffer.write(out.getvalue())
`;
  return execFileSync('python3', ['-I', '-B', '-c', script, ...names], { input: contents });
}

// Only the plan job has to pass. Other jobs can be running or failed.
function source(previous, bytes = archive(JSON.stringify(previous))) {
  const run = {
    id: 42, run_number: 22, run_attempt: 2, path: '.github/workflows/deploy.yml', workflow_id: 259413353,
    head_branch: 'main', event: 'push', head_sha: previous.revision, status: 'completed', conclusion: 'failure',
    repository: { full_name: repo }, head_repository: { full_name: repo },
  };
  const job = { run_id: 42, run_attempt: 2, head_sha: previous.revision,
    name: 'plan', status: 'completed', conclusion: 'success' };
  const item = {
    id: 98, expired: false, name: 'app-plan-2', workflow_run: { id: 42, head_sha: previous.revision },
    size_in_bytes: bytes.length, digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'),
  };
  const runs = { total_count: 1, workflow_runs: [run] };
  const artifacts = { total_count: 2, artifacts: [{ ...item, name: 'app-plan-1' }, item] };
  function api(path, binary = false) {
    if (path === 'actions/workflows/259413353/runs?branch=main&event=push&head_sha=' + previous.revision + '&per_page=100')
      return runs;
    if (path === 'actions/runs/42/attempts/' + run.run_attempt + '/jobs?per_page=100')
      return { total_count: 1, jobs: [job] };
    if (path === 'actions/runs/42/artifacts?per_page=100') return artifacts;
    assert.equal(path, 'actions/artifacts/98/zip');
    assert.equal(binary, true);
    return bytes;
  }
  return { run, runs, job, item, artifacts, api, check, tree, wait: () => assert.fail('Unexpected retry') };
}

const all = (sha) => Object.fromEntries(ids.map((id) => [id, sha]));
const anchor = { ...plan(start, gate), intent: { schema: 1, revision: gate, gate, apps: all(gate) } };
const change = plan(gate, first, ['fps']);

test('only a complete main push establishes a fresh gate without fetching an older run', async () => {
  const local = { api: () => assert.fail('Unexpected API'), check };
  assert.deepEqual(await releaseIntent(plan(start, gate), local), anchor.intent);
  for (const bad of [
    { main: false }, { mode: 'verification' }, { event: 'pull_request' }, { ref: 'refs/heads/other' },
    { repository: 'fork' }, { targets: [] }, { targets: [...anchor.targets, { id: 'fps' }] },
    { revision: start }, { revision: '0'.repeat(40) }, { triggerBase: third },
  ]) await assert.rejects(releaseIntent({ ...anchor, ...bad }, local), assert.AssertionError);
});

test('complete intent carries the latest per-app push through failures, siblings and docs', async () => {
  let previous = anchor;
  for (const [next, expected] of [
    [change, { fps: first }],
    [plan(first, second, ['villa', 'poker']), { fps: first, villa: second, poker: second }],
    [plan(second, docs, []), { fps: first, villa: second, poker: second }],
    [plan(docs, third, ['fps']), { fps: third, villa: second, poker: second }],
  ]) {
    const intent = await releaseIntent(next, source(previous));
    assert.deepEqual(intent, { schema: 1, revision: next.revision, gate, apps: { ...all(gate), ...expected } });
    previous = { ...next, intent };
  }
  assert.equal(anchor.intent.apps.fps, gate);
  for (const bad of [
    { gate: third }, { gate: start, apps: { ...previous.intent.apps, fps: gate } },
    { apps: { ...previous.intent.apps, extra: gate } }, { apps: { ...previous.intent.apps, villa: start } },
    { apps: { ...previous.intent.apps, villa: third } }, { apps: {} }, { revision: docs }, { schema: 2 },
  ]) assert.throws(() => validateIntent({ ...previous, intent: { ...previous.intent, ...bad } }, check, tree));
});

test('parallel pushes wait only for the previous successful plan and recheck its latest attempt', async () => {
  const fixture = source(anchor);
  fixture.run.status = 'in_progress';
  fixture.job.status = 'in_progress';
  const rerun = source({ ...anchor, attempt: '3' });
  rerun.run.run_attempt = rerun.job.run_attempt = 3;
  rerun.item.name = 'app-plan-3';
  let waits = 0;
  let changed = false;
  const api = (path, binary) => {
    if (waits === 0) return { total_count: 0, workflow_runs: [] };
    if ((waits === 2 && changed) || waits >= 4) return rerun.api(path, binary);
    const result = fixture.api(path, binary);
    if (binary && waits === 2) changed = true;
    // One stale run listing follows a newer one.
    if (waits === 3) assert.ok(path.startsWith('actions/workflows/'));
    return structuredClone(result);
  };
  const wait = () => {
    waits++;
    if (waits === 2) fixture.job.status = 'completed';
  };
  assert.equal((await releaseIntent(change, { api, check, tree, wait })).apps.fps, first);
  assert.equal(waits, 4);
  await assert.rejects(releaseIntent(change, {
    api: () => ({ total_count: 0, workflow_runs: [] }), check, tree, wait: () => {},
  }), /unavailable/);
});

test('a restored workflow cannot inherit an intent generated by different policy', async () => {
  const fixture = source(anchor);
  const clean = tree(first, policy);
  for (const path of policy) {
    const fromOtherPolicy = (sha) => sha === gate ? clean.replace(gate + '\t' + path, first + '\t' + path) : clean;
    await assert.rejects(releaseIntent(change, { ...fixture, tree: fromOtherPolicy }), /policy mismatch/);
    // Neither a missing file at both endpoints nor a substituted symlink is executable policy.
    const entry = '100644 blob ' + gate + '\t' + path + '\0';
    for (const replacement of ['', entry.replace('100644', '120000')]) {
      await assert.rejects(releaseIntent(change, { ...fixture, tree: () => clean.replace(entry, replacement) }),
        /Incomplete release policy/);
    }
  }
  const intent = await releaseIntent(change, fixture);
  const previous = { ...change, intent };
  const changedBeforePrevious = (sha) => sha === gate ? clean.replace(gate, docs) : clean;
  await assert.rejects(releaseIntent(plan(first, second, []), {
    ...source(previous), tree: changedBeforePrevious,
  }), /policy mismatch/);
  // A full plan consumes no earlier policy, including when recovering from a bad one.
  assert.equal((await releaseIntent(plan(gate, first), { ...fixture, tree: changedBeforePrevious })).gate, first);
});

test('pending uploads and transient reads share one retry budget, invalid responses are terminal', async () => {
  const fixture = source(anchor);
  let waits = 0;
  const wait = (ms) => { assert.ok(ms > 0 && ms <= 5000); waits++; };
  const api = (path, binary, timeout) => {
    assert.ok(timeout > 0 && timeout <= 20000);
    if (waits === 0) throw Object.assign(Error('busy'), { status: 503 });
    if (waits === 1) return { total_count: 0, workflow_runs: [] };
    if (waits === 2 && binary) throw Object.assign(Error('interrupted'), { code: 'ECONNRESET' });
    return fixture.api(path, binary);
  };
  assert.equal((await releaseIntent(change, { ...fixture, api, wait })).apps.fps, first);
  assert.equal(waits, 3);
  waits = 0;
  const down = () => { throw Object.assign(Error('throttled'), { status: 429 }); };
  await assert.rejects(releaseIntent(change, { ...fixture, api: down, wait }), /throttled/);
  assert.equal(waits, 3);
  waits = 0;
  const intermittent = () => waits % 2 ? down() : { total_count: 0, workflow_runs: [] };
  await assert.rejects(releaseIntent(change, { ...fixture, api: intermittent, wait }), /throttled/);
  assert.equal(waits, 7);
  // A breach of the overall pending limit does not start a new timeout window.
  waits = 0;
  const pending = () => {
    if (waits === 30) down();
    return { total_count: 0, workflow_runs: [] };
  };
  await assert.rejects(releaseIntent(change, { ...fixture, api: pending, wait }), /unavailable/);
  assert.equal(waits, 36);
  waits = 0;
  for (const error of [new SyntaxError(), Object.assign(Error('forbidden'), { status: 403 })]) {
    await assert.rejects(releaseIntent(change, { ...fixture, api: () => { throw error; }, wait }), error);
  }
  assert.equal(waits, 0);
});

test('expired, foreign, incomplete, ambiguous or corrupt evidence never initializes a new state', async () => {
  const bytes = archive(JSON.stringify(anchor));
  for (const [object, fields] of [
    ['runs', { total_count: 2 }], ['run', { head_sha: start }], ['run', { path: 'another.yml' }],
    ['run', { workflow_id: 12 }], ['run', { event: 'workflow_dispatch' }], ['run', { head_branch: 'dev' }],
    ['run', { head_repository: { full_name: 'fork' } }], ['job', { conclusion: 'failure' }],
    ['job', { run_attempt: 1 }], ['item', { expired: true }], ['item', { name: 'app-plan-1' }],
    ['item', { size_in_bytes: 4194305 }], ['item', { workflow_run: { id: 12, head_sha: gate } }],
    ['item', { digest: 'sha256:' + '1'.repeat(64) }], ['artifacts', { total_count: 3 }],
  ]) {
    const fixture = source(anchor, bytes);
    Object.assign(fixture[object], fields);
    await assert.rejects(releaseIntent(change, fixture), assert.AssertionError);
  }
  const duplicate = source(anchor, bytes);
  duplicate.artifacts.artifacts[0].name = 'app-plan-2';
  await assert.rejects(releaseIntent(change, duplicate), /ambiguous/);
  for (const raw of [
    archive('{}', ['apps.json', 'extra']), archive('{}', ['../apps.json']), archive('{"a":1,"a":2}'),
    archive(JSON.stringify({ ...anchor, run: '9' })), archive(JSON.stringify({ ...anchor, attempt: '1' })),
    archive(JSON.stringify({ ...anchor, intent: null })), archive(' '.repeat(4194305)),
  ]) await assert.rejects(releaseIntent(change, source(anchor, raw)));
});
