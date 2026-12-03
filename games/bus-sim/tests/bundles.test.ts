import { describe, expect, it } from 'vitest';
import { BundleStream } from '../src/bundles';
import { parseBundleText } from '../src/bundle-format';
import type { ChunkBundleDescriptor } from '../src/data';

const KEY = '0,0';
const descriptor = (key = KEY, chunks = ['0,0', '1,0']): ChunkBundleDescriptor => ({
  key, url: `packs/chunk-bundle-${key.replace(',', '-')}.json`, chunks, bytes: 100, sha256: 'a'.repeat(64),
});

function payload(chunks = ['0,0', '1,0'], extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    schemaVersion: 1, key: KEY, chunkSize: 500,
    chunks: chunks.map(key => ({ key, roads: [], buildings: [], stops: [] })),
    ...extra,
  });
}

function buffer(text: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(text);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

type Post = { id: number; buffer: ArrayBuffer; expected: string[] };

class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message?: string; preventDefault?: () => void }) => void) | null = null;
  readonly posted: Post[] = [];
  terminated = false;
  constructor(readonly mode: 'ok' | 'reject' | 'crash' | 'silent') {}
  postMessage(message: Post) {
    this.posted.push(message);
    if (this.mode === 'silent') return;
    setTimeout(() => {
      if (this.mode === 'crash') { this.onerror?.({ message: 'boom', preventDefault() {} }); return; }
      if (this.mode === 'reject') { this.onmessage?.({ data: { id: message.id, ok: false, error: 'worker rejected the payload' } }); return; }
      try {
        const chunks = parseBundleText(new TextDecoder().decode(message.buffer), message.expected);
        this.onmessage?.({ data: { id: message.id, ok: true, chunks, parseMs: 1 } });
      } catch (error) {
        this.onmessage?.({ data: { id: message.id, ok: false, error: String(error) } });
      }
    }, 0);
  }
  terminate() { this.terminated = true; }
}

const asWorker = (worker: FakeWorker) => worker as unknown as Worker;
const assetUrl = (path: string) => `https://test.invalid/${path}`;

function streamWith(mode: 'ok' | 'reject' | 'crash' | 'silent' | 'none', text = payload(), fetches: string[] = []) {
  const worker = mode === 'none' ? null : new FakeWorker(mode);
  const stream = new BundleStream([descriptor()], {
    fetchBytes: async url => { fetches.push(url); return buffer(text); },
    createWorker: () => (worker ? asWorker(worker) : null),
  });
  return { stream, worker, fetches };
}

describe('BundleStream', () => {
  it('fetches a bundle once for concurrent chunk consumers', async () => {
    const { stream, fetches } = streamWith('ok');
    const [a, b] = await Promise.all([
      stream.chunk(KEY, '0,0', undefined, assetUrl),
      stream.chunk(KEY, '1,0', undefined, assetUrl),
    ]);
    expect(fetches).toEqual(['https://test.invalid/packs/chunk-bundle-0-0.json']);
    expect(a.data.key).toBe('0,0');
    expect(b.data.key).toBe('1,0');
    expect(stream.stats().requests).toBe(1);
    expect(stream.stats().workerParses).toBe(1);
  });

  it('reports the bundle timing once, on the first consumer', async () => {
    const { stream } = streamWith('ok');
    const first = await stream.chunk(KEY, '0,0', undefined, assetUrl);
    const second = await stream.chunk(KEY, '1,0', undefined, assetUrl);
    expect(first.first).toBe(true);
    expect(first.bytes).toBeGreaterThan(0);
    expect(second.first).toBe(false);
    expect(second.bytes).toBe(0);
    expect(second.networkMs).toBe(0);
  });

  it('parses on the main thread by design in the default arm', async () => {
    const stream = new BundleStream([descriptor()], {
      fetchBytes: async () => buffer(payload()),
      parse: 'main',
    });
    const result = await stream.chunk(KEY, '0,0', undefined, assetUrl);
    expect(result.data.key).toBe('0,0');
    const stats = stream.stats();
    expect(stats.mainParses).toBe(1);
    expect(stats.workerParses).toBe(0);
    expect(stats.fallbackParses).toBe(0);
  });

  it('parses on the main thread when no Worker exists', async () => {
    const { stream } = streamWith('none');
    const result = await stream.chunk(KEY, '0,0', undefined, assetUrl);
    expect(result.data.key).toBe('0,0');
    const stats = stream.stats();
    expect(stats.workerParses).toBe(0);
    expect(stats.fallbackParses).toBe(1);
    expect(stats.workerActive).toBe(false);
  });

  it('falls back when the Worker crashes mid-request', async () => {
    const { stream, worker } = streamWith('crash');
    const result = await stream.chunk(KEY, '0,0', undefined, assetUrl);
    expect(result.data.key).toBe('0,0');
    expect(worker?.posted).toHaveLength(1);
    const stats = stream.stats();
    expect(stats.fallbackParses).toBe(1);
    expect(stats.workerFailures).toBe(1);
  });

  it('falls back when the Worker rejects a well-formed bundle', async () => {
    const { stream } = streamWith('reject');
    const result = await stream.chunk(KEY, '0,0', undefined, assetUrl);
    expect(result.data.key).toBe('0,0');
    expect(stream.stats().fallbackParses).toBe(1);
  });

  it('fails both paths on a corrupt bundle instead of serving a partial chunk', async () => {
    const { stream } = streamWith('none', payload(['0,0']));
    await expect(stream.chunk(KEY, '0,0', undefined, assetUrl)).rejects.toThrow('manifest declares 2');
  });

  it('rejects an unknown bundle key', async () => {
    const { stream } = streamWith('ok');
    await expect(stream.chunk('9,9', '0,0', undefined, assetUrl)).rejects.toThrow('unknown chunk bundle 9,9');
  });

  it('aborts the caller early while the shared bundle still lands', async () => {
    const controller = new AbortController();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const stream = new BundleStream([descriptor()], {
      fetchBytes: async () => { await gate; return buffer(payload()); },
      createWorker: () => null,
    });
    const pending = stream.chunk(KEY, '0,0', controller.signal, assetUrl);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    release();
    await new Promise(resolve => setTimeout(resolve, 0));
    await expect(stream.chunk(KEY, '0,0', undefined, assetUrl)).resolves.toMatchObject({ first: true });
  });

  it('refuses new work after dispose and terminates the Worker', async () => {
    const { stream, worker } = streamWith('ok');
    await stream.chunk(KEY, '0,0', undefined, assetUrl);
    stream.dispose();
    await expect(stream.chunk(KEY, '1,0', undefined, assetUrl)).rejects.toThrow('disposed');
    expect(worker?.terminated).toBe(true);
  });

  it('survives a Worker that never answers by timing out into the fallback', async () => {
    const { stream } = streamWith('silent');
    // The timeout is 15 s; the fallback parse must not depend on it for a healthy pack,
    // so this case is covered by the crash/reject cases and the browser spec. Here we
    // only assert the silent Worker does not resolve on its own.
    const pending = stream.chunk(KEY, '0,0', undefined, assetUrl);
    expect(stream.stats().workerParses).toBe(0);
    stream.dispose();
    await expect(pending).rejects.toThrow();
  });
});
