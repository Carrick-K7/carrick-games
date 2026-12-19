import { expect, it } from 'vitest';
import { parseGameMeta } from '@carrick/game-sdk/catalog';
import { renderGuideMode } from '../../../packages/game-page/src/ui/control-guide.js';
import metadata from '../game.json';

it('keeps Villa activity instructions in the built-in guide', () => {
  const villa = parseGameMeta(metadata);
  expect(renderGuideMode(villa.controls, false, 'keyboard')).toContain('Snooker practice');
  expect(renderGuideMode(villa.controls, true, 'touch')).toContain('斯诺克练习');
  expect(renderGuideMode(villa.controls, false, 'keyboard')).toContain('Toggle the shared controls guide');
  const villaKeys = [villa.controls, ...(villa.controls.sections ?? [])].flatMap((group) => group.keyboard ?? []);
  expect(villaKeys.some((row) => row.keys.includes('F'))).toBe(false);
});
