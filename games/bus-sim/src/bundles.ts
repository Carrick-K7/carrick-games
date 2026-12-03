import { BUNDLE_AXIS_CHUNKS, packFetchInit, packUrl, type AssetResolver, type ChunkBundleDescriptor, type ChunkData } from './data';
import { parseBundleBuffer } from './bundle-format';
import type { ChunkWorkerReply } from './chunk-worker';

/**
 * 0.5.0 M2 bundle stream. One class owns the whole bundle lifecycle:
 *
 * - the main thread fetches the bytes (abort, HTTP cache and the loading counters stay
 *   in one place, exactly like the per-chunk path);
 * - a single parse-only Worker decodes/validates and returns the chunk objects;
 * - if the Worker is missing, errors, or times out, the same bytes are parsed on the
 *   main thread. That fallback is a real, tested path, not a comment.
 *
 * A bundle is resident once fetched; the 500 m chunk granularity of the loader is
 * unchanged, so `ChunkStream` keeps deciding which 500 m chunk to build or unload.
 */
export interface BundleChunkResult {
  data: ChunkData;
  /** Network time for the bundle, reported once on the first consumer of that bundle. */
  networkMs: number;
  /** Decode + parse + Worker round trip, reported once on the first consumer. */
  parseMs: number;
  bytes: number;
  /** True when this call paid the download/parse; false when the bundle was resident. */
  first: boolean;
}

export interface BundleStreamStats {
  bundles: number;
  loaded: number;
  requests: number;
  workerParses: number;
  mainParses: number;
  fallbackParses: number;
  workerFailures: number;
  workerMs: number;
  parseMs: number;
  networkMs: number;
  bytes: number;
  workerActive: boolean;
}

export interface BundleStreamDeps {
  /** Test seam: replace the network with a local buffer. */
  fetchBytes?: (url: string, signal: AbortSignal) => Promise<ArrayBuffer>;
  /** Test seam: return null to exercise the main-thread fallback, or a fake worker. */
  createWorker?: () => Worker | null;
  /**
   * `main` parses on the main thread by design (the A/B arm for the M2 worker
   * question). It is not counted as a fallback: nothing failed.
   */
  parse?: 'worker' | 'main';
}

const WORKER_TIMEOUT_MS = 15_000;

async function defaultFetchBytes(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, packFetchInit(signal));
  if (!response.ok) throw new Error(`Chunk bundle ${url} returned HTTP ${response.status}`);
  return response.arrayBuffer();
}

/** Reject the caller early on abort while the shared bundle download keeps running. */
function raceAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('aborted', 'AbortError'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException('aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      value => { signal.removeEventListener('abort', onAbort); resolve(value); },
      error => { signal.removeEventListener('abort', onAbort); reject(error); },
    );
  });
}

interface InflightWorker { resolve: (chunks: ChunkData[]) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }

export class BundleStream {
  private readonly byKey: Map<string, ChunkBundleDescriptor>;
  private readonly resident = new Map<string, Map<string, ChunkData>>();
  private readonly timings = new Map<string, { networkMs: number; parseMs: number; bytes: number }>();
  private readonly loading = new Map<string, Promise<Map<string, ChunkData>>>();
  private readonly inflight = new Map<number, InflightWorker>();
  private readonly controller = new AbortController();
  private worker: Worker | null = null;
  private workerBroken = false;
  private disposed = false;
  private sequence = 0;
  private readonly counters = { requests: 0, workerParses: 0, mainParses: 0, fallbackParses: 0, workerFailures: 0, workerMs: 0, parseMs: 0, networkMs: 0, bytes: 0 };

  constructor(private readonly bundles: ChunkBundleDescriptor[], private readonly deps: BundleStreamDeps = {}) {
    this.byKey = new Map(bundles.map(bundle => [bundle.key, bundle]));
  }

  has(bundleKey: string) { return this.byKey.has(bundleKey); }

  async chunk(bundleKey: string, chunkKey: string, signal?: AbortSignal, assetUrl?: AssetResolver): Promise<BundleChunkResult> {
    if (this.disposed) throw new Error('chunk bundle stream is disposed');
    const bundle = this.byKey.get(bundleKey);
    if (!bundle) throw new Error(`unknown chunk bundle ${bundleKey}`);
    let map = this.resident.get(bundleKey);
    if (!map) map = await raceAbort(this.load(bundle, assetUrl), signal);
    const data = map.get(chunkKey);
    if (!data) throw new Error(`bundle ${bundleKey} carries no chunk ${chunkKey}`);
    const timing = this.timings.get(bundleKey);
    if (!timing) return { data, networkMs: 0, parseMs: 0, bytes: 0, first: false };
    this.timings.delete(bundleKey);
    return { data, ...timing, first: true };
  }

