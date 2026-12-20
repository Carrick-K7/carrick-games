// Verification only. No publishing credentials, remote writes, or v1 release-plan artifacts.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { auditApp } from './application-build.mjs';
import { target } from './targets.mjs';
import { strict as assert } from 'node:assert';

const app = target(process.argv[2]);
const receiptFile = `.ci/${app.id}.receipt.json`;
// Never leave a stale receipt behind when local verification fails.
rmSync(receiptFile, { force: true });
const bytes = readFileSync('.ci/apps.json');
const plan = JSON.parse(bytes);
assert.equal(plan.schema, 3);
assert.equal(plan.targets.filter((t) => t.id === app.id).length, 1, 'Missing or duplicate target');
if (process.env.GITHUB_ACTIONS) {
  const { forRun } = await import('./ci-apps.mjs');
  assert.deepEqual(plan, forRun(process.env, plan.snapshot));
  assert.equal(process.env.CG_FULL_RENDER, '1');
}
const selected = plan.targets.find((t) => t.id === app.id);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
function checkCheckout() {
  assert.equal(git('rev-parse', 'HEAD'), plan.revision);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(process.env.GITHUB_SHA ?? plan.revision, plan.revision);
  assert.deepEqual(readFileSync('.ci/apps.json'), bytes);
  assert.equal(app.pkg.version, selected.version);
  assert(!selected.error, selected.error);
}
checkCheckout();
execFileSync(process.execPath, ['scripts/apps.mjs', 'verify', app.id], { stdio: 'inherit' });
checkCheckout();
const identity = await auditApp(app, plan.revision);
const receipt = {
  ...identity,
  protocol: 3,
  generation: selected.generation,
  baseline: selected.baseline,
  mode: plan.mode,
  planDigest: createHash('sha256').update(bytes).digest('hex'),
  run: process.env.GITHUB_RUN_ID ?? null,
  attempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
};
writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n');
