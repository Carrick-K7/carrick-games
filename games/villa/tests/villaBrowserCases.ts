import { test } from '@playwright/test';
import { resolve } from 'node:path';
import { isVillaWorkflow } from './villaBrowserPolicy.mjs';

const env = process.env;
function coverage() {
  if (env.VILLA_MODULE_URL && (env.CI || env.GITHUB_SHA || env.CG_TEST_CATALOG || env.VILLA_LOCAL_FEEDBACK)) {
    throw Error('Pinned/feedback tests must import the built Villa, not a module override');
  }
  if (env.GAME_ID !== 'villa' || env.VILLA_FULL_REGRESSION === '1') return 'full';
  if (env.VILLA_LOCAL_FEEDBACK && !env.CI && !env.GITHUB_SHA && !env.GITHUB_ACTIONS && !env.CG_TEST_CATALOG) {
    if (!['core', 'outdoor', 'full'].includes(env.VILLA_LOCAL_FEEDBACK)) throw Error('Unrecognised Villa feedback tier');
    return env.VILLA_LOCAL_FEEDBACK;
  }
  // Only the canonical, verified preview can use the scope proven during preparation.
  if (isVillaWorkflow(env) && env.CG_TEST_CATALOG === resolve('dist/games/index.json') &&
      env.GITHUB_RUN_ATTEMPT === '1' && env.CG_VILLA_REVISION === env.GITHUB_SHA && env.GITHUB_SHA &&
      (env.CG_VILLA_TIER === 'core' || env.CG_VILLA_TIER === 'outdoor')) return env.CG_VILLA_TIER;
  return 'full';
}
const tier = coverage();
export const lateVillaWebKit = env.VILLA_FULL_REGRESSION === '1' || env.CG_LATE_WEBKIT === '1' || env.GITHUB_JOB === 'common';
// Native declarations preserve locators and fixtures. Unclassified tests always run.
export const villaCore = test;
export const villaOutdoor = tier === 'core' ? test.skip : test;
export const villaRegression = tier === 'full' ? test : test.skip;