  stats(): BundleStreamStats {
    return {
      bundles: this.bundles.length,
      loaded: this.resident.size,
      workerActive: this.worker !== null && !this.workerBroken,
      ...this.counters,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.controller.abort();
    for (const entry of this.inflight.values()) { clearTimeout(entry.timer); entry.reject(new Error('chunk bundle stream disposed')); }
    this.inflight.clear();
    this.worker?.terminate();
    this.worker = null;
  }

  private load(bundle: ChunkBundleDescriptor, assetUrl?: AssetResolver): Promise<Map<string, ChunkData>> {
    const active = this.loading.get(bundle.key);
    if (active) return active;
    const promise = this.fetchAndParse(bundle, assetUrl)
      .then(map => { this.resident.set(bundle.key, map); return map; })
      .finally(() => this.loading.delete(bundle.key));
    this.loading.set(bundle.key, promise);
    return promise;
  }

  private async fetchAndParse(bundle: ChunkBundleDescriptor, assetUrl?: AssetResolver): Promise<Map<string, ChunkData>> {
    const url = packUrl(bundle.url, assetUrl).toString();
    const fetchStarted = performance.now();
    const buffer = await (this.deps.fetchBytes ?? defaultFetchBytes)(url, this.controller.signal);
    const networkMs = performance.now() - fetchStarted;
    this.counters.requests += 1;
    this.counters.networkMs += networkMs;
    this.counters.bytes += buffer.byteLength;
    const parseStarted = performance.now();
    let chunks: ChunkData[];
    if (this.deps.parse === 'main') {
      chunks = parseBundleBuffer(buffer, bundle.chunks);
      this.counters.mainParses += 1;
      const parseMs = performance.now() - parseStarted;
      this.counters.parseMs += parseMs;
      this.timings.set(bundle.key, { networkMs, parseMs, bytes: buffer.byteLength });
      const map = new Map<string, ChunkData>();
      for (const chunk of chunks) map.set(chunk.key, chunk);
      return map;
    }
    try {
      chunks = await this.parseInWorker(buffer, bundle.chunks);
      this.counters.workerParses += 1;
    } catch (error) {
      if (this.disposed || this.controller.signal.aborted) throw error;
      // The Worker only ever parsed; the bytes are still in this thread, so the same
      // contract runs here. This is the "never a blank screen" path.
      this.counters.fallbackParses += 1;
      chunks = parseBundleBuffer(buffer, bundle.chunks);
    }
    const parseMs = performance.now() - parseStarted;
    this.counters.parseMs += parseMs;
    this.timings.set(bundle.key, { networkMs, parseMs, bytes: buffer.byteLength });
    const map = new Map<string, ChunkData>();
    for (const chunk of chunks) map.set(chunk.key, chunk);
    return map;
  }

  private parseInWorker(buffer: ArrayBuffer, expected: readonly string[]): Promise<ChunkData[]> {
    const worker = this.ensureWorker();
    if (!worker) return Promise.reject(new Error('chunk bundle worker unavailable'));
    const id = ++this.sequence;
    return new Promise<ChunkData[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.inflight.delete(id);
        this.workerBroken = true;
        reject(new Error('chunk bundle worker timeout'));
      }, WORKER_TIMEOUT_MS);
      this.inflight.set(id, { resolve, reject, timer });
      try {
        // Deliberately cloned, not transferred: on failure the main thread must still
        // hold the exact bytes for the fallback parse.
        worker.postMessage({ id, buffer, expected: [...expected] });
      } catch (error) {
        clearTimeout(timer);
        this.inflight.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (this.workerBroken || this.disposed) return null;
    let worker: Worker | null;
    if (this.deps.createWorker) worker = this.deps.createWorker();
    else if (typeof Worker === 'undefined') worker = null;
    else {
      try { worker = new Worker(new URL('./chunk-worker.ts', import.meta.url), { type: 'module' }); }
      catch { worker = null; }
    }
    if (!worker) { this.workerBroken = true; return null; }
    worker.onmessage = (event: MessageEvent) => this.onWorkerReply(event.data as ChunkWorkerReply);
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault?.();
      this.failWorker(new Error(`chunk bundle worker: ${event.message || 'error'}`));
    };
    this.worker = worker;
    return worker;
  }

  private onWorkerReply(reply: ChunkWorkerReply) {
    const entry = this.inflight.get(reply.id);
    if (!entry) return;
    this.inflight.delete(reply.id);
    clearTimeout(entry.timer);
    if (reply.ok && 'chunks' in reply) {
      this.counters.workerMs += reply.parseMs;
      entry.resolve(reply.chunks as ChunkData[]);
    } else {
      entry.reject(new Error('error' in reply ? reply.error : 'unexpected chunk worker reply'));
    }
  }

  private failWorker(error: Error) {
    this.workerBroken = true;
    this.counters.workerFailures += 1;
    const worker = this.worker;
    this.worker = null;
    worker?.terminate();
    for (const entry of this.inflight.values()) { clearTimeout(entry.timer); entry.reject(error); }
    this.inflight.clear();
  }
}

/** The 2 km group a chunk key belongs to; mirrors the build-side BUNDLE_AXIS_CHUNKS. */
export function chunkBundleKey(chunk: { x: number; y: number }) {
  return `${Math.floor(chunk.x / BUNDLE_AXIS_CHUNKS)},${Math.floor(chunk.y / BUNDLE_AXIS_CHUNKS)}`;
}
