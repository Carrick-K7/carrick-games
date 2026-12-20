import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import base from '../../../playwright.config';

// This config is used only by check-browser.mjs. The standard verification
// config discovers every *.spec.ts, including the public standalone contract.
const root = fileURLToPath(new URL('../../../', import.meta.url));
const suite = process.env.VILLA_SUITE;
if (process.env.CG_APPS !== 'villa' || !suite || !base.webServer || Array.isArray(base.webServer)) {
  throw Error('Use node games/villa/tests/check-browser.mjs from the workspace root');
}
const required = [base.testMatch!].flat();
const local = ['games/villa/tests/**/*.local.ts'];

export default defineConfig({
  ...base,
  testDir: root,
  testMatch: suite === 'local' ? local : suite === 'required' ? required : [...required, ...local],
  webServer: {
    cwd: root,
    command: base.webServer.command,
    // The repo preview binds its own strict port. Probing the idle port before
    // launch can stall on WSL, so wait for the server's actual listen event.
    wait: { stdout: /Serving http:\/\/127\.0\.0\.1:\d+\/villa\// },
  },
});
