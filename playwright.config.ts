import { defineConfig, devices } from '@playwright/test';
import { ids, target } from './scripts/targets.mjs';

const selected = (process.env.CG_APPS?.split(',') ?? ids).map(target);
// The normal npm suites always run their entire selection. Only the portal
// media verifier invokes the browser runner with a computed media selection.
if (['verify', 'test:e2e', 'test:integration'].includes(process.env.npm_lifecycle_event ?? ''))
  delete process.env.CG_PORTAL_MEDIA;
const portalMedia = process.env.CG_APPS === 'portal' && process.env.CG_PORTAL_MEDIA;
const matches =
  process.env.CG_INTEGRATION === '1'
    ? ['tests/apps/integration.spec.ts']
    : portalMedia
      ? ['apps/portal/tests/media.spec.ts']
      : [...selected.map((app: { path: string }) => app.path + '/tests/**/*.spec.ts'), 'tests/apps/standalone.spec.ts'];

// The preview port is overridable so two checkouts on one machine can run their
// suites side by side. The server is never reused: a foreign listener on this
// port must fail the run loudly instead of silently serving another checkout.
const port = Number(process.env.CG_PREVIEW_PORT ?? 8080);
if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error('CG_PREVIEW_PORT must be a valid TCP port');

export default defineConfig({
  testDir: '.',
  testMatch: matches,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // One worker: the 3D cases rasterise through software GL, so sharding them
  // across CPUs makes every case slower and pushes them past their timeouts.
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    screenshot: 'only-on-failure',
    // Retries are disabled. Opt into the extra tracing cost for diagnostics only.
    trace: process.env.CG_TRACE === '1' ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer:
    process.env.CG_MANAGED_PREVIEW === '1'
      ? undefined
      : {
          // --strictPort keeps a busy port a startup failure rather than a silent move
          // to a port the tests are not pointed at.
          command: `node scripts/apps.mjs preview ${selected.length === 1 ? selected[0].id : ''} --port=${port}`,
          port,
          reuseExistingServer: false,
        },
});
