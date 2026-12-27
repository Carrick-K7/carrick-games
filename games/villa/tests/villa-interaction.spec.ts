import { test, devices } from '@playwright/test';
import { checkTouch, touchTitle } from './villaTouchChecks';
import { registerVillaInteractionTests } from './villaInteractionCases';

test.use({ ...devices['iPhone 13'], browserName: 'chromium', defaultBrowserType: 'chromium' });

test.describe('villa native interaction / chromium', () => {
  registerVillaInteractionTests({ title: touchTitle, check: checkTouch });
});
