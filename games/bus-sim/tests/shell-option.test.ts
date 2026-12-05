import { describe, expect, it } from 'vitest';
import { shellModeFromQuery, shellRequestedFromQuery } from '../src/shell-glb';

/**
 * 0.8.2: the procedural bus is the default skin again, so the URL contract is exact:
 * absent/unknown means off (same as 0.7.3), and only an explicit `glb` switch (with its
 * documented synonyms) may request the GLB shell. The high/ultra restriction lives in
 * BusScene.
 */
describe('shell URL option', () => {
  it('defaults to the procedural bus without a query', () => {
    expect(shellModeFromQuery(null)).toBe('off');
    expect(shellModeFromQuery(new URLSearchParams(''))).toBe('off');
    expect(shellRequestedFromQuery(new URLSearchParams(''))).toBe(false);
  });

  it('treats off/0/procedural as the procedural fallback', () => {
    for (const value of ['off', 'OFF', 'off ', '0', 'procedural']) {
      expect(shellModeFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe('off');
      expect(shellRequestedFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe(false);
    }
  });

  it('keeps an explicit glb/on/1 switch', () => {
    for (const value of ['glb', 'GLB', 'glb ', 'on', '1']) {
      expect(shellModeFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe('glb');
      expect(shellRequestedFromQuery(new URLSearchParams(`shell=${encodeURIComponent(value)}`))).toBe(true);
    }
  });

  it('ignores unrelated parameters and unknown shell values', () => {
    expect(shellModeFromQuery(new URLSearchParams('line=m198&shell=whatever'))).toBe('off');
    expect(shellRequestedFromQuery(new URLSearchParams('line=m198&shell=whatever'))).toBe(false);
    expect(shellModeFromQuery(new URLSearchParams('shell=off&audit=1'))).toBe('off');
  });
});
