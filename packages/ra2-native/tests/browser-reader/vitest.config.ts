// SPDX-License-Identifier: GPL-3.0-or-later
// Scoped test configuration; no application/runtime/catalog or unrelated fixtures.
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
export default defineConfig({
  root,
  cacheDir: '/root/projects/red-homestead-native-reference/browser-mix-prototype/graduation/vitest-cache',
  test: { root, include: ['packages/ra2-native/tests/nativeMix*.test.ts'],
    pool: 'forks', maxWorkers: 1, minWorkers: 1 },
});
