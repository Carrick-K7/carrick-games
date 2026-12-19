import { defineConfig } from 'vitest/config';
import { ids, workspacePath } from './scripts/targets.mjs';

const selected = process.env.CG_APPS?.split(',') ?? ids;
export default defineConfig({
  test: {
    include: [
      ...selected.map((id: string) => workspacePath(id) + '/tests/**/*.test.ts'),
      'packages/*/tests/**/*.test.ts',
      'tests/unit/controlGuide.test.ts',
      'tests/unit/viewport-contract.test.ts',
      'tests/unit/workspace-boundaries.test.ts',
    ],
  },
});
