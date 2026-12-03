import type { SimPoint } from './simulation';

export interface ChunkDescriptor {
  key: string;
  x: number;
  y: number;
  url: string;
  /**
   * 0.5.0 M2: the 2 km network bundle this chunk travels in. Absent on packs built
   * before bundles existed, which keeps the per-chunk fallback path alive.
   */
  bundle?: string;
}
export type ChunkDetail = 'full' | 'medium'

export interface ChunkWanted {
  key: string
  detail: ChunkDetail
  /** Distance from the bus to the chunk rectangle, in metres; the queue sorts by it. */
  distance: number
}

interface Pending { controller: AbortController }
interface Loaded<T> { value: T; detail: ChunkDetail }

export function wantedChunkKeys(chunks: ChunkDescriptor[], position: SimPoint) {
  const x = Math.floor(position.x / 500), y = Math.floor(position.y / 500);
  const wanted = new Set<string>();
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) wanted.add(`${x + dx},${y + dy}`);
  return chunks.filter(chunk => wanted.has(chunk.key)).map(chunk => chunk.key);
}

/** Distance from a point to a 500 m chunk rectangle, 0 when the point is inside it. */
export function chunkDistance(chunk: ChunkDescriptor, position: SimPoint) {
  const minX = chunk.x * 500, maxX = minX + 500;
  const minY = chunk.y * 500, maxY = minY + 500;
  const dx = position.x < minX ? minX - position.x : position.x > maxX ? position.x - maxX : 0;
  const dy = position.y < minY ? minY - position.y : position.y > maxY ? position.y - maxY : 0;
  return Math.hypot(dx, dy);
}

/**
 * Priority stream for 500 m chunks. The scene hands in an ordered wanted list; this
 * class only does bookkeeping: nearest first, one mesh build at a time limited by
 * concurrency, abort off-list requests, rebuild when the required detail changes, and
 * unload anything outside the retain set.
 */
export class ChunkStream<T> {
  private readonly byKey: Map<string, ChunkDescriptor>;
  private readonly loaded = new Map<string, Loaded<T>>();
  private readonly pending = new Map<string, Pending>();
  private desired = new Map<string, ChunkDetail>();
  private queue: ChunkWanted[] = [];
  private active = 0;
  private disposed = false;
  private signature = '';

  constructor(
    chunks: ChunkDescriptor[],
    private readonly load: (chunk: ChunkDescriptor, signal: AbortSignal, detail: ChunkDetail) => Promise<T>,
    private readonly unload: (value: T) => void,
    private readonly onChange: () => void,
    private readonly onError: (error: Error) => void,
    private readonly concurrency = 3,
  ) { this.byKey = new Map(chunks.map(chunk => [chunk.key, chunk])); }

  update(wanted: ChunkWanted[], retain: Set<string>) {
    if (this.disposed) return;
    const ordered = [...wanted].sort((a, b) => a.distance - b.distance);
    const signature = ordered.map(item => `${item.key}:${item.detail}`).join('|');
    if (signature === this.signature) { this.pump(); return; }
    this.signature = signature;
    this.desired = new Map(ordered.map(item => [item.key, item.detail]));
    for (const [key, task] of this.pending) if (!this.desired.has(key)) task.controller.abort();
    for (const [key, value] of this.loaded) {
      const detail = this.desired.get(key);
      if (!retain.has(key) || !detail || value.detail !== detail) {
        this.unload(value.value); this.loaded.delete(key);
      }
    }
    this.queue = ordered.filter(item => {
      const loaded = this.loaded.get(item.key);
      return (!loaded || loaded.detail !== item.detail) && !this.pending.has(item.key);
    });
    this.pump(); this.onChange();
  }

  private pump() {
    if (this.disposed) return;
    this.queue = this.queue.filter(item => this.desired.get(item.key) === item.detail && !this.loaded.has(item.key) && !this.pending.has(item.key));
    while (this.active < this.concurrency && this.queue.length) {
      const item = this.queue.shift()!, chunk = this.byKey.get(item.key)!;
      const controller = new AbortController();
      this.pending.set(item.key, { controller }); this.active++;
      void this.load(chunk, controller.signal, item.detail).then(value => {
        if (this.disposed || this.desired.get(item.key) !== item.detail) { this.unload(value); return; }
        this.loaded.set(item.key, { value, detail: item.detail });
        this.onChange();
      }).catch(error => {
        if (!controller.signal.aborted) this.onError(error instanceof Error ? error : new Error(String(error)));
      }).finally(() => {
        this.pending.delete(item.key); this.active = Math.max(0, this.active - 1);
        this.pump(); this.onChange();
      });
    }
  }

  get loadedKeys() { return [...this.loaded.keys()]; }
  get loadedCount() { return this.loaded.size; }
  loadedDetail(key: string): ChunkDetail | null { return this.loaded.get(key)?.detail ?? null; }
  get pendingCount() { return this.pending.size; }
  get queuedCount() { return this.queue.length; }

  dispose() {
    this.disposed = true;
    for (const task of this.pending.values()) task.controller.abort();
    this.pending.clear(); this.queue = [];
    for (const value of this.loaded.values()) this.unload(value.value);
    this.loaded.clear(); this.active = 0;
  }
}
