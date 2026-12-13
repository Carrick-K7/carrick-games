import { describe, expect, it } from 'vitest';
import { clampFrameDelta, shellSnapshotKey } from '@carrick/game-sdk/game';
import { getCanvasPoint } from '@carrick/game-sdk/render';
import { getStoredRecord, readStoredRecords, saveStoredRecord } from '@carrick/game-sdk/storage';

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

describe('game SDK runtime', () => {
  it('clamps invalid and background-tab frame deltas', () => {
    expect(clampFrameDelta(-1)).toBe(0);
    expect(clampFrameDelta(Number.NaN)).toBe(0);
    expect(clampFrameDelta(0.02)).toBe(0.02);
    expect(clampFrameDelta(3)).toBe(0.05);
  });

  it('ignores high-frequency telemetry in discrete shell snapshot keys', () => {
    const base = {
      totalLevels: 10, currentLevel: 1, bestLevel: 2, unlockedLevel: 3,
      selectedLevel: 1, speed: 10, maxSpeed: 50, gear: 'D', gameState: 'playing',
    };
    const key = shellSnapshotKey({ levelSelect: base });
    expect(shellSnapshotKey({ levelSelect: { ...base, speed: 49, gear: 'R' } })).toBe(key);
    expect(shellSnapshotKey({ levelSelect: { ...base, currentLevel: 2 } })).not.toBe(key);
    expect(shellSnapshotKey({ levelSelect: base, score: 10 })).not.toBe(key);
  });

  it('canvas coordinates map through displayed size', () => {
    const canvas = {
      getBoundingClientRect: () => ({ left: 100, top: 50, width: 800, height: 1200 }),
    } as HTMLCanvasElement;
    expect(getCanvasPoint(canvas, 400, 600, 500, 650)).toEqual({ x: 200, y: 300 });
  });
});

describe('safe persistence', () => {
  it('recovers from malformed records and only saves higher scores', () => {
    const storage = new MemoryStorage();
    storage.setItem('cg-records', '{bad');
    expect(readStoredRecords(storage)).toEqual({});
    expect(saveStoredRecord('snake', 10, storage)).toBe(true);
    expect(saveStoredRecord('snake', 5, storage)).toBe(false);
    expect(saveStoredRecord('snake', 10, storage)).toBe(false);
    expect(getStoredRecord('snake', storage)).toBe(10);
  });
});
