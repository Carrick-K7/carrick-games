import { describe, expect, it } from 'vitest';
import { shellModeFromQuery, shellRequestedFromQuery } from '../src/shell-glb';

/**
 * 0.7.4: the GLB shell is the default high/ultra skin, so the URL contract must be exact:
 * absent means on, `off` (and its documented synonyms) restores the procedural bus, and
 * `glb` remains an explicit QA switch. The high/ultra restriction lives in BusScene.
 */
describe('shell URL option', () => {
  it('defaults to auto (on) without a query', () => {
    expect(shellModeFromQuery(null)).toBe('auto');
    expect(shellModeFromQuery(new URLSearchParams(''))).toBe('auto');
    expect(shellRequestedFromQuery(new URLSearchParams(''))).toBe(true);
  });

  it('treats off/0/procedural as the procedural fallback', () => {
    for (const value of ['off', 'OFF', 'off ', '0', 'procedural']) {
      expect(shellModeFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe('off');
      expect(shellRequestedFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe(false);
    }
  });

  it('keeps an explicit glb/on/1 switch', () => {
    for (const value of ['glb', 'GLB', 'on', '1']) {
      expect(shellModeFromQuery(new URLSearchParams(`shell=${value}`))).toBe('glb');
      expect(shellRequestedFromQuery(new URLSearchParams(`shell=${value}`))).toBe(true);
    }
  });

  it('ignores unrelated parameters and unknown shell values', () => {
    expect(shellModeFromQuery(new URLSearchParams('line=m198&shell=whatever'))).toBe('auto');
    expect(shellRequestedFromQuery(new URLSearchParams('line=m198&shell=whatever'))).toBe(true);
    expect(shellModeFromQuery(new URLSearchParams('shell=off&audit=1'))).toBe('off');
  });
});
