import { describe, expect, it } from 'vitest';
import { ChunkStream, wantedChunkKeys, type ChunkDescriptor } from '../src/chunks';

const descriptors: ChunkDescriptor[] = [];
for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) descriptors.push({ key: `${x},${y}`, x, y, url: `packs/chunk-${x}-${y}.json` });

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
async function flush() { await new Promise(resolve => setTimeout(resolve, 0)); }

describe('500m chunk streaming', () => {
  it('loads only the current 3x3 neighbourhood present in the manifest', () => {
    const keys = wantedChunkKeys(descriptors, { x: 501, y: 501 });
    expect(keys).toContain('0,0'); expect(keys).toContain('1,1'); expect(keys).toContain('2,2');
    expect(keys).not.toContain('2,3'); expect(keys).toHaveLength(9);
  });

  it('bounds concurrency, releases old chunks and ignores stale async completion', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<string>>>();
    const unloaded: string[] = [];
    const stream = new ChunkStream<string>(descriptors, (chunk, signal) => {
      const task = deferred<string>(); pending.set(chunk.key, task);
      signal.addEventListener('abort', () => task.reject(new Error('aborted')));
      return task.promise;
    }, key => unloaded.push(key), () => {}, () => { throw new Error('unexpected load failure'); });
    stream.update({ x: 0, y: 0 });
    expect(stream.pendingCount).toBe(2);
    const first = pending.keys().next().value!;
    pending.get(first)!.resolve(first); await flush();
    expect(stream.loadedKeys).toContain(first);
    stream.update({ x: 1200, y: 1200 });
    expect(unloaded).toContain(first);
    for (const task of [...pending.values()]) task.reject(new Error('aborted'));
    await flush(); stream.dispose();
    expect(stream.loadedKeys).toHaveLength(0); expect(stream.pendingCount).toBe(0);
  });

  it('disposes loaded resources and aborts outstanding work on teardown', async () => {
    const unloaded: string[] = [];
    const stream = new ChunkStream<string>(descriptors, async chunk => chunk.key, key => unloaded.push(key), () => {}, () => {});
    stream.update({ x: 0, y: 0 }); await flush(); await flush();
    expect(stream.loadedKeys.length).toBeGreaterThan(0);
    stream.dispose();
    expect(unloaded.length).toBeGreaterThan(0); expect(stream.loadedKeys).toHaveLength(0);
  });
});
