import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installerOnly } from '../../scripts/affected.mjs';
import { planOutputs } from '../../scripts/ci.mjs';

const read = path => readFileSync(new URL(`../../.github/${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const workflow = read('workflows/deploy.yml');
const cells = read('workflows/verify-target.yml');
const nightly = read('workflows/map-audit-nightly.yml');
const browsers = read('actions/browsers/action.yml');
const evidence = read('actions/failure-evidence/action.yml');
function jobs(yaml) {
  const body = yaml.split('\njobs:\n')[1];
  const starts = [...body.matchAll(/^  ([a-z][a-z0-9_-]*):$/gm)];
  return Object.fromEntries(starts.map((match, i) => [match[1], body.slice(match.index, starts[i + 1]?.index)]));
}

test('only direct installer modifications qualify for the engine proof', () => {
  const path = '.github/actions/browsers/action.yml';
  assert(installerOnly([path], [`M\t${path}`]));
  for (const status of ['D', 'R', 'A']) assert(!installerOnly([path], [`${status}\t${path}`]));
  assert(!installerOnly([path, 'scripts/ci.mjs'], [`M\t${path}`]));
  assert(!installerOnly([], []));
  const { installer } = jobs(workflow);
  assert.match(installer, /webkit: \['false', 'true'\]/);
  assert.match(installer, /webkit: \$\{\{ matrix\.webkit \}\}/);
  assert.match(installer, /engine\.launch\(\)/);
});

test('a docs-only plan stays empty; auxiliary checks and pending releases are independent', () => {
  const docs = { targets: [], full: false, bootstrap: false };
  assert.equal(planOutputs(docs).targets, 'false');
  assert.equal(planOutputs(docs).shared, 'false');
  const plan = { ...docs, dataChecks: ['tests/unit/workspace-inventory.test.ts'], installer: true };
  assert.equal(planOutputs(plan).shared, 'true');
  assert.equal(planOutputs(plan).installer, 'true');
  plan.targets.push({ id: 'snake', publish: true });
  const selection = planOutputs(plan);
  assert.equal(selection.targets, 'true');
  assert.equal(selection.pinned, 'false');
  assert.deepEqual(JSON.parse(selection.matrix).include, [{ id: 'snake', parallel: false }]);
});

test('shared verification owns the source suite once, not once per pinned target', () => {
  const profile = { id: 'snake', reasons: ['trigger:profile:snake'] };
  assert.equal(planOutputs({ targets: [profile], full: false }).shared, 'true');
  assert.equal(planOutputs({ targets: [profile], full: true }).shared, 'false');
  const targets = [{ id: 'villa' }, { id: 'snake' }, { id: 'shell' }];
  const scoped = planOutputs({ targets, full: false });
  assert.equal(scoped.shared, 'true');
  assert.equal(scoped.pinned, 'true');
  assert(JSON.parse(scoped.matrix).include.find(t => t.id === 'villa').parallel);
  const full = planOutputs({ targets, full: true });
  assert.equal(full.shared, 'false');
  assert(JSON.parse(full.matrix).include.every(t => !t.parallel));
  const bootstrap = planOutputs({ targets, full: true, bootstrap: true });
  assert.equal(bootstrap.pinned, 'false');
  assert.equal(bootstrap.shell, 'true');
  assert.deepEqual(JSON.parse(bootstrap.matrix).include.map(t => t.id), ['villa', 'snake']);
});

test('application verification is read-only and only bootstrap orders shell after game seeds', () => {
  const app = jobs(workflow), target = jobs(cells);
  assert.match(workflow, /push:\s+branches: \[main\]/);
  assert.match(workflow, /pull_request:\s+branches: \[main\]/);
  assert.match(cells, /on:\s+workflow_call:/);
  for (const file of [workflow, cells]) {
    assert.doesNotMatch(file, /workflow_dispatch|DEPLOY_|SSH_KEY|contents: write|continue-on-error|--update-snapshots|--retries|^concurrency:/m);
    assert.match(file, /fail-fast: false/);
  }
  assert.match(app.plan, /node --test tests\/release\/\*\.test\.mjs/);
  assert.match(app.plan, /name: release-plan\s+path: \.ci\/plan\.json/);
  assert.match(app.targets, /needs\.common\.result == 'success'/);
  assert.match(app.targets, /needs\.pinned\.result == 'success'/);
  assert.match(app.targets, /cancel-in-progress: false/);
  assert.match(app['bootstrap-shell'], /needs\.targets\.result == 'success'/);
  assert.match(target.browser, /needs: prepare/);
  assert.match(target.account, /needs\.browser\.result == 'success'/);
  assert.doesNotMatch(target.account, /name: store-/);
  assert.match(target.prepare, /cell-checks/);
  assert.match(target.checks, /cell-checks/);
  for (const stage of [target.prepare, target.browser]) {
    assert.match(stage, /cell-tests/);
    assert.match(stage, /if: failure\(\)\s+uses: \.\/\.github\/actions\/failure-evidence/);
  }
  assert.match(evidence, /test-results\//);
});

test('all browser jobs run on supported Ubuntu with bounded work and failure evidence headroom', () => {
  assert.match(browsers, /install --with-deps/);
  assert.match(browsers, /disable-microsoft-apt-source/);
  assert.match(browsers, /engines\+=\(webkit\)/);
  let count = 0;
  for (const yaml of [workflow, cells, nightly]) {
    assert.doesNotMatch(yaml, /PLAYWRIGHT_HOST_PLATFORM_OVERRIDE/);
    for (const [name, body] of Object.entries(jobs(yaml))) {
      if (!body.includes('runs-on:') || (yaml === nightly && !body.includes('actions/browsers'))) continue;
      const minutes = Number(body.match(/^    timeout-minutes: (\d+)$/m)?.[1]);
      const work = [...body.matchAll(/timeout -k 10 (\d+) /g)].reduce((n, match) => n + Number(match[1]), 0);
      const install = Number(body.match(/uses: \.\/\.github\/actions\/browsers\s+timeout-minutes: (\d+)/)?.[1] ?? 0);
      if (body.includes('actions/browsers')) {
        count++;
        assert(install > 0);
        assert.match(body, /^    runs-on: ubuntu-24\.04$/m, name);
      }
      assert(work + 60 * install + 120 < 60 * minutes, `${name}: step bounds must fit inside the job`);
    }
  }
  assert(count >= 4);
});
