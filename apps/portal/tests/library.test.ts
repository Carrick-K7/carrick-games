import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { destination, library, versionLabel } from '../src/library';

describe('navigation', () => {
  it('owns exactly seven destinations', () => {
    expect(new Set(library.map(([id]) => id)).size).toBe(7);
    for (const [id] of library) expect(destination('#' + id)).toBe('/' + id + '/');
    expect(destination('#/gacha')).toBe('/fortune/');
    expect(destination('#texashold')).toBe('/poker/');
    expect(destination('#city', '?place=arts')).toBe('/reality/?place=arts');
    expect(destination('#snake')).toBe('/legacy/#/snake');
    expect(destination('#//example.org')).toBeUndefined();
  });
  it('provides four distinct screenshots for every game', () => {
    for (const [id] of library) {
      const hashes = [1, 2, 3, 4].map((n) => {
        const file = new URL(`../public/media/${id}/${n}.webp`, import.meta.url);
        return createHash('sha256').update(readFileSync(file)).digest('hex');
      });
      expect(new Set(hashes).size, id).toBe(4);
    }
  });
  it('ignores mismatched release identities', () => {
    const revision = 'a'.repeat(40);
    const info = { schema: 2, id: 'fps', version: '2.7.0', revision, base: '/fps/releases/2.7.0/' + revision + '/' };
    expect(versionLabel(info, 'fps')).toBe('v2.7.0');
    expect(versionLabel(info, 'villa')).toBeUndefined();
    expect(versionLabel({ ...info, base: '/other' }, 'fps')).toBeUndefined();
  });
});
