import type { ChunkData } from './data';
import type { QualityLevel } from './quality';
import type { MeshData, StopData } from './road-details';

/** Where a geometry build sits in the 0.5.4 layer split. */
export type GeometryLayer = 'base' | 'full' | 'detail';

/**
 * 0.5.1 M2: build a chunk's geometry in a Worker and hand back plain buffers.
 *
 * The Worker carries the whole cost (network/vertices/normals). Buffers are transferred,
 * so the main thread only wraps them in a BufferGeometry — no copy, no normal recompute.
 * If the Worker is missing, errors, or times out, the caller falls back to
 * `buildChunkDetails` on the main thread: that path must never produce a missing chunk.
 */
export interface GeometryBuildRequest {
  kind: 'geometry';
  id: number;
  data: ChunkData;
  quality: QualityLevel;
  landmarkIds: string[];
  /**
   * 0.5.4: `base` = carriageway layers only (always resident), `detail` = buildings
   * + stop bodies only (the additive near layer), `full` = both (legacy A/B path).
   */
  layer: GeometryLayer;
  clearRect: { minX: number; maxX: number; minY: number; maxY: number } | null;
  stopHeadings: Array<[string, number]>;
  /** Stops to build on the Worker side (full-detail chunks only). */
  lineName: string;
  skipStops: string[];
  /** 0.7.2: service ways inside the terminal apron get a kerb + pavement. */
  terminalServiceZone: { x: number; y: number; radiusM?: number } | null;
}

export interface GeometryBuildResult {
  meshes: MeshData[];
  /** Stop bodies as buffers + label descriptions; empty on medium chunks. */
  stops: StopData[];
  buildMs: number;
  /** True when the Worker answered; false means the caller parsed on the main thread. */
  viaWorker: boolean;
}

const WORKER_TIMEOUT_MS = 30_000;

interface Pending { resolve: (value: { meshes: MeshData[]; stops: StopData[]; buildMs: number }) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }

export class ChunkGeometryWorker {
  private worker: Worker | null = null;
  private broken = false;
  private disposed = false;
  private sequence = 0;
  private readonly inflight = new Map<number, Pending>();
  private readonly stats = { builds: 0, workerBuilds: 0, failures: 0, workerMs: 0 };

  constructor(private readonly factory: () => Worker | null = () => {
    if (typeof Worker === 'undefined') return null;
    return new Worker(new URL('./chunk-worker.ts', import.meta.url), { type: 'module' });
  }) {}

  /** Returns null when the Worker cannot serve this build (caller must build locally). */
  async build(request: Omit<GeometryBuildRequest, 'kind' | 'id'>): Promise<GeometryBuildResult | null> {
    if (this.disposed || this.broken) return null;
    const worker = this.ensureWorker();
    if (!worker) return null;
    const id = ++this.sequence;
    this.stats.builds += 1;
    const reply = await new Promise<{ meshes: MeshData[]; stops: StopData[]; buildMs: number }>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.inflight.delete(id);
        this.broken = true;
        reject(new Error('chunk geometry worker timeout'));
      }, WORKER_TIMEOUT_MS);
      this.inflight.set(id, { resolve, reject, timer });
      try {
        worker.postMessage({ ...request, kind: 'geometry', id });
      } catch (error) {
        clearTimeout(timer);
        this.inflight.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    }).catch(() => null);
    if (!reply) { this.stats.failures += 1; return null; }
    this.stats.workerBuilds += 1;
    this.stats.workerMs += reply.buildMs;
    return { meshes: reply.meshes, stops: reply.stops ?? [], buildMs: reply.buildMs, viaWorker: true };
  }

  snapshot() {
    return { ...this.stats, active: this.worker !== null && !this.broken, broken: this.broken };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const entry of this.inflight.values()) { clearTimeout(entry.timer); entry.reject(new Error('chunk geometry worker disposed')); }
    this.inflight.clear();
    this.worker?.terminate();
    this.worker = null;
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (this.broken) return null;
    let worker: Worker | null;
    try { worker = this.factory(); } catch { worker = null; }
    if (!worker) { this.broken = true; return null; }
    worker.onmessage = (event: MessageEvent) => this.onReply(event.data as { id: number; ok: boolean; meshes?: MeshData[]; stops?: StopData[]; buildMs?: number; error?: string });
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault?.();
      this.broken = true;
      this.stats.failures += 1;
      const failed = this.worker;
      this.worker = null;
      failed?.terminate();
      for (const entry of this.inflight.values()) { clearTimeout(entry.timer); entry.reject(new Error(`chunk geometry worker: ${event.message || 'error'}`)); }
      this.inflight.clear();
    };
    this.worker = worker;
    return worker;
  }

  private onReply(reply: { id: number; ok: boolean; meshes?: MeshData[]; stops?: StopData[]; buildMs?: number; error?: string }) {
    const entry = this.inflight.get(reply.id);
    if (!entry) return;
    this.inflight.delete(reply.id);
    clearTimeout(entry.timer);
    if (reply.ok && Array.isArray(reply.meshes)) entry.resolve({ meshes: reply.meshes, stops: reply.stops ?? [], buildMs: Number(reply.buildMs ?? 0) });
    else entry.reject(new Error(reply.error ?? 'chunk geometry worker rejected the build'));
  }
}
