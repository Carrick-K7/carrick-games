import { describe, expect, it } from 'vitest';
import { ChunkStream, chunkDistance, wantedChunkKeys, type ChunkDescriptor } from '../src/chunks';

const descriptors: ChunkDescriptor[] = [];
for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) descriptors.push({ key: `${x},${y}`, x, y, url: `packs/chunk-${x}-${y}.json` });

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
async function flush() { await new Promise(resolve => setTimeout(resolve, 0)); }

function requested(position: { x: number; y: number }, detail: 'full' | 'medium' = 'full') {
  const keys = wantedChunkKeys(descriptors, position);
  return { wanted: keys.map(key => ({ key, detail, distance: 0 })), retain: new Set(keys) };
}

describe('500m chunk streaming', () => {
  it('loads only the current 3x3 neighbourhood present in the manifest', () => {
    const keys = wantedChunkKeys(descriptors, { x: 501, y: 501 });
    expect(keys).toContain('0,0'); expect(keys).toContain('1,1'); expect(keys).toContain('2,2');
    expect(keys).not.toContain('2,3'); expect(keys).toHaveLength(9);
  });

  it('measures distance from the bus to the chunk rectangle, zero inside it', () => {
    const chunk = descriptors.find(descriptor => descriptor.key === '0,0')!;
    expect(chunkDistance(chunk, { x: 250, y: 250 })).toBe(0);
    expect(chunkDistance(chunk, { x: 750, y: 250 })).toBe(250);
    expect(chunkDistance(chunk, { x: -250, y: 250 })).toBe(250);
    expect(chunkDistance(chunk, { x: -250, y: -250 })).toBeCloseTo(Math.hypot(250, 250), 5);
  });

  it('bounds concurrency, releases old chunks and ignores stale async completion', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<string>>>();
    const unloaded: string[] = [];
    const stream = new ChunkStream<string>(descriptors, (chunk, signal) => {
      const task = deferred<string>(); pending.set(chunk.key, task);
      signal.addEventListener('abort', () => task.reject(new Error('aborted')));
      return task.promise;
    }, key => unloaded.push(key), () => {}, () => { throw new Error('unexpected load failure'); });
    const first = requested({ x: 0, y: 0 });
    stream.update(first.wanted, first.retain);
    expect(stream.pendingCount).toBe(3);
    const firstKey = pending.keys().next().value!;
    pending.get(firstKey)!.resolve(firstKey); await flush();
    expect(stream.loadedKeys).toContain(firstKey);
    const moved = requested({ x: 1200, y: 1200 });
    stream.update(moved.wanted, moved.retain);
    expect(unloaded).toContain(firstKey);
    for (const task of [...pending.values()]) task.reject(new Error('aborted'));
    await flush(); stream.dispose();
    expect(stream.loadedKeys).toHaveLength(0); expect(stream.pendingCount).toBe(0);
  });

  it('rebuilds a chunk when the requested detail level changes', async () => {
    const details = new Map<string, string>();
    const unloaded: string[] = [];
    const stream = new ChunkStream<string>(descriptors, async (chunk, _signal, detail) => {
      details.set(chunk.key, detail);
      return `${chunk.key}:${detail}`;
    }, key => unloaded.push(key), () => {}, () => {});
    const full = requested({ x: 0, y: 0 }, 'full');
    stream.update(full.wanted, full.retain); await flush(); await flush();
    expect(stream.loadedDetail('0,0')).toBe('full');
    const medium = requested({ x: 0, y: 0 }, 'medium');
    stream.update(medium.wanted, medium.retain); await flush(); await flush();
    expect(unloaded.length).toBeGreaterThan(0);
    expect(stream.loadedDetail('0,0')).toBe('medium');
    expect(details.get('0,0')).toBe('medium');
    stream.dispose();
  });

  it('disposes loaded resources and aborts outstanding work on teardown', async () => {
    const unloaded: string[] = [];
    const stream = new ChunkStream<string>(descriptors, async chunk => chunk.key, key => unloaded.push(key), () => {}, () => {});
    const first = requested({ x: 0, y: 0 });
    stream.update(first.wanted, first.retain); await flush(); await flush();
    expect(stream.loadedKeys.length).toBeGreaterThan(0);
    stream.dispose();
    expect(unloaded.length).toBeGreaterThan(0); expect(stream.loadedKeys).toHaveLength(0);
  });
});
