import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { promote, rollback } from '../../scripts/activation.mjs';

const id = 'reality',
  version = '2.3.0',
  revision = 'b'.repeat(40),
  baseline = 'a'.repeat(40);
const prior = {
  schema: 2,
  id,
  revision: baseline,
  version: '2.2.0',
  digest: 'c'.repeat(64),
  base: '/reality/releases/2.2.0/' + baseline + '/',
};
const state = {
  poker: { generation: 9 },
  reality: { generation: 4, active: prior, handledRevision: baseline, handledVersion: prior.version },
};
const candidate = {
  schema: 2,
  id,
  revision,
  version,
  digest: 'd'.repeat(64),
  base: '/reality/releases/' + version + '/' + revision + '/',
};
const plan = {
  schema: 3,
  mode: 'rehearsal',
  revision,
  targets: [
    { id, version, baseline, generation: 4, runtime: true },
    { id: 'poker', error: 'version did not increase', runtime: true },
  ],
};
const policy = {
  repository: 'Carrick-K7/carrick-games',
  workflow: 'trusted-fixture',
  head: revision,
  latestRun: '91',
  latestAttempt: '2',
  now: 100,
};
const digestOf = (plan) =>
  createHash('sha256')
    .update(JSON.stringify(plan, null, 2) + '\n')
    .digest('hex');
const receipt = {
  ...candidate,
  protocol: 3,
  generation: 4,
  baseline,
  mode: plan.mode,
  planDigest: digestOf(plan),
  head: revision,
  event: 'push',
  ref: 'refs/heads/main',
  requiredChecks: 'success',
  targetConclusion: 'success',
  run: '91',
  attempt: '2',
  repository: policy.repository,
  workflow: policy.workflow,
  expires: 115,
};

test('a passing target advances with a failed sibling, rollback never rewinds its handled source', () => {
  const promoted = promote(state, plan, receipt, candidate, policy);
  assert.deepEqual(promoted.reality.active, candidate);
  assert.equal(promoted.poker, state.poker);
  assert.equal(state.reality.active, prior);
  assert.throws(() => promote(promoted, plan, receipt, candidate, policy));
  assert.throws(() => rollback(promoted, id, 4, prior));
  assert.throws(() => rollback(promoted, id, 5, { ...prior, digest: candidate.digest }));
  const reverted = rollback(promoted, id, 5, prior);
  assert.deepEqual(reverted.reality.active, prior);
  assert.equal(reverted.reality.handledRevision, revision);
  assert.equal(reverted.reality.handledVersion, version);
  assert.equal(reverted.reality.generation, 6);
  assert.equal(reverted.poker, state.poker);
  assert.throws(() => promote(reverted, plan, receipt, candidate, policy));
});
test('commit, workflow, latest attempt, required checks, evidence and rebuilt bytes are independently fenced', () => {
  for (const [key, value] of Object.entries({
    event: 'pull_request',
    ref: 'refs/heads/staging',
    workflow: 'other',
    repository: 'other',
    run: '90',
    attempt: '1',
    expires: 100,
    head: baseline,
    requiredChecks: 'skipped',
    targetConclusion: 'failure',
    revision: baseline,
    digest: 'f'.repeat(64),
    base: '/',
    id: 'poker',
    version: '2.2.0',
    planDigest: 'x',
    mode: 'local',
    generation: 5,
    baseline: null,
  })) {
    assert.throws(() => promote(state, plan, { ...receipt, [key]: value }, candidate, policy), key);
  }
  assert.throws(() => promote(state, plan, receipt, candidate, { ...policy, head: baseline }));
  for (const patch of [
    { generation: 3 },
    { delisted: true },
    { delisted: false },
    { handledVersion: version },
    { handledRevision: null },
  ])
    assert.throws(() =>
      promote({ ...state, reality: { ...state.reality, ...patch } }, plan, receipt, candidate, policy),
    );
  for (const patch of [
    { mode: 'verification' },
    { mode: 'local' },
    { targets: [...plan.targets, plan.targets[0]] },
    { targets: [{ ...plan.targets[0], runtime: false }] },
  ]) {
    const tampered = { ...plan, ...patch };
    assert.throws(() =>
      promote(state, tampered, { ...receipt, mode: tampered.mode, planDigest: digestOf(tampered) }, candidate, policy),
    );
  }
});
test('an explicit first activation never invents a prior release', () => {
  const initial = { generation: 0, handledRevision: null, handledVersion: null, initial: true };
  const seed = { ...plan, targets: [{ id, version, generation: 0, baseline: null, runtime: true }] };
  const evidence = { ...receipt, baseline: null, generation: 0, planDigest: digestOf(seed) };
  const next = promote({ reality: initial }, seed, evidence, candidate, policy);
  assert.equal(next.reality.generation, 1);
  assert.throws(() => rollback(next, id, 1, prior));
  assert.throws(() => promote({ reality: { ...initial, initial: false } }, seed, evidence, candidate, policy));
});
