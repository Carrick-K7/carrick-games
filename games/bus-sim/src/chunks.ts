import type { SimPoint } from './simulation';

export interface ChunkDescriptor { key: string; x: number; y: number; url: string }
interface Pending { controller: AbortController }

export function wantedChunkKeys(chunks: ChunkDescriptor[], position: SimPoint) {
  const x = Math.floor(position.x / 500), y = Math.floor(position.y / 500);
  const wanted = new Set<string>();
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) wanted.add(`${x + dx},${y + dy}`);
  return chunks.filter(chunk => wanted.has(chunk.key)).map(chunk => chunk.key);
}

export class ChunkStream<T> {
  private readonly byKey: Map<string, ChunkDescriptor>;
  private readonly loaded = new Map<string, T>();
  private readonly pending = new Map<string, Pending>();
  private desired = new Set<string>();
  private queue: string[] = [];
  private active = 0;
  private disposed = false;

  constructor(
    chunks: ChunkDescriptor[],
    private readonly load: (chunk: ChunkDescriptor, signal: AbortSignal) => Promise<T>,
    private readonly unload: (value: T) => void,
    private readonly onChange: () => void,
    private readonly onError: (error: Error) => void,
    private readonly concurrency = 2,
  ) { this.byKey = new Map(chunks.map(chunk => [chunk.key, chunk])); }

  update(position: SimPoint) {
    if (this.disposed) return;
    const keys = wantedChunkKeys([...this.byKey.values()], position);
    const signature = keys.slice().sort().join('|');
    if (signature === [...this.desired].sort().join('|')) { this.pump(); return; }
    this.desired = new Set(keys);
    for (const [key, task] of this.pending) if (!this.desired.has(key)) task.controller.abort();
    for (const [key, value] of this.loaded) if (!this.desired.has(key)) { this.unload(value); this.loaded.delete(key); }
    this.queue = keys.filter(key => !this.loaded.has(key) && !this.pending.has(key));
    this.pump(); this.onChange();
  }

  private pump() {
    if (this.disposed) return;
    this.queue = this.queue.filter(key => this.desired.has(key) && !this.loaded.has(key) && !this.pending.has(key));
    while (this.active < this.concurrency && this.queue.length) {
      const key = this.queue.shift()!, chunk = this.byKey.get(key)!;
      const controller = new AbortController();
      this.pending.set(key, { controller }); this.active++;
      void this.load(chunk, controller.signal).then(value => {
        if (this.disposed || !this.desired.has(key)) { this.unload(value); return; }
        this.loaded.set(key, value);
      }).catch(error => {
        if (!controller.signal.aborted) this.onError(error instanceof Error ? error : new Error(String(error)));
      }).finally(() => {
        this.pending.delete(key); this.active = Math.max(0, this.active - 1);
        this.pump(); this.onChange();
      });
    }
  }

  get loadedKeys() { return [...this.loaded.keys()]; }
  get pendingCount() { return this.pending.size; }
  get queuedCount() { return this.queue.length; }

  dispose() {
    this.disposed = true;
    for (const task of this.pending.values()) task.controller.abort();
    this.pending.clear(); this.queue = [];
    for (const value of this.loaded.values()) this.unload(value);
    this.loaded.clear(); this.active = 0;
  }
}
