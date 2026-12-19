import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ids } from '../../scripts/targets.mjs';
import { context, readSnapshot, validateState } from '../../scripts/ci-apps.mjs';

const env = {
  GITHUB_RUN_ID: '4', GITHUB_RUN_ATTEMPT: '2', GITHUB_SHA: 'a'.repeat(40), CG_BASE: 'c'.repeat(40),
  GITHUB_REPOSITORY: 'Carrick-K7/carrick-games', GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main',
};
const initial = (id) => ({
  schema: 2, id, initial: true, generation: 0, handledRevision: null, handledVersion: null, active: null, previous: null,
});
test('only the exact main push can request a publishable plan', () => {
  assert.ok(context(env).main);
  for (const event of ['pull_request', 'workflow_dispatch'])
    assert.ok(!context({ ...env, GITHUB_EVENT_NAME: event }).main);
  assert.ok(!context({ ...env, GITHUB_REF: 'refs/heads/codex/release/test' }).main);
  for (const bad of [{ GITHUB_REPOSITORY: 'other' }, { GITHUB_SHA: 'a' }, { GITHUB_RUN_ATTEMPT: '0' },
    { GITHUB_EVENT_NAME: 'schedule' }, { CG_BASE: '0'.repeat(40) }, { CG_BASE: 'HEAD^' }])
    assert.throws(() => context({ ...env, ...bad }));
});
test('full, explicit, per-app state constrains initial publication and rollback', async () => {
  const requests = [];
  const state = await readSnapshot(async (url, options) => {
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers['cache-control'], 'no-cache');
    const id = /^https:\/\/games\.carrick7\.com\/release-state\/([a-z]+)\.json$/.exec(url)[1];
    requests.push(id);
    return Response.json(initial(id));
  });
  assert.deepEqual(requests, ids);
  assert.deepEqual(Object.keys(state.apps), ids);
  for (const bad of [{ id: 'fps' }, { generation: 1 }, { active: {} }, { delisted: false }, { handledVersion: '1.0.0' }])
    assert.throws(() => validateState('portal', { ...initial('portal'), ...bad }));
  for (const result of [new Response('unavailable', { status: 404 }), new Response('<html/>'), Response.json({})])
    await assert.rejects(readSnapshot(async () => result.clone()));
  const revision = 'c'.repeat(40);
  const active = {
    schema: 2, id: 'utopia', version: '1.1.0-dev', revision, updated: '2026-12-19',
    base: '/utopia/releases/1.1.0-dev/' + revision + '/', digest: 'e'.repeat(64),
  };
  const row = { ...initial('utopia'), initial: false, generation: 3, handledRevision: env.GITHUB_SHA, handledVersion: '1.1.0', active };
  assert.equal(validateState('utopia', row), row);
  const reverted = { ...row, active: null, previous: active, reverted: true };
  assert.equal(validateState('utopia', reverted), reverted);
  assert.throws(() => validateState('utopia', { ...reverted, previous: null }));
  for (const bad of [{ id: 'portal' }, { revision: 'bad' }, { base: '/utopia/' }, { digest: 'short' }])
    assert.throws(() => validateState('utopia', { ...row, active: { ...active, ...bad } }));
});
test('attempt-specific artifacts, isolated checks and read-only CI stay in the primary workflow', () => {
  const flow = readFileSync('.github/workflows/deploy.yml', 'utf8');
  for (const key of ['contents: read', 'fail-fast: false', 'cancel-in-progress: false', 'npm run test:release',
    'node scripts/ci-apps.mjs', 'app-plan-${{ github.run_attempt }}', 'app-check-${{ matrix.app }}-${{ github.run_attempt }}',
    'node scripts/verify-app.mjs', 'npm run test:integration', "CG_FULL_RENDER: '1'"]) assert.ok(flow.includes(key), key);
  assert.doesNotMatch(flow, /secrets\.|contents: write|continue-on-error|allow-failure|ssh |--grep/);
});
