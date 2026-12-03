/**
 * 0.5.4 M2: distance LOD with hysteresis, and the additive near-detail layer.
 *
 * The 0.4.x/0.5.x tier was a hard 200 m rule: a chunk was built `full` inside 200 m
 * and rebuilt `medium` outside it. A bus parked or crawling at 199-201 m made the
 * stream unload and rebuild that 500 m block on every crossing. Two fixes:
 *
 * 1. Hysteresis: a chunk that has its near detail keeps it until 260 m; a chunk
 *    without it only gains detail at 200 m. Jitter around one radius cannot flip it.
 * 2. Additive layers: the base chunk (carriageway, sidewalks, markings) is built once
 *    and stays resident. Buildings, stops, window bands and furniture live in a
 *    separate child layer that is attached inside 200 m and dropped beyond 260 m.
 *    A tier change never tears down or re-meshes the base.
 */

/** A chunk without detail gains it at or inside this radius. */
export const DETAIL_ENTER_M = 200;
/** A chunk that has detail keeps it up to this radius; then the layer is dropped. */
export const DETAIL_EXIT_M = 260;

/** Pure hysteresis step: the only place the enter/exit radii are compared. */
export function detailWanted(hasDetail: boolean, distanceM: number): boolean {
  const distance = Number.isFinite(distanceM) ? distanceM : Number.POSITIVE_INFINITY;
  return hasDetail ? distance <= DETAIL_EXIT_M : distance <= DETAIL_ENTER_M;
}

export interface DetailDistance { key: string; distance: number }

export interface DetailLayerHost<T> {
  /** Build the layer for one chunk; null means "not now" (cancelled/disposed). */
  build(key: string): Promise<T | null>;
  attach(key: string, layer: T): void;
  detach(key: string, layer: T): void;
}

/**
 * Owns the near-detail layers of resident base chunks. It is deliberately free of
 * Three.js so the hysteresis and the attach/detach lifecycle can be unit tested:
 * `build` may resolve out of order, and a layer whose chunk left the ring or whose
 * base was unloaded must be discarded, never attached to a newer chunk.
 */
export class DetailLayerController<T> {
  private desired = new Set<string>();
  private readonly layers = new Map<string, T>();
  private readonly building = new Set<string>();
  private queue: string[] = [];
  private active = 0;
  private disposed = false;

  constructor(
    private readonly host: DetailLayerHost<T>,
    private readonly ready: (key: string) => boolean,
    private readonly concurrency = 2,
  ) {}

  /** Which keys should carry a layer, given the previous state and current distances. */
  plan(distances: readonly DetailDistance[]): Set<string> {
    const next = new Set<string>();
    for (const item of distances) if (detailWanted(this.desired.has(item.key), item.distance)) next.add(item.key);
    return next;
  }

  /** Reconcile layers and pending builds with the current distances. */
  sync(distances: readonly DetailDistance[]) {
    if (this.disposed) return;
    this.desired = this.plan(distances);
    for (const [key, layer] of [...this.layers]) {
      if (this.desired.has(key)) continue;
      this.layers.delete(key);
      this.host.detach(key, layer);
    }
    this.queue = this.queue.filter(key => this.desired.has(key));
    for (const key of this.desired) {
      if (this.layers.has(key) || this.building.has(key) || this.queue.includes(key)) continue;
      this.queue.push(key);
    }
    this.pump();
  }

  /** The base chunk is gone: forget its layer. The group itself is disposed by the caller. */
  drop(key: string) {
    this.desired.delete(key);
    const layer = this.layers.get(key);
    if (layer !== undefined) {
      this.layers.delete(key);
      this.host.detach(key, layer);
    }
    this.queue = this.queue.filter(item => item !== key);
  }

  get desiredKeys(): ReadonlySet<string> { return this.desired; }
  get activeKeys(): string[] { return [...this.layers.keys()]; }
  get buildingKeys(): string[] { return [...this.building]; }
  get queuedCount(): number { return this.queue.length; }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.queue = [];
    for (const [key, layer] of [...this.layers]) {
      this.layers.delete(key);
      this.host.detach(key, layer);
    }
    this.desired.clear();
    this.building.clear();
    this.active = 0;
  }

  private pump() {
    if (this.disposed) return;
    while (this.active < this.concurrency) {
      // A base chunk that is still building stays queued; a later sync retries it.
      const index = this.queue.findIndex(key => this.desired.has(key) && !this.layers.has(key) && !this.building.has(key) && this.ready(key));
      if (index < 0) return;
      const key = this.queue.splice(index, 1)[0];
      this.building.add(key);
      this.active += 1;
      void this.host.build(key).then(layer => {
        if (layer !== null) {
          if (!this.disposed && this.desired.has(key) && !this.layers.has(key)) {
            this.layers.set(key, layer);
            this.host.attach(key, layer);
          } else {
            // The chunk left the ring (or the scene died) while the build ran.
            this.host.detach(key, layer);
          }
        }
      }).catch(() => {
        // A detail layer is optional: a failed build leaves the base chunk visible.
      }).finally(() => {
        this.building.delete(key);
        this.active = Math.max(0, this.active - 1);
        this.pump();
      });
    }
  }
}
