// SPDX-License-Identifier: GPL-3.0-or-later
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
export default defineConfig({ root, cacheDir: fileURLToPath(new URL('./artifacts/vitest-cache', import.meta.url)),
  test: { root, include: ['packages/ra2-native/tests/nativeModPlan*.test.ts', 'packages/ra2-native/tests/session.test.ts'], pool: 'forks', maxWorkers: 1, minWorkers: 1 } });
