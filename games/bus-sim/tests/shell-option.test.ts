import { describe, expect, it } from 'vitest';
import { shellModeFromQuery, shellRequestedFromQuery } from '../src/shell-glb';

/**
 * 0.9.x Phase 2-7: the GLB shell is the default skin at high/ultra, so the URL contract is
 * inverted: absent/unknown means glb, and only an explicit `off` switch (with its documented
 * synonyms) may ask for the procedural bus. The high/ultra restriction lives in BusScene.
 */
describe('shell URL option', () => {
  it('defaults to the GLB shell without a query', () => {
    expect(shellModeFromQuery(null)).toBe('glb');
    expect(shellModeFromQuery(new URLSearchParams(''))).toBe('glb');
    expect(shellRequestedFromQuery(new URLSearchParams(''))).toBe(true);
  });

  it('treats off/0/procedural as the procedural fallback', () => {
    for (const value of ['off', 'OFF', 'off ', '0', 'procedural']) {
      expect(shellModeFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe('off');
    }
    expect(shellRequestedFromQuery(new URLSearchParams(`shell=${encodeURIComponent('off ')}`))).toBe(false);
    expect(shellRequestedFromQuery(new URLSearchParams('shell=0'))).toBe(false);
    expect(shellRequestedFromQuery(new URLSearchParams('shell=procedural'))).toBe(false);
  });

  it('keeps an explicit glb/on/1 switch', () => {
    for (const value of ['glb', 'GLB', 'glb ', 'on', '1']) {
      expect(shellModeFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe('glb');
      expect(shellRequestedFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe(true);
    }
  });

  it('ignores unrelated parameters and unknown shell values', () => {
    expect(shellModeFromQuery(new URLSearchParams('line=m198&shell=whatever'))).toBe('glb');
    expect(shellRequestedFromQuery(new URLSearchParams('line=m198&shell=whatever'))).toBe(true);
    expect(shellModeFromQuery(new URLSearchParams('shell=off&audit=1'))).toBe('off');
  });
});
