// Verification only. No publishing credentials, remote writes, or v1 release-plan artifacts.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { auditApp } from './application-build.mjs';
import { archiveForRun } from './release-archive.mjs';
import { ids, output, target } from './targets.mjs';
import { strict as assert } from 'node:assert';

async function verifyMedia(names) {
  assert.ok(names.length && names.every(name => name !== 'portal' && ids.includes(name)));
  const app = target('portal');
  execFileSync(process.execPath, ['scripts/apps.mjs', 'build', app.id], { stdio: 'inherit' });
  const before = await auditApp(app);
  execFileSync(process.execPath, [
    'tests/with-browser-lock.mjs', process.execPath, 'scripts/apps.mjs', 'browser', app.id,
  ], {
    stdio: 'inherit',
    env: { ...process.env, CG_INTEGRATION: '0', CG_PORTAL_MEDIA: names.join(',') },
  });
  assert.equal((await auditApp(app)).digest, before.digest, 'Tested media build changed');
}

// Local preview cannot issue an application receipt.
if (process.argv[2] === '--local-media') {
  assert.ok(!process.env.GITHUB_ACTIONS);
  await verifyMedia(process.argv.slice(3));
  process.exit(0);
}

const app = target(process.argv[2]);
const receiptFile = `.ci/${app.id}.receipt.json`;
const archiveFile = `.ci/${app.id}.tar`;
// A failed or verification-only job must not expose an old package.
rmSync(receiptFile, { force: true });
rmSync(archiveFile, { force: true });
const bytes = readFileSync('.ci/apps.json');
const plan = JSON.parse(bytes);
assert.equal(plan.schema, 3);
assert.equal(plan.targets.filter((t) => t.id === app.id).length, 1, 'Missing or duplicate target');
if (process.env.GITHUB_ACTIONS) {
  const { forRun } = await import('./ci-apps.mjs');
  const expected = forRun(process.env, plan.snapshot);
  if (plan.main) {
    const { intent, ...core } = plan;
    assert.deepEqual(core, expected);
    assert.ok(intent, 'Missing release intent');
    const { validateIntent } = await import('./release-intent.mjs');
    await validateIntent(plan);
  } else assert.deepEqual(plan, expected);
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
if (plan.media) {
  assert.ok(plan.main && !plan.full && app.id === 'portal' && plan.targets.length === 1 && selected.runtime);
  await verifyMedia(plan.media);
} else {
  execFileSync(process.execPath, ['scripts/apps.mjs', 'verify', app.id], {
    stdio: 'inherit', env: { ...process.env, CG_PORTAL_MEDIA: '' },
  });
}
checkCheckout();
const identity = await auditApp(app, plan.revision);
const archive = await archiveForRun(process.env, plan, identity, output, archiveFile);
const receipt = {
  ...identity,
  ...archive,
  protocol: 3,
  generation: selected.generation,
  baseline: selected.baseline,
  mode: plan.mode,
  planDigest: createHash('sha256').update(bytes).digest('hex'),
  run: process.env.GITHUB_RUN_ID ?? null,
  attempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
};
writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n');
