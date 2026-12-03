import { describe, expect, it } from 'vitest';
import { releaseIdentity } from '../src/release-identity';

describe('release identity from the entry URL', () => {
  it('reads version and revision from a published entry', () => {
    expect(releaseIdentity('https://games.carrick7.com/games/bus-sim/0.5.0/2a7e2715aff5e6c33c42b54418efac5d608add9a/entry.js')).toEqual({
      version: '0.5.0', revision: '2a7e2715aff5e6c33c42b54418efac5d608add9a',
    });
  });

  it('reads identity from a relative asset URL', () => {
    expect(releaseIdentity('http://127.0.0.1:8080/games/bus-sim/0.5.1/0123456789abcdef0123456789abcdef01234567/assets/bench-panel.js')).toEqual({
      version: '0.5.1', revision: '0123456789abcdef0123456789abcdef01234567',
    });
  });

  it('falls back to dev outside a release path', () => {
    expect(releaseIdentity('http://127.0.0.1:8080/bus/src/main.ts')).toEqual({ version: 'dev', revision: 'dev' });
    expect(releaseIdentity('http://localhost/shell/abc/entry.js')).toEqual({ version: 'dev', revision: 'dev' });
    expect(releaseIdentity('not a url')).toEqual({ version: 'dev', revision: 'dev' });
  });

  it('rejects a short or non-hex revision', () => {
    expect(releaseIdentity('https://x/games/bus-sim/0.5.0/abc/entry.js').revision).toBe('dev');
    expect(releaseIdentity('https://x/games/bus-sim/0.5.0/zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz/entry.js').revision).toBe('dev');
  });
});
