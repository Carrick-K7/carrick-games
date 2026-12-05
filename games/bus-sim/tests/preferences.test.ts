import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES, loadPreferences, savePreferences } from '../src/preferences';

const KEY = 'carrick:bus-sim:preferences:v1';

describe('bus-sim preferences (0.8.1)', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
      clear: () => store.clear(),
    });
  });

  it('defaults when storage is empty', () => {
    expect(loadPreferences()).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES.hudNext).toBe(true);
    expect(DEFAULT_PREFERENCES.sensitivity).toBe(1);
    expect(DEFAULT_PREFERENCES.defaultMode).toBe('auto');
  });

  it('round-trips every field through one storage key', () => {
    const saved = {
      ...DEFAULT_PREFERENCES,
      quality: 'high' as const,
      hudNext: false,
      hudRemaining: false,
      showFps: true,
      sensitivity: 1.8,
      dragLook: false,
      defaultMode: 'manual' as const,
      arrivalPrompt: false,
      guideLine: false,
    };
    savePreferences(saved);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(saved);
    expect(loadPreferences()).toEqual(saved);
  });

  it('rejects an unknown quality, an out-of-range sensitivity and bad booleans without throwing', () => {
    localStorage.setItem(KEY, JSON.stringify({ quality: 'potato', sensitivity: 99, hudNext: 'yes', defaultMode: 'rocket' }));
    const loaded = loadPreferences();
    expect(loaded.quality).toBeNull();
    expect(loaded.sensitivity).toBe(2.5);
    expect(loaded.hudNext).toBe(true);
    expect(loaded.defaultMode).toBe('auto');
  });

  it('falls back to defaults for corrupt JSON and private-mode write failures', () => {
    localStorage.setItem(KEY, '{not json');
    expect(loadPreferences()).toEqual(DEFAULT_PREFERENCES);
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('private'); } });
    expect(() => savePreferences(DEFAULT_PREFERENCES)).not.toThrow();
  });
});
