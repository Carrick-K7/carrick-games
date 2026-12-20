#!/usr/bin/env node
// Developer feedback only. A local run cannot issue a release receipt.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { auditApp } from '../../../scripts/application-build.mjs';
import { target } from '../../../scripts/targets.mjs';

const [suite, option, ...extra] = process.argv.slice(2);
const listing = option === '--list';
if (!['core', 'outdoor', 'required', 'local', 'full'].includes(suite) ||
    (option !== undefined && !listing) || extra.length) {
  console.error('Usage: node games/villa/tests/check-browser.mjs core|outdoor|required|local|full [--list]');
  process.exit(2);
}
if (process.env.VILLA_MODULE_URL || process.env.CI || process.env.GITHUB_ACTIONS ||
    process.env.GITHUB_SHA || process.env.CG_TEST_CATALOG || process.env.CG_INTEGRATION === '1') {
  throw Error('Local feedback requires the built Villa without CI, integration or module overrides');
}
const root = fileURLToPath(new URL('../../../', import.meta.url));
const config = 'games/villa/tests/playwright.local.config.ts';
const args = [
  'node_modules/@playwright/test/cli.js', 'test', '--config', config,
  '--output', 'games/villa/test-results/feedback/' + suite,
];
const app = target('villa');
let before;
if (listing) {
  args.push('--list', '--reporter=json');
} else {
  before = await auditApp(app).catch(cause => {
    throw Error('Run npm run build -- villa for this checkout first', { cause });
  });
  console.error(`Testing built Villa ${before.version} ${before.revision} (${suite})`);
  args.unshift('tests/with-browser-lock.mjs', process.execPath);
}
const result = spawnSync(process.execPath, args, {
  cwd: root, encoding: 'utf8', stdio: listing ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  env: {
    ...process.env, CG_APPS: 'villa', CG_CANVAS: 'villa', GAME_ID: 'villa', CG_FULL_RENDER: '1',
    VILLA_SUITE: suite, VILLA_LOCAL_FEEDBACK: ['core', 'outdoor'].includes(suite) ? suite : 'full',
    NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1',
  },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
if (before && !process.exitCode && (await auditApp(app)).digest !== before.digest) {
  throw Error('Tested Villa build changed during local verification');
}
if (listing && !process.exitCode) {
  const rows = [];
  function visit(group, path = []) {
    const names = [...path, group.title];
    for (const spec of group.specs ?? []) for (const test of spec.tests) {
      rows.push({ name: [...names, spec.title].join(' › '), run: test.expectedStatus === 'passed' });
    }
    for (const child of group.suites ?? []) visit(child, names);
  }
  for (const group of JSON.parse(result.stdout).suites) visit(group);
  const included = rows.filter(row => row.run);
  console.log(included.map(row => row.name).join('\n'));
  console.log(`${suite}: ${included.length} selected of ${rows.length} registered.`);
}
