// Pure local rehearsal of the future publisher's per-target compare-and-swap.
// Evidence and the independently rebuilt descriptor must come from trusted sources.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { compareSemver } from './affected.mjs';

export function promote(state, plan, evidence, rebuilt, policy) {
  // Only the trusted verifier provides these fields. No receipt can attest to its own run.
  assert.equal(plan.schema, 3);
  assert.equal(evidence.protocol, 3);
  assert.equal(evidence.mode, plan.mode);
  assert.equal(
    evidence.planDigest,
    createHash('sha256')
      .update(JSON.stringify(plan, null, 2) + '\n')
      .digest('hex'),
  );
  assert.equal(policy.repository, 'Carrick-K7/carrick-games');
  assert.equal(evidence.repository, policy.repository);
  assert(policy.workflow && policy.workflow === evidence.workflow);
  assert(Number.isSafeInteger(policy.now) && Number.isSafeInteger(evidence.expires) && policy.now < evidence.expires);
  assert.equal(policy.head, plan.revision);
  assert.equal(policy.latestRun, evidence.run);
  assert.equal(policy.latestAttempt, evidence.attempt);
  const { id, revision, version, digest } = rebuilt;
  const item = plan.targets.find((t) => t.id === id);
  const current = state[id];
  assert.equal(plan.targets.filter((t) => t.id === id).length, 1);
  assert.equal(rebuilt.schema, 2);
  assert.equal(rebuilt.base, (id === 'portal' ? '/' : '/' + id + '/') + 'releases/' + version + '/' + revision + '/');
  assert.equal(evidence.base, rebuilt.base);
  assert.equal(plan.mode, 'rehearsal');
  assert(item?.runtime && !item.error && current && !Object.hasOwn(current, 'delisted'));
  assert(Number.isSafeInteger(current.generation) && current.generation >= 0);
  assert.equal(current.generation, item.generation);
  assert.equal(current.handledRevision, item.baseline);
  assert.equal(item.version, version);
  assert(/^[a-f0-9]{40}$/.test(revision) && /^[a-f0-9]{64}$/.test(digest));
  assert.equal(plan.revision, revision);
  assert.equal(evidence.head, revision);
  assert.equal(evidence.event, 'push');
  assert.equal(evidence.ref, 'refs/heads/main');
  assert.equal(evidence.requiredChecks, 'success');
  assert.equal(evidence.targetConclusion, 'success');
  assert.equal(evidence.id, id);
  assert.equal(evidence.revision, revision);
  assert.equal(evidence.version, version);
  assert.equal(evidence.digest, digest);
  assert.equal(evidence.generation, current.generation);
  assert.equal(evidence.baseline, current.handledRevision);
  assert(/^[1-9]\d*$/.test(evidence.run) && /^[1-9]\d*$/.test(evidence.attempt));
  if (current.handledVersion !== null) assert(compareSemver(version, current.handledVersion) > 0);
  else assert(current.initial === true && current.generation === 0);
  return {
    ...state,
    [id]: {
      active: rebuilt,
      previous: current.active ?? null,
      generation: current.generation + 1,
      handledRevision: revision,
      handledVersion: version,
    },
  };
}

export function rollback(state, id, generation, verifiedPrevious) {
  const current = state[id];
  assert(current?.previous && current.active && !Object.hasOwn(current, 'delisted'));
  assert.equal(current.generation, generation);
  assert.equal(verifiedPrevious.id, id);
  assert.deepEqual(current.previous, verifiedPrevious);
  return {
    ...state,
    [id]: { ...current, active: current.previous, previous: current.active, generation: generation + 1 },
  };
}
