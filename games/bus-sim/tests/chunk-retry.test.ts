import { describe, expect, it } from 'vitest';
import { ChunkStream, type ChunkDescriptor } from '../src/chunks';

/**
 * 0.5.1 loader defect (found by stops-0410): `ChunkStream.update` only rebuilds its queue
 * when the wanted signature changes. A chunk that failed once is therefore never retried
 * while the player stands still — a visible missing block after one dropped request.
 */
const descriptors: ChunkDescriptor[] = [{ key: '0,0', x: 0, y: 0, url: 'packs/chunk-0-0.json' }];
const wanted = () => [{ key: '0,0', detail: 'full' as const, distance: 0 }];
const flush = async () => { await new Promise(resolve => setTimeout(resolve, 0)); };

describe('chunk retry after a failed load', () => {
  it('retries a failed chunk when the player stands still', async () => {
    let calls = 0;
    const errors: Error[] = [];
    const stream = new ChunkStream<string>(
      descriptors,
      async () => { calls += 1; if (calls === 1) throw new Error('network down'); return 'chunk data'; },
      () => {},
      () => {},
      error => errors.push(error),
      3,
      0, // no cooldown in this case; the production default is 2 s
    );
    stream.update(wanted(), new Set(['0,0']));
    await flush();
    expect(calls).toBe(1);
    expect(errors).toHaveLength(1);
    expect(stream.loadedCount).toBe(0);

    // Same position, same wanted list: this is exactly what the loader used to ignore.
    stream.update(wanted(), new Set(['0,0']));
    await flush();
    expect(calls).toBe(2);
    expect(stream.loadedCount).toBe(1);
  });

  it('does not hammer a failing chunk on every frame', async () => {
    let calls = 0;
    const stream = new ChunkStream<string>(
      descriptors,
      async () => { calls += 1; throw new Error('network down'); },
      () => {}, () => {}, () => {},
    );
    stream.update(wanted(), new Set(['0,0']));
    await flush();
    for (let index = 0; index < 5; index += 1) { stream.update(wanted(), new Set(['0,0'])); await flush(); }
    // Retry is allowed, but bounded — a broken pack must not become a request storm.
    expect(calls).toBeLessThanOrEqual(2);
  });
});
